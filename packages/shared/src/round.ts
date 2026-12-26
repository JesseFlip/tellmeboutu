/** Everything about one crew's round. Server only: it holds the secrets. */
export type RoundData = {
  creatorId: string
  seats: { id: string; name: string; playerId: string | null }[]
  answers: { playerId: string; value: number }[]
  placements: { fromPlayerId: string; toSeatId: string; value: number }[]
}

export type Hidden = { locked: true } | { locked: false; value: number }
export const LOCKED: Hidden = { locked: true }

export type Stranger = { seatId: string; name: string; claimed: boolean }
export type Member = Stranger & {
  answered: boolean
  /** Your placement of them, or null if you haven't placed them. */
  yourPlacement: number | null
  answer: Hidden
  /** Their placement of you, or null if they haven't placed you. */
  aboutYou: Hidden | null
}
export type RoundView =
  | { startedBy: string | null; you: null; others: Stranger[] }
  | { startedBy: string | null; you: { seatId: string; name: string; answer: number | null }; others: Member[] }

/**
 * The secrecy rule, and the only way a round leaves the server.
 * - A placement about you appears only after you have answered.
 * - Someone's answer appears only after you have both answered and you have placed them.
 * - Placements between two other people never appear.
 */
export function viewRound(data: RoundData, viewerId: string | null): RoundView {
  const startedBy = data.seats.find((s) => s.playerId === data.creatorId)?.name ?? null
  const mine = viewerId === null ? undefined : data.seats.find((s) => s.playerId === viewerId)
  const stranger = (s: RoundData['seats'][number]): Stranger => ({ seatId: s.id, name: s.name, claimed: s.playerId !== null })
  if (!mine) return { startedBy, you: null, others: data.seats.map(stranger) }

  const answerOf = (playerId: string | null) => data.answers.find((a) => a.playerId === playerId)?.value ?? null
  const placement = (from: string | null, to: string) =>
    data.placements.find((p) => p.fromPlayerId === from && p.toSeatId === to)?.value ?? null
  const show = (allowed: boolean, value: number | null): Hidden =>
    allowed && value !== null ? { locked: false, value } : LOCKED

  const yourAnswer = answerOf(viewerId)
  return {
    startedBy,
    you: { seatId: mine.id, name: mine.name, answer: yourAnswer },
    others: data.seats.filter((s) => s !== mine).map((s) => {
      const theirAnswer = answerOf(s.playerId)
      const yourPlacement = placement(viewerId, s.id)
      const aboutYou = placement(s.playerId, mine.id)
      return {
        ...stranger(s),
        answered: theirAnswer !== null,
        yourPlacement,
        answer: show(yourAnswer !== null && yourPlacement !== null, theirAnswer),
        aboutYou: aboutYou === null ? null : show(yourAnswer !== null, aboutYou),
      }
    }),
  }
}
