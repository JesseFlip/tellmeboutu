import type { D1Database } from '@cloudflare/workers-types'
import { Refusal, type Ctx } from './context.ts'
import { keyedHash } from './crypto.ts'

const HOUR = 3_600_000
export const LIMITS = {
  crews: { max: 10, every: 24 * HOUR },
  claims: { max: 30, every: HOUR },
  /** Links that lead nowhere, which is what guessing codes looks like. */
  misses: { max: 30, every: HOUR },
} as const
type Name = keyof typeof LIMITS

const tooMany = () => new Refusal(429, 'slow_down', 'That’s a lot at once. Try again later.')
const off = (c: Ctx) => c.env.RATE_LIMITS === 'off'

/** One home connection owns a whole /64 of IPv6 addresses, so count it as one. */
export function network(ip: string) {
  if (!ip.includes(':')) return ip
  const [head = '', tail] = ip.split('::')
  const left = head ? head.split(':') : []
  const right = tail ? tail.split(':') : []
  const full = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right]
  return full.slice(0, 4).map((p) => p.toLowerCase().replace(/^0+(?=.)/, '')).join(':')
}

/** The caller's address and player, each counted on its own. */
function callers(c: Ctx) {
  const ip = c.req.header('CF-Connecting-IP')
  const player = c.get('player')
  return [...(ip ? [`ip:${network(ip)}`] : []), ...(player ? [`player:${player.id}`] : [])]
}

const keysFor = (c: Ctx, name: Name) =>
  Promise.all(callers(c).map((who) => keyedHash(c.env.TOKEN_SECRET, `limit:${name}:${who}`)))

export async function count(c: Ctx, name: Name) {
  if (off(c)) return
  const { max, every } = LIMITS[name]
  const now = c.get('now').getTime()
  for (const key of await keysFor(c, name)) {
    const row = await c.env.DB.prepare(`insert into limits values (?1, ?2, 1) on conflict (key_hash) do update set
      count = case when started_at <= ?3 then 1 else count + 1 end,
      started_at = case when started_at <= ?3 then ?2 else started_at end
      returning count`).bind(key, now, now - every).first<{ count: number }>()
    if (row!.count > max) throw tooMany()
  }
}

/** Refuses a caller who is already over, without counting this request. */
export async function check(c: Ctx, name: Name) {
  if (off(c)) return
  const { max, every } = LIMITS[name]
  for (const key of await keysFor(c, name)) {
    const row = await c.env.DB.prepare('select count from limits where key_hash = ? and started_at > ?')
      .bind(key, c.get('now').getTime() - every).first<{ count: number }>()
    if (row && row.count >= max) throw tooMany()
  }
}

export async function countWrite(c: Ctx) {
  if (off(c) || !c.env.WRITES) return
  for (const key of callers(c)) if (!(await c.env.WRITES.limit({ key })).success) throw tooMany()
}

export const forgetOldLimits = (d1: D1Database, now: Date) =>
  d1.prepare('delete from limits where started_at < ?').bind(now.getTime() - 24 * HOUR).run()
