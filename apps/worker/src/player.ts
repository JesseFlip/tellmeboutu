import { eq } from 'drizzle-orm'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { Refusal, type Ctx, type Db, type Player } from './context.ts'
import { sha256 } from './crypto.ts'
import { players } from './schema.ts'

const COOKIE = 'player'
const HOUR = 3_600_000

export async function findPlayer(c: Ctx, db: Db, now: Date): Promise<Player | null> {
  const token = getCookie(c, COOKIE)
  if (!token) return null
  const player = await db.query.players.findFirst({ where: eq(players.tokenHash, await sha256(token)) })
  if (!player) return null
  if (now.getTime() - player.lastSeenAt > HOUR)
    await db.update(players).set({ lastSeenAt: now.getTime() }).where(eq(players.id, player.id))
  return player
}

export const remember = (c: Ctx, token: string) =>
  setCookie(c, COOKIE, token, { httpOnly: true, secure: true, sameSite: 'Lax', path: '/', maxAge: 365 * 24 * 60 * 60 })

export const forget = (c: Ctx) => deleteCookie(c, COOKIE, { secure: true, path: '/' })

/** After a failed age check this browser waits a day, so changing the year does not help. Nothing else is kept. */
export const turnAway = (c: Ctx) =>
  setCookie(c, 'later', '1', { httpOnly: true, secure: true, sameSite: 'Lax', path: '/', maxAge: 24 * 60 * 60 })
export const turnedAway = (c: Ctx) => getCookie(c, 'later') === '1'

export function needPlayer(c: Ctx): Player {
  const player = c.get('player')
  if (!player) throw new Refusal(401, 'no_player', 'Answer today’s question first.')
  return player
}
