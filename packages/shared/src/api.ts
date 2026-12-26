import { z } from 'zod'
import { isTimeZone } from './day.ts'
import { MAX_FRIENDS } from './names.ts'

export const MAX_SEATS = 8
/** No I, L, O, 0 or 1. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const CODE_LENGTH = 6

const value = z.int().min(0).max(100)
const date = z.iso.date()
const timeZone = z.string().max(64).refine(isTimeZone)
const name = z.string().max(60)
const seatId = z.uuid()

export const code = z.string().trim().toUpperCase().length(CODE_LENGTH)
export const todayQuery = z.object({ tz: timeZone })
export const answerBody = z.strictObject({
  date,
  value,
  timeZone,
  /** The crew whose link the player came from. Its day applies in place of timeZone's. */
  crew: code.optional(),
  /** Only used when the caller has no player yet. */
  newPlayer: z.strictObject({ name, birthYear: z.int().min(1900).max(2100) }).optional(),
})
export const crewBody = z.strictObject({
  date,
  timeZone,
  friends: z.array(z.strictObject({ name, value })).min(1).max(MAX_FRIENDS),
})
export const claimBody = z.strictObject({ seatId })
export const seatBody = z.strictObject({ name })
export const placementsBody = z.strictObject({
  date,
  placements: z.array(z.strictObject({ seatId, value })).min(1).max(MAX_FRIENDS)
    .refine((all) => new Set(all.map((p) => p.seatId)).size === all.length),
})
export const idempotencyKey = z.string().regex(/^[\w-]{16,128}$/)
