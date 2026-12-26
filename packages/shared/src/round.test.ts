import { describe, expect, it } from 'vitest'
import { LOCKED, viewRound, type RoundData } from './index.ts'

// Every hidden number is unique, so finding one in a response says exactly what leaked.
const VIEWER = 11, TARGET = 22, THIRD = 33
const V_ON_T = 44, T_ON_V = 55, T_ON_3 = 66, THREE_ON_T = 77, THREE_ON_V = 88
const flags = ['member', 'viewerAnswered', 'targetClaimed', 'targetAnswered', 'viewerPlaced', 'targetPlaced'] as const
type State = Record<(typeof flags)[number], boolean>

const states: State[] = Array.from({ length: 2 ** flags.length }, (_, n) =>
  Object.fromEntries(flags.map((f, i) => [f, Boolean(n & (1 << i))])) as State)
  // Nobody answers or places without having a seat first.
  .filter((s) => (s.member || (!s.viewerAnswered && !s.viewerPlaced)) && (s.targetClaimed || (!s.targetAnswered && !s.targetPlaced)))

function build(s: State): RoundData {
  const maybe = <T,>(yes: boolean, x: T) => (yes ? [x] : [])
  return {
    creatorId: 'third',
    seats: [
      { id: 'sv', name: 'Vi', playerId: s.member ? 'viewer' : null },
      { id: 'st', name: 'Tam', playerId: s.targetClaimed ? 'target' : null },
      { id: 's3', name: 'Theo', playerId: 'third' },
    ],
    answers: [
      ...maybe(s.viewerAnswered, { playerId: 'viewer', value: VIEWER }),
      ...maybe(s.targetAnswered, { playerId: 'target', value: TARGET }),
      { playerId: 'third', value: THIRD },
    ],
    placements: [
      ...maybe(s.viewerPlaced, { fromPlayerId: 'viewer', toSeatId: 'st', value: V_ON_T }),
      ...maybe(s.targetPlaced, { fromPlayerId: 'target', toSeatId: 'sv', value: T_ON_V }),
      ...maybe(s.targetPlaced, { fromPlayerId: 'target', toSeatId: 's3', value: T_ON_3 }),
      { fromPlayerId: 'third', toSeatId: 'st', value: THREE_ON_T },
      { fromPlayerId: 'third', toSeatId: 'sv', value: THREE_ON_V },
    ],
  }
}

const numbersIn = (x: unknown): number[] =>
  typeof x === 'number' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(numbersIn) : []

describe('the secrecy rule, over every state', () => {
  it.each(states.map((s) => [flags.filter((f) => s[f]).join(' + ') || 'a stranger with the link', s] as const))('%s', (_, s) => {
    const view = viewRound(build(s), 'viewer')
    const allowed = new Set<number>()
    if (s.viewerAnswered) allowed.add(VIEWER).add(THREE_ON_V)
    if (s.viewerPlaced) allowed.add(V_ON_T)
    if (s.viewerAnswered && s.targetPlaced) allowed.add(T_ON_V)
    if (s.viewerAnswered && s.targetAnswered && s.viewerPlaced) allowed.add(TARGET)
    expect(new Set(numbersIn(view))).toEqual(allowed)
  })

  it('covers every reachable state', () => expect(states).toHaveLength(5 * 5))
})

describe('what a viewer sees', () => {
  const all = Object.fromEntries(flags.map((f) => [f, true])) as State

  it('marks a hidden value as locked, with nothing else', () => {
    const view = viewRound(build({ ...all, viewerAnswered: false }), 'viewer')
    if (!view.you) throw new Error('expected a member')
    const tam = view.others.find((o) => o.name === 'Tam')!
    expect(tam.aboutYou).toEqual({ locked: true })
    expect(tam.answer).toEqual({ locked: true })
    expect(LOCKED).toEqual({ locked: true })
  })
  it('shows a full reveal once everything is locked in', () => {
    const tam = viewRound(build(all), 'viewer').others.find((o) => o.name === 'Tam')
    expect(tam).toEqual({
      seatId: 'st', name: 'Tam', claimed: true, answered: true,
      yourPlacement: V_ON_T, answer: { locked: false, value: TARGET }, aboutYou: { locked: false, value: T_ON_V },
    })
  })
  it('gives a stranger only names and who started it', () => {
    expect(viewRound(build({ ...all, member: false, viewerAnswered: false, viewerPlaced: false }), null)).toEqual({
      startedBy: 'Theo', you: null,
      others: [
        { seatId: 'sv', name: 'Vi', claimed: false }, { seatId: 'st', name: 'Tam', claimed: true }, { seatId: 's3', name: 'Theo', claimed: true },
      ],
    })
  })
})
