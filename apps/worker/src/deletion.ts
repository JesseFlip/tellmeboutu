import type { D1Database } from '@cloudflare/workers-types'

/**
 * Removes a player and everything that refers to them, in one transaction.
 * A crew they started passes to its longest-standing other member. A crew with
 * nobody else in it goes.
 */
export async function deletePlayer(d1: D1Database, playerId: string) {
  const gone = 'select id from crews where creator_id = ?1' // Once the others have a new owner.
  const theirs = 'select id from seats where player_id = ?1 or (created_by = ?1 and player_id is null)'
  await d1.batch([
    `update crews set creator_id = (select player_id from seats
       where crew_id = crews.id and player_id is not null and player_id <> ?1 and removed_at is null order by claimed_at limit 1)
     where creator_id = ?1 and exists (select 1 from seats
       where crew_id = crews.id and player_id is not null and player_id <> ?1 and removed_at is null)`,
    `delete from reports where crew_id in (${gone})`,
    `delete from placements where crew_id in (${gone})`,
    `delete from seats where crew_id in (${gone})`,
    `update players set origin_crew_id = null where origin_crew_id in (${gone})`,
    'delete from crews where creator_id = ?1',
    `update reports set seat_id = null where seat_id in (${theirs})`,
    `delete from placements where from_player_id = ?1 or to_seat_id in (${theirs})`,
    `delete from seats where id in (${theirs})`,
    'update seats set created_by = player_id where created_by = ?1',
    'delete from answers where player_id = ?1',
    'delete from world_guesses where player_id = ?1',
    'delete from retry_keys where player_id = ?1',
    'delete from players where id = ?1',
  ].map((q) => d1.prepare(q).bind(playerId)))
}
