import { gameDate, isAdult, type TodayView } from '@putyouat/shared'
import { answerBody, claimBody, crewBody, placementsBody, seatBody, todayQuery } from '@putyouat/shared/api'
import { Hono } from 'hono'
import type { z } from 'zod'
import { connect, isUniqueClash, Refusal, type App, type Ctx } from './context.ts'
import { addSeat, claimSeat, cleanName, createCrew, crewsOf, crewView, findCrew, findCrewFor, place, removeSeat, reopenSeat } from './crews.ts'
import { randomToken, sha256, tokenFor } from './crypto.ts'
import { deletePlayer } from './deletion.ts'
import { count, countWrite } from './limits.ts'
import { addPages, clearImages, type Draw } from './pages.ts'
import { findPlayer, forget, needPlayer, remember, turnAway, turnedAway } from './player.ts'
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

/** `clock` exists so tests can choose the time, and `draw` because images need the Workers runtime. */
export function createApp(draw: Draw, clock: () => Date = () => new Date()) {
  const site = new Hono<App>()

  site.use(async (c, next) => {
    c.set('now', clock())
    c.set('db', connect(c.env.DB))
    c.set('player', await findPlayer(c, c.get('db'), c.get('now')))
    await next()
  })
  addPages(site, draw)

  const app = site.basePath('/api')
  app.use(async (c, next) => {
    c.header('Cache-Control', 'no-store')
    if (c.req.method !== 'GET') await countWrite(c)
    await next()
  })

  site.onError((e, c) => {
    c.header('Cache-Control', 'no-store')
    if (e instanceof Refusal) return c.json({ error: e.error, message: e.message }, e.status)
    console.error(rootCause(e))
    return c.json({ error: 'server', message: 'Something broke on our side. Try again.' }, 500)
  })
  site.notFound((c) => c.json({ error: 'not_found', message: 'Nothing here.' }, 404))

  app.get('/today', async (c) => {
    const query = todayQuery.safeParse(c.req.query())
    if (!query.success) throw invalid()
    const { db, now, player } = c.var
    const date = gameDate(now, query.data.tz)
    const view: TodayView = {
      date,
      question: await questionOn(db, date),
      you: player && { name: player.displayName, answer: await answerOn(db, player.id, date), crews: await crewsOf(db, player.id) },
    }
    return c.json(view)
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
      if (turnedAway(c) || !isAdult(body.newPlayer.birthYear, today)) {
        turnAway(c)
        throw new Refusal(403, 'not_eligible', 'You can’t play this one.')
      }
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
    const crew = await once(c, body, async (key) => {
      await count(c, 'crews')
      return createCrew(db, player, body, now, key)
    }, (seen) => findCrew(db, seen.crewCode ?? ''))
    return c.json(await crewView(db, crew, player, now), 201)
  })

  app.get('/crews/:code', async (c) =>
    c.json(await crewView(c.var.db, await findCrewFor(c), c.get('player'), c.var.now)))

  app.post('/crews/:code/claim', async (c) => {
    const body = await read(c, claimBody)
    const player = needPlayer(c)
    const { db, now } = c.var
    const crew = await findCrewFor(c)
    await once(c, body, async (key) => {
      await count(c, 'claims')
      await claimSeat(db, crew, player, body.seatId, now, key)
    }, async () => {})
    return c.json(await crewView(db, crew, player, now))
  })

  app.post('/crews/:code/seats', async (c) => {
    const body = await read(c, seatBody)
    const player = needPlayer(c)
    const { db, now } = c.var
    const crew = await findCrewFor(c)
    await once(c, body, (key) => addSeat(db, crew, player, body.name, now, key), async () => {})
    return c.json(await crewView(db, crew, player, now), 201)
  })

  app.post('/crews/:code/placements', async (c) => {
    const body = await read(c, placementsBody)
    const player = needPlayer(c)
    const { db, now } = c.var
    const crew = await findCrewFor(c)
    await once(c, body, (key) => place(db, crew, player, body, now, key), async () => {})
    return c.json(await crewView(db, crew, player, now))
  })

  // Naming the seat makes these two and /me safe to repeat without a key.
  app.delete('/crews/:code/seats/:id', async (c) => {
    const crew = await findCrewFor(c)
    await removeSeat(c.env.DB, crew, c.get('player'), c.req.param('id'))
    await clearImages(c.env.PREVIEWS, crew.id)
    return c.json(await crewView(c.var.db, crew, c.get('player'), c.var.now))
  })

  app.post('/crews/:code/seats/:id/reopen', async (c) => {
    const player = needPlayer(c)
    const crew = await findCrewFor(c)
    await reopenSeat(c.env.DB, crew, player, c.req.param('id'), c.var.now)
    return c.json(await crewView(c.var.db, crew, player, c.var.now))
  })

  app.delete('/me', async (c) => {
    const player = c.get('player')
    if (player) {
      const crews = await c.env.DB.prepare('select distinct crew_id id from seats where player_id = ?1 or created_by = ?1').bind(player.id).all<{ id: string }>()
      await deletePlayer(c.env.DB, player.id)
      for (const { id } of crews.results) await clearImages(c.env.PREVIEWS, id)
    }
    forget(c)
    return c.json({ deleted: true })
  })

  return site
}
