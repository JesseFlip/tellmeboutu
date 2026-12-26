import { idempotencyKey } from '@putyouat/shared/api'
import { eq, lt } from 'drizzle-orm'
import { Refusal, type Ctx, type Db } from './context.ts'
import { sha256 } from './crypto.ts'
import { retryKeys } from './schema.ts'

const KEEP = 48 * 3_600_000

export type Key = { raw: string; keyHash: string; requestHash: string }
export type Seen = typeof retryKeys.$inferSelect

/**
 * Makes a write harmless to repeat. `run` must save its key in the same batch
 * as its changes, so both happen or neither does. A repeat goes to `replay`,
 * which reads the current state and changes nothing.
 */
export async function once<T>(
  c: Ctx, body: unknown, run: (key: Key | null) => Promise<T>, replay: (seen: Seen, key: Key) => Promise<T>,
): Promise<T> {
  const header = c.req.header('Idempotency-Key')
  if (header === undefined) return run(null)
  if (!idempotencyKey.safeParse(header).success)
    throw new Refusal(400, 'bad_key', 'The Idempotency-Key must be 16 to 128 letters, digits, dashes or underscores.')
  const key: Key = {
    raw: header,
    keyHash: await sha256(header),
    requestHash: await sha256(`${c.req.method} ${c.req.path}\n${JSON.stringify(body)}`),
  }
  const again = async () => {
    const seen = await c.get('db').query.retryKeys.findFirst({ where: eq(retryKeys.keyHash, key.keyHash) })
    if (!seen) return null
    const caller = c.get('player')
    const allowed = caller ? caller.id === seen.playerId : seen.createdPlayer
    if (!allowed || seen.requestHash !== key.requestHash)
      throw new Refusal(422, 'key_reused', 'That Idempotency-Key was already used for something else.')
    return { result: await replay(seen, key) }
  }
  const before = await again()
  if (before) return before.result
  try {
    return await run(key)
  } catch (e) {
    // The same request may have finished on another connection while this one ran.
    const during = await again()
    if (during) return during.result
    throw e
  }
}

export const keyRow = (key: Key, playerId: string, now: Date, more: { createdPlayer?: boolean; crewCode?: string } = {}) => ({
  keyHash: key.keyHash, requestHash: key.requestHash, playerId, createdAt: now.getTime(),
  createdPlayer: more.createdPlayer ?? false, crewCode: more.crewCode ?? null,
})

export const forgetOldKeys = (db: Db, now: Date) => db.delete(retryKeys).where(lt(retryKeys.createdAt, now.getTime() - KEEP))
