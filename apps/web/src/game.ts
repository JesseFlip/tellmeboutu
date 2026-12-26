import { gap, rating, type Rating } from '@putyouat/shared'

export type Step = 'self' | 'name' | 'friends' | 'place' | 'placed' | 'claim' | 'answer' | 'reveal' | 'nudge'
export type Friend = { name: string; placement: number | null; answer: number | null }
export type Game = {
  day: number
  step: Step
  me: string
  mine: number | null
  friends: Friend[]
  /** The friend now holding the phone. */
  current: number | null
  /** Where Back leads from the nudge screen. */
  nudgeFrom: 'placed' | 'claim'
}

export type Action =
  | { type: 'lockSelf'; value: number }
  | { type: 'setName'; name: string }
  | { type: 'setFriends'; names: string[] }
  | { type: 'lockPlacement'; value: number }
  | { type: 'pass' }
  | { type: 'claim'; index: number }
  | { type: 'unclaim' }
  | { type: 'lockAnswer'; value: number }
  | { type: 'openNudge' }
  | { type: 'closeNudge' }
  | { type: 'nextDay' }
  | { type: 'startOver' }

export const newRound = (day: number): Game => ({
  day, step: 'self', me: '', mine: null, friends: [], current: null, nudgeFrom: 'placed',
})

const blank = (name: string): Friend => ({ name, placement: null, answer: null })

export const roundFor = (day: number, old: Game): Game => ({
  ...newRound(day), me: old.me, friends: old.friends.map((f) => blank(f.name)),
})

export const nextToPlace = (g: Game) => g.friends.findIndex((f) => f.placement === null)

export function reduce(g: Game, a: Action): Game {
  switch (a.type) {
    case 'lockSelf':
      if (g.step !== 'self') return g
      return { ...g, mine: a.value, step: !g.me ? 'name' : g.friends.length ? 'place' : 'friends' }
    case 'setName':
      return g.step === 'name' ? { ...g, me: a.name, step: 'friends' } : g
    case 'setFriends':
      return g.step === 'friends' && a.names.length ? { ...g, friends: a.names.map(blank), step: 'place' } : g
    case 'lockPlacement': {
      if (g.step !== 'place') return g
      const i = nextToPlace(g)
      const friends = g.friends.map((f, k) => (k === i ? { ...f, placement: a.value } : f))
      return { ...g, friends, step: friends.every((f) => f.placement !== null) ? 'placed' : 'place' }
    }
    case 'pass':
      return g.step === 'placed' || g.step === 'reveal' ? { ...g, step: 'claim', current: null } : g
    case 'claim':
      return g.step === 'claim' && g.friends[a.index]?.answer === null
        ? { ...g, step: 'answer', current: a.index } : g
    case 'unclaim':
      return g.step === 'answer' ? { ...g, step: 'claim', current: null } : g
    case 'lockAnswer':
      if (g.step !== 'answer') return g
      return {
        ...g, step: 'reveal',
        friends: g.friends.map((f, k) => (k === g.current ? { ...f, answer: a.value } : f)),
      }
    case 'openNudge':
      return g.step === 'placed' || g.step === 'claim' ? { ...g, step: 'nudge', nudgeFrom: g.step } : g
    case 'closeNudge':
      return g.step === 'nudge' ? { ...g, step: g.nudgeFrom } : g
    case 'nextDay':
      return roundFor(g.day + 1, g)
    case 'startOver':
      return newRound(g.day)
  }
}

export type Reveal = { locked: true } | { locked: false; placement: number; answer: number; gap: number }

/** The only way a screen used by a friend may read a placement. */
export function revealFor(g: Game, index: number): Reveal {
  const f = g.friends[index]
  if (!f || f.placement === null || f.answer === null) return { locked: true }
  return { locked: false, placement: f.placement, answer: f.answer, gap: gap(f.placement, f.answer) }
}

export type Claimable = { index: number; name: string; rating: Rating | null }

export const claimable = (g: Game): Claimable[] =>
  g.friends.map((f, index) => {
    const r = revealFor(g, index)
    return { index, name: f.name, rating: r.locked ? null : rating(r.gap) }
  })

const KEY = 'putyouat.m1'

/** Sharing can make a phone reload the page, so the round is kept on the device. */
export function load(today: number): Game {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { today: number; game: Game } | null
    if (saved) return saved.today === today ? saved.game : roundFor(today, saved.game)
  } catch { /* Storage is blocked or unreadable: start fresh. */ }
  return newRound(today)
}

export function save(today: number, game: Game) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ today, game }))
  } catch { /* The round still works, it just won't survive a reload. */ }
}
