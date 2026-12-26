import type { D1Database, Fetcher, R2Bucket, RateLimit } from '@cloudflare/workers-types'
import { drizzle } from 'drizzle-orm/d1'
import type { Context } from 'hono'
import * as schema from './schema.ts'

export type Bindings = {
  DB: D1Database
  TOKEN_SECRET: string
  ASSETS: Fetcher
  PREVIEWS: R2Bucket
  /** 60 writes a minute. */
  WRITES?: RateLimit
  /** 'off' only in local browser tests, where every player shares one address. */
  RATE_LIMITS?: string
}
export type Player = typeof schema.players.$inferSelect
export type App = { Bindings: Bindings; Variables: { db: Db; now: Date; player: Player | null } }
export type Ctx = Context<App>

export const connect = (d1: D1Database) => drizzle(d1, { schema })
export type Db = ReturnType<typeof connect>

/** A refusal the site can explain. `error` is a stable code. */
export class Refusal extends Error {
  constructor(readonly status: 400 | 401 | 403 | 404 | 409 | 422 | 429 | 503, readonly error: string, message: string) {
    super(message)
  }
}

/** Drizzle wraps database errors, so look down the chain of causes. */
export function isUniqueClash(e: unknown): boolean {
  return e instanceof Error && (/UNIQUE constraint failed/.test(e.message) || isUniqueClash(e.cause))
}
