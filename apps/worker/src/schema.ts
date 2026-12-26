import { sql } from 'drizzle-orm'
import { check, index, integer, primaryKey, sqliteTable, text, uniqueIndex, type AnySQLiteColumn } from 'drizzle-orm/sqlite-core'

// Times are UTC epoch milliseconds. Dates are the question's own date, as YYYY-MM-DD.
const inRange = (name: string, c: AnySQLiteColumn) => check(name, sql`${c} between 0 and 100 and typeof(${c}) = 'integer'`)

export const players = sqliteTable('players', {
  id: text().primaryKey(),
  displayName: text('display_name').notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  emailHash: text('email_hash'),
  /** Always 1. Someone who fails the age check never gets a row, and the birth year is not kept. */
  agePassed: integer('age_passed').notNull(),
  /** The crew whose link brought them. Set once: K is calculated from it. */
  originCrewId: text('origin_crew_id').references((): AnySQLiteColumn => crews.id),
  createdAt: integer('created_at').notNull(),
  lastSeenAt: integer('last_seen_at').notNull(),
}, (t) => [check('players_age_passed', sql`${t.agePassed} = 1`)])

export const crews = sqliteTable('crews', {
  id: text().primaryKey(),
  code: text().notNull().unique(),
  creatorId: text('creator_id').notNull().references((): AnySQLiteColumn => players.id),
  timezone: text().notNull(),
  createdAt: integer('created_at').notNull(),
})

export const seats = sqliteTable('seats', {
  id: text().primaryKey(),
  crewId: text('crew_id').notNull().references(() => crews.id),
  name: text().notNull(),
  /** Lower-cased in code, because SQLite only folds A to Z. */
  nameKey: text('name_key').notNull(),
  playerId: text('player_id').references(() => players.id),
  createdBy: text('created_by').notNull().references(() => players.id),
  createdAt: integer('created_at').notNull().default(0),
  claimedAt: integer('claimed_at'),
  removedAt: integer('removed_at'),
}, (t) => [
  uniqueIndex('seats_active_name').on(t.crewId, t.nameKey).where(sql`${t.removedAt} is null`),
  uniqueIndex('seats_active_player').on(t.crewId, t.playerId).where(sql`${t.removedAt} is null and ${t.playerId} is not null`),
  index('seats_by_player').on(t.playerId),
])

export const questions = sqliteTable('questions', {
  id: text().primaryKey(),
  text: text().notNull(),
  shortLabel: text('short_label').notNull(),
  lowLabel: text('low_label').notNull(),
  highLabel: text('high_label').notNull(),
  status: text().notNull(),
})

export const schedule = sqliteTable('schedule', {
  dayNumber: integer('day_number').primaryKey(),
  date: text().notNull().unique(),
  questionId: text('question_id').notNull().references(() => questions.id),
})

export const answers = sqliteTable('answers', {
  playerId: text('player_id').notNull().references(() => players.id),
  date: text().notNull(),
  value: integer().notNull(),
  createdAt: integer('created_at').notNull(),
}, (t) => [primaryKey({ columns: [t.playerId, t.date] }), inRange('answers_value', t.value)])

export const placements = sqliteTable('placements', {
  crewId: text('crew_id').notNull().references(() => crews.id),
  date: text().notNull(),
  fromPlayerId: text('from_player_id').notNull().references(() => players.id),
  toSeatId: text('to_seat_id').notNull().references(() => seats.id),
  value: integer().notNull(),
  createdAt: integer('created_at').notNull(),
}, (t) => [primaryKey({ columns: [t.crewId, t.date, t.fromPlayerId, t.toSeatId] }), inRange('placements_value', t.value)])

export const worldGuesses = sqliteTable('world_guesses', {
  playerId: text('player_id').notNull().references(() => players.id),
  date: text().notNull(),
  value: integer().notNull(),
}, (t) => [primaryKey({ columns: [t.playerId, t.date] }), inRange('world_guesses_value', t.value)])

export const reports = sqliteTable('reports', {
  id: text().primaryKey(),
  crewId: text('crew_id').notNull().references(() => crews.id),
  seatId: text('seat_id').references(() => seats.id),
  reason: text().notNull(),
  createdAt: integer('created_at').notNull(),
  resolvedAt: integer('resolved_at'),
})

/** Counts for limits longer than a minute. The key is a keyed hash, so no address is kept. */
export const limits = sqliteTable('limits', {
  keyHash: text('key_hash').primaryKey(),
  startedAt: integer('started_at').notNull(),
  count: integer().notNull(),
})

/** One row per finished write that carried an Idempotency-Key. Kept for two days. */
export const retryKeys = sqliteTable('retry_keys', {
  keyHash: text('key_hash').primaryKey(),
  requestHash: text('request_hash').notNull(),
  playerId: text('player_id').notNull().references(() => players.id),
  /** Whether this write created the player, so a lost cookie can be sent again. */
  createdPlayer: integer('created_player', { mode: 'boolean' }).notNull(),
  createdAt: integer('created_at').notNull(),
  /** The crew code, for a write that made a crew. Never a value. */
  crewCode: text('crew_code'),
}, (t) => [index('retry_keys_by_age').on(t.createdAt)])
