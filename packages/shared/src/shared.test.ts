import { describe, expect, it } from 'vitest'
import questions from '../../../content/questions.json'
import {
  COATS, buildInvite, buildNudge, buildResult, checkName, coatFor, fanOut, gameDate, gap,
  rating, snapToLine, valueToY, verdict, verdictOnGuess, yToValue, type CrewView,
} from './index.ts'

describe('scoring', () => {
  it('measures the gap in either direction', () => {
    expect(gap(78, 41)).toBe(37)
    expect(gap(41, 78)).toBe(37)
    expect(gap(0, 100)).toBe(100)
    expect(gap(50, 50)).toBe(0)
  })
  it.each([[0, '🎯'], [5, '🎯'], [6, '🟢'], [15, '🟢'], [16, '🟡'], [30, '🟡'], [31, '🔴'], [100, '🔴']])(
    'rates %i as %s', (g, emoji) => expect(rating(g).emoji).toBe(emoji))
  it('uses the spec copy', () => {
    expect(verdict(3, 'Jesse')).toBe('3 off. Slightly creepy.')
    expect(verdict(11, 'Jesse')).toBe('11 off. Solid friend.')
    expect(verdict(24, 'Jesse')).toBe('24 off. You two should talk.')
    expect(verdict(37, 'Jesse')).toBe('37 off. Jesse has never met you.')
    expect(verdictOnGuess(37, 'Jesse')).toBe('37 off. Have you met Jesse?')
  })
})

describe('the day', () => {
  it('starts at 6 a.m. local time', () => {
    expect(gameDate(new Date(2026, 11, 28, 5, 59))).toBe('2026-12-27')
    expect(gameDate(new Date(2026, 11, 28, 6, 0))).toBe('2026-12-28')
    expect(gameDate(new Date(2027, 0, 1, 2, 0))).toBe('2026-12-31')
  })
  it('gives each weekday its coat', () => {
    expect(coatFor('2026-12-28')).toEqual({ name: 'Porch blue', hex: '#1F5F8B' })
    expect(coatFor('2026-12-27')).toEqual({ name: 'Slate', hex: '#3A3F47' })
    expect(COATS).toHaveLength(7)
  })
})

describe('questions', () => {
  it('has 30, each with labels and no duplicates', () => {
    expect(questions).toHaveLength(30)
    expect(new Set(questions.map((q) => q.text)).size).toBe(30)
    for (const q of questions) expect(q.short_label && q.low_label && q.high_label).toBeTruthy()
  })
})

describe('the line', () => {
  it('runs from 0 at the bottom to 100 at the top', () => {
    expect(valueToY(0, 400)).toBe(400)
    expect(valueToY(100, 400)).toBe(0)
    for (let v = 0; v <= 100; v++) expect(yToValue(valueToY(v, 283), 283)).toBe(v)
  })
  it('clamps touches beyond the ends', () => {
    expect(yToValue(-80, 400)).toBe(100)
    expect(yToValue(900, 400)).toBe(0)
    expect(snapToLine(-80, 400)).toBe(0)
    expect(snapToLine(900, 400)).toBe(400)
  })
  it('leaves separated names at their true positions', () => {
    expect(fanOut([10, 100, 200], 400, 'left').map((p) => p.labelY)).toEqual([10, 100, 200])
  })
  it.each([[200], [0], [400]])('separates 7 names that share position %i', (y) => {
    const out = fanOut(Array(7).fill(y), 400, 'left')
    const ys = out.map((p) => p.labelY).sort((a, b) => a - b)
    ys.slice(1).forEach((v, i) => expect(v - ys[i]!).toBeGreaterThanOrEqual(27.99))
    expect(ys[0]).toBeGreaterThanOrEqual(0)
    expect(ys.at(-1)).toBeLessThanOrEqual(400)
    expect(out.every((p) => p.side === 'left')).toBe(true)
  })
  it('uses both sides when it may, and keeps input order in the result', () => {
    const out = fanOut([200, 10, 201, 199], 400, 'both')
    expect(out[1]!.labelY).toBe(10)
    expect(new Set(out.map((p) => p.side)).size).toBe(2)
  })
})

describe('names', () => {
  it('accepts first names and nicknames', () => {
    for (const n of ['Maya', ' Dev ', 'Zoë', "D'Arcy", 'Mary-Ann', 'JJ']) expect(checkName(n, []).ok).toBe(true)
    expect(checkName('  Big   Mike ', [])).toEqual({ ok: true, name: 'Big Mike' })
  })
  it('refuses handles, numbers, long names and repeats', () => {
    for (const n of ['', '@maya', 'Maya2', 'Maximilianus1', 'Bartholomewson']) expect(checkName(n, []).ok).toBe(false)
    expect(checkName('maya', ['Maya']).ok).toBe(false)
  })
})

describe('messages', () => {
  const link = 'https://putyouat.com/c/KRQTMV'
  const other = (name: string, yourPlacement: number | null, answer: number | null) => ({
    seatId: name, name, claimed: true, answered: answer !== null, yourPlacement, aboutYou: null,
    answer: answer === null ? { locked: true as const } : { locked: false as const, value: answer },
  })
  const view = (...others: ReturnType<typeof other>[]): CrewView => ({
    code: 'KRQTMV', date: '2026-12-28', isCreator: true, player: null, startedBy: 'Jesse',
    question: { dayNumber: 41, text: '', shortLabel: 'texting back', lowLabel: '', highLabel: '' },
    you: { seatId: 'me', name: 'Jesse', answer: 50 }, others,
  })
  it('invites and nudges with the link and no guess', () => {
    expect(buildInvite({ topic: 'texting back', link })).toBe(`I put you all on the line 👀\ntoday: texting back\n${link}`)
    const nudge = buildNudge({ to: 'Maya', topic: 'texting back', link })
    expect(nudge).toBe(`Maya, I put you on the line 👀\ntoday: texting back\n${link}`)
    expect(nudge).not.toMatch(/\d/)
  })
  it('matches the spec’s result, with ratings and never the answers', () => {
    expect(buildResult(view(other('Maya', 40, 44), other('Dev', 10, 30), other('Sam', 90, 57), other('Zoë', 5, null)), link))
      .toBe(`Put You At #41: texting back\nMaya 🎯  Dev 🟡  Sam 🔴\n19 off on average\n${link}`)
  })
  it('leaves the average out while only one friend is revealed', () => {
    expect(buildResult(view(other('Maya', 40, 44), other('Dev', 10, null)), link)).toBe(`Put You At #41: texting back\nMaya 🎯\n${link}`)
  })
})
