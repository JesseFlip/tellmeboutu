import { gameDate, isAdult } from '@putyouat/shared'
import { answerBody, claimBody, code, crewBody, placementsBody, seatBody, todayQuery } from '@putyouat/shared/api'
import { Hono } from 'hono'
import type { z } from 'zod'
import { connect, isUniqueClash, Refusal, type App, type Ctx } from './context.ts'
import { addSeat, claimSeat, cleanName, createCrew, crewView, findCrew, place } from './crews.ts'
import { randomToken, sha256, tokenFor } from './crypto.ts'
import { findPlayer, needPlayer, remember } from './player.ts'
import { keyRow, once } from './retry.ts'
import { answerOn, needOpen, questionOn } from './rounds.ts'
import { answers, players, retryKeys } from './schema.ts'

const invalid = () => new Refusal(400, 'bad_request', 'That request isn’t valid.')

async function read<S extends z.ZodType>(c: Ctx, schema: S): Promise<z.output<S>> {
  // Requiring JSON also stops another site's form from posting here.
  if (!c.req.header('Content-Type')?.startsWith('application/json')) throw invalid()
  const parsed = schema.safeParse(await c.req.json().catch(() => undefined))
  if (!parsed.success) throw invalid()
  return parsed.data
}

/** Drizzle's own message includes the query's values, which must not reach the logs. */
const rootCause = (e: unknown): string =>
  e instanceof Error ? (e.cause ? rootCause(e.cause) : `${e.name}: ${e.message}`) : 'Unknown error'

const crewFor = (c: Ctx) => {
  const parsed = code.safeParse(c.req.param('code'))
  return findCrew(c.get('db'), parsed.success ? parsed.data : '')
}

/** `clock` exists so tests can choose the time. */
export function createApp(clock: () => Date = () => new Date()) {
  const app = new Hono<App>().basePath('/api')

  app.use(async (c, next) => {
    c.header('Cache-Control', 'no-store')
    c.set('now', clock())
    c.set('db', connect(c.env.DB))
    c.set('player', await findPlayer(c, c.get('db'), c.get('now')))
    await next()
  })

  app.onError((e, c) => {
    c.header('Cache-Control', 'no-store')
    if (e instanceof Refusal) return c.json({ error: e.error, message: e.message }, e.status)
    console.error(rootCause(e))
    return c.json({ error: 'server', message: 'Something broke on our side. Try again.' }, 500)
  })
  app.notFound((c) => c.json({ error: 'not_found', message: 'Nothing here.' }, 404))

  app.get('/today', async (c) => {
    const query = todayQuery.safeParse(c.req.query())
    if (!query.success) throw invalid()
    const { db, now, player } = c.var
    const date = gameDate(now, query.data.tz)
    return c.json({
      date,
      question: await questionOn(db, date),
      you: player && { name: player.displayName, answer: await answerOn(db, player.id, date) },
    })
  })

  app.post('/answers', async (c) => {
    const body = await read(c, answerBody)
    const { db, now } = c.var
    const reply = async (playerId: string, name: string) =>
      c.json({ date: body.date, you: { name, answer: await answerOn(db, playerId, body.date) } })

    return once(c, body, async (key) => {
      const crew = body.crew ? await findCrew(db, body.crew) : null
      const today = gameDate(now, crew?.timezone ?? body.timeZone)
      needOpen(body.date, today)
      await questionOn(db, body.date)
      const answer = (playerId: string) =>
        db.insert(answers).values({ playerId, date: body.date, value: body.value, createdAt: now.getTime() })

      const player = c.get('player')
      if (player) {
        try {
          await db.batch([answer(player.id), ...(key ? [db.insert(retryKeys).values(keyRow(key, player.id, now))] : [])])
        } catch (e) {
          if (!isUniqueClash(e)) throw e
          if ((await answerOn(db, player.id, body.date)) !== body.value)
            throw new Refusal(409, 'locked', 'You already locked in an answer.')
        }
        return reply(player.id, player.displayName)
      }

      if (!body.newPlayer) throw new Refusal(401, 'new_player', 'Add your name and birth year.')
      const name = cleanName(body.newPlayer.name, [])
      if (!isAdult(body.newPlayer.birthYear, today)) throw new Refusal(403, 'not_eligible', 'You can’t play this one.')
      const token = key ? await tokenFor(c.env.TOKEN_SECRET, key.raw) : randomToken()
      const id = crypto.randomUUID()
      await db.batch([
        db.insert(players).values({
          id, displayName: name, tokenHash: await sha256(token), agePassed: 1, originCrewId: crew?.id ?? null,
          createdAt: now.getTime(), lastSeenAt: now.getTime(),
        }),
        answer(id),
        ...(key ? [db.insert(retryKeys).values(keyRow(key, id, now, { createdPlayer: true }))] : []),
      ])
      remember(c, token)
      return reply(id, name)
    }, async (seen, key) => {
      const player = c.get('player') ?? await db.query.players.findFirst({ where: (p, { eq }) => eq(p.id, seen.playerId) })
      if (!player) throw invalid()
      // Only a caller with no cookie can get here without one: their first reply was lost.
      if (!c.get('player')) remember(c, await tokenFor(c.env.TOKEN_SECRET, key.raw))
      return reply(player.id, player.displayName)
    })
  })

  app.post('/crews', async (c) => {
    const body = await read(c, crewBody)
    const player = needPlayer(c)
    const { db, now } = c.var
    const crew = await once(c, body, (key) => createCrew(db, player, body, now, key), (seen) => findCrew(db, seen.crewCode ?? ''))
    return c.json(await crewView(db, crew, player.id, now), 201)
  })

  app.get('/crews/:code', async (c) =>
    c.json(await crewView(c.var.db, await crewFor(c), c.get('player')?.id ?? null, c.var.now)))

  app.post('/crews/:code/claim', async (c) => {
    const body = await read(c, claimBody)
    const player = needPlayer(c)
    const { db, now } = c.var
    const crew = await crewFor(c)
    await once(c, body, (key) => claimSeat(db, crew, player, body.seatId, now, key), async () => {})
    return c.json(await crewView(db, crew, player.id, now))
  })

  app.post('/crews/:code/seats', async (c) => {
    const body = await read(c, seatBody)
    const player = needPlayer(c)
    const { db, now } = c.var
    const crew = await crewFor(c)
    await once(c, body, (key) => addSeat(db, crew, player, body.name, now, key), async () => {})
    return c.json(await crewView(db, crew, player.id, now), 201)
  })

  app.post('/crews/:code/placements', async (c) => {
    const body = await read(c, placementsBody)
    const player = needPlayer(c)
    const { db, now } = c.var
    const crew = await crewFor(c)
    await once(c, body, (key) => place(db, crew, player, body, now, key), async () => {})
    return c.json(await crewView(db, crew, player.id, now))
  })

  return app
}
