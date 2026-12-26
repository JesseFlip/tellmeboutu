import { checkName, gameDate, viewRound } from '@putyouat/shared'
import { MAX_SEATS } from '@putyouat/shared/api'
import { and, eq, inArray, isNull, sql } from 'drizzle-orm'
import { isUniqueClash, Refusal, type Db, type Player } from './context.ts'
import { randomCode } from './crypto.ts'
import { keyRow, type Key } from './retry.ts'
import { answerOn, needOpen, questionOn } from './rounds.ts'
import { answers, crews, placements, retryKeys, seats } from './schema.ts'

// Every query about a crew lives here and is keyed by crew ID, so crews can
// move to Durable Objects without touching the rest.

export type Crew = typeof crews.$inferSelect

export async function findCrew(db: Db, code: string): Promise<Crew> {
  const crew = await db.query.crews.findFirst({ where: eq(crews.code, code) })
  if (!crew) throw new Refusal(404, 'no_crew', 'There’s no crew at that link.')
  return crew
}

const activeSeats = (db: Db, crewId: string) =>
  db.select().from(seats).where(and(eq(seats.crewId, crewId), isNull(seats.removedAt))).orderBy(sql`rowid`)

/** The crew's current round, filtered for one viewer. */
export async function crewView(db: Db, crew: Crew, viewerId: string | null, now: Date) {
  const date = gameDate(now, crew.timezone)
  const [question, people, placed] = await Promise.all([
    questionOn(db, date),
    activeSeats(db, crew.id),
    db.select().from(placements).where(and(eq(placements.crewId, crew.id), eq(placements.date, date))),
  ])
  const ids = people.flatMap((s) => s.playerId ?? [])
  const given = await db.select().from(answers).where(and(eq(answers.date, date), inArray(answers.playerId, ids)))
  return {
    code: crew.code, date, question,
    ...viewRound({ creatorId: crew.creatorId, seats: people, answers: given, placements: placed }, viewerId),
  }
}

export function cleanName(raw: string, taken: string[]) {
  const check = checkName(raw, taken)
  if (!check.ok) throw new Refusal(400, 'bad_name', check.reason)
  return check.name
}

const newSeat = (crewId: string, name: string, createdBy: string) =>
  ({ id: crypto.randomUUID(), crewId, name, nameKey: name.toLowerCase(), createdBy })

async function needAnswer(db: Db, player: Player, date: string) {
  if ((await answerOn(db, player.id, date)) === null)
    throw new Refusal(409, 'answer_first', 'Answer the question yourself first.')
}

export async function createCrew(
  db: Db, player: Player, body: { date: string; timeZone: string; friends: { name: string; value: number }[] }, now: Date, key: Key | null,
) {
  needOpen(body.date, gameDate(now, body.timeZone))
  await needAnswer(db, player, body.date)
  const names = [player.displayName]
  for (const f of body.friends) names.push(cleanName(f.name, names))
  const createdAt = now.getTime()

  for (let tries = 0; ; tries++) {
    const crew: Crew = { id: crypto.randomUUID(), code: randomCode(), creatorId: player.id, timezone: body.timeZone, createdAt }
    const mine = { ...newSeat(crew.id, player.displayName, player.id), playerId: player.id, claimedAt: createdAt }
    const theirs = names.slice(1).map((n) => newSeat(crew.id, n, player.id))
    const first = theirs.map((s, i) => ({
      crewId: crew.id, date: body.date, fromPlayerId: player.id, toSeatId: s.id, value: body.friends[i]!.value, createdAt,
    }))
    try {
      await db.batch([
        db.insert(crews).values(crew),
        db.insert(seats).values(mine),
        ...theirs.map((s) => db.insert(seats).values(s)),
        ...first.map((p) => db.insert(placements).values(p)),
        ...(key ? [db.insert(retryKeys).values(keyRow(key, player.id, now, { crewCode: crew.code }))] : []),
      ])
      return crew
    } catch (e) {
      const codeTaken = isUniqueClash(e) && await db.query.crews.findFirst({ where: eq(crews.code, crew.code) })
      if (!codeTaken || tries >= 4) throw e
    }
  }
}

/** Saves the key only if the change before it in the batch took hold. */
const keyIf = (db: Db, key: Key | null, playerId: string, now: Date, seatId: string, holds: ReturnType<typeof sql>) =>
  // The values follow the table's column order.
  key ? [db.insert(retryKeys).select(sql`select ${key.keyHash}, ${key.requestHash}, ${playerId}, 0, ${now.getTime()}, null
    where exists (select 1 from seats where id = ${seatId} and ${holds})`)] : []

export async function claimSeat(db: Db, crew: Crew, player: Player, seatId: string, now: Date, key: Key | null) {
  try {
    // One conditional update decides it, so two people cannot both succeed.
    await db.batch([
      db.update(seats).set({ playerId: player.id, claimedAt: now.getTime() })
        .where(and(eq(seats.id, seatId), eq(seats.crewId, crew.id), isNull(seats.playerId), isNull(seats.removedAt))),
      ...keyIf(db, key, player.id, now, seatId, sql`player_id = ${player.id}`),
    ])
  } catch (e) {
    if (!isUniqueClash(e)) throw e
    // Either this player already has a seat here, or the key was just saved: once() checks the key.
    throw new Refusal(409, 'already_in', 'You already have a seat in this crew.')
  }
  const seat = await db.query.seats.findFirst({ where: and(eq(seats.id, seatId), eq(seats.crewId, crew.id), isNull(seats.removedAt)) })
  if (!seat) throw new Refusal(404, 'no_seat', 'That name isn’t on the line any more.')
  if (seat.playerId !== player.id) throw new Refusal(409, 'seat_taken', 'That’s taken. Is it you?')
}

async function needSeat(db: Db, crew: Crew, player: Player) {
  const all = await activeSeats(db, crew.id)
  const mine = all.find((s) => s.playerId === player.id)
  if (!mine) throw new Refusal(403, 'not_in_crew', 'Claim your name first.')
  return { all, mine }
}

export async function addSeat(db: Db, crew: Crew, player: Player, rawName: string, now: Date, key: Key | null) {
  const { all } = await needSeat(db, crew, player)
  const seat = newSeat(crew.id, cleanName(rawName, all.map((s) => s.name)), player.id)
  try {
    const [added] = await db.batch([
      // The values follow the table's column order.
      db.insert(seats).select(sql`select ${seat.id}, ${seat.crewId}, ${seat.name}, ${seat.nameKey}, null, ${seat.createdBy}, null, null
        where (select count(*) from seats where crew_id = ${crew.id} and removed_at is null) < ${MAX_SEATS}`),
      ...keyIf(db, key, player.id, now, seat.id, sql`1`),
    ])
    if (added.meta.changes === 0)
      throw new Refusal(409, 'crew_full', `This crew has all ${MAX_SEATS} seats taken. Start your own.`)
  } catch (e) {
    if (isUniqueClash(e)) throw new Refusal(409, 'name_taken', `There’s already a ${seat.name}. Try a nickname.`)
    throw e
  }
}

export async function place(
  db: Db, crew: Crew, player: Player, body: { date: string; placements: { seatId: string; value: number }[] }, now: Date, key: Key | null,
) {
  needOpen(body.date, gameDate(now, crew.timezone))
  const { all, mine } = await needSeat(db, crew, player)
  await needAnswer(db, player, body.date)
  for (const p of body.placements) {
    if (p.seatId === mine.id) throw new Refusal(400, 'own_seat', 'You can’t place yourself.')
    if (!all.some((s) => s.id === p.seatId)) throw new Refusal(404, 'no_seat', 'That name isn’t on the line any more.')
  }
  const locked = async () => {
    const rows = await db.select().from(placements).where(and(
      eq(placements.crewId, crew.id), eq(placements.date, body.date), eq(placements.fromPlayerId, player.id)))
    const was = new Map(rows.map((r) => [r.toSeatId, r.value]))
    if (body.placements.some((p) => was.has(p.seatId) && was.get(p.seatId) !== p.value))
      throw new Refusal(409, 'locked', 'You already locked that one in.')
    return was
  }
  const was = await locked()
  const fresh = body.placements.filter((p) => !was.has(p.seatId)).map((p) => db.insert(placements).values({
    crewId: crew.id, date: body.date, fromPlayerId: player.id, toSeatId: p.seatId, value: p.value, createdAt: now.getTime(),
  }))
  const writes = [...fresh, ...(key ? [db.insert(retryKeys).values(keyRow(key, player.id, now))] : [])]
  const [head, ...rest] = writes
  if (!head) return
  try {
    await db.batch([head, ...rest])
  } catch (e) {
    if (!isUniqueClash(e)) throw e
    // Another request locked some of these first. All of it is saved, or it is refused.
    const after = await locked()
    if (!body.placements.every((p) => after.has(p.seatId))) throw new Refusal(409, 'try_again', 'That didn’t go through. Try again.')
  }
}
