import { describe, expect, it } from 'vitest'
import { claimable, newRound, reduce, revealFor, type Action, type Game } from './game.ts'

const start = newRound(100)
const play = (from: Game, ...actions: Action[]) => actions.reduce(reduce, from)
const placed = () =>
  play(start,
    { type: 'lockSelf', value: 60 },
    { type: 'setName', name: 'Jesse' },
    { type: 'setFriends', names: ['Maya', 'Dev'] },
    { type: 'lockPlacement', value: 78 },
    { type: 'lockPlacement', value: 20 })

describe('a round', () => {
  it('locks placements one at a time, in order', () => {
    const g = placed()
    expect(g.step).toBe('placed')
    expect(g.friends).toEqual([
      { name: 'Maya', placement: 78, answer: null },
      { name: 'Dev', placement: 20, answer: null },
    ])
  })
  it('never changes a locked placement or answer', () => {
    const g = placed()
    expect(reduce(g, { type: 'lockPlacement', value: 1 })).toBe(g)
    const answered = play(g, { type: 'pass' }, { type: 'claim', index: 0 }, { type: 'lockAnswer', value: 41 })
    expect(reduce(answered, { type: 'lockAnswer', value: 2 })).toBe(answered)
    const back = reduce(answered, { type: 'pass' })
    expect(reduce(back, { type: 'claim', index: 0 })).toBe(back)
  })
})

describe('secrecy', () => {
  it('gives no reveal until that friend has answered', () => {
    let g = placed()
    expect(revealFor(g, 0)).toEqual({ locked: true })
    g = reduce(reduce(g, { type: 'pass' }), { type: 'claim', index: 0 })
    expect(revealFor(g, 0)).toEqual({ locked: true })
    g = reduce(g, { type: 'lockAnswer', value: 41 })
    expect(revealFor(g, 0)).toEqual({ locked: false, placement: 78, answer: 41, gap: 37 })
    expect(revealFor(g, 1)).toEqual({ locked: true })
  })
  it('lists names to claim without any placement', () => {
    const list = claimable(placed())
    expect(list).toEqual([{ index: 0, name: 'Maya', rating: null }, { index: 1, name: 'Dev', rating: null }])
  })
})

describe('the next question', () => {
  it('keeps the names and nothing else', () => {
    const g = reduce(placed(), { type: 'nextDay' })
    expect(g).toEqual({ ...newRound(101), me: 'Jesse', friends: [
      { name: 'Maya', placement: null, answer: null }, { name: 'Dev', placement: null, answer: null }] })
    expect(reduce(g, { type: 'lockSelf', value: 5 }).step).toBe('place')
  })
})
