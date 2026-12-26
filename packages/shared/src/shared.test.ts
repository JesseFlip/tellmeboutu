import { describe, expect, it } from 'vitest'
import questions from '../../../content/questions.json'
import {
  COATS, buildNudge, checkName, coatFor, dayNumber, fanOut, gameDate, gap, questionFor,
  rating, snapToLine, valueToY, verdict, yToValue,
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
  it('gives consecutive days different questions and repeats after a full cycle', () => {
    const n = dayNumber('2026-12-28')
    expect(dayNumber('2026-12-29')).toBe(n + 1)
    expect(questionFor(n)).not.toEqual(questionFor(n + 1))
    expect(questionFor(n + questions.length)).toEqual(questionFor(n))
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

describe('nudge', () => {
  it('names the friend and the topic, and carries no guess', () => {
    const text = buildNudge({ to: 'Maya', topic: 'texting back' })
    expect(text).toContain('Maya')
    expect(text).toContain('texting back')
    expect(text).not.toMatch(/\d/)
  })
  it('swaps in the crew link once there is one', () => {
    const text = buildNudge({ to: 'Maya', topic: 'texting back', link: 'putyouat.com/c/K7Q2M9' })
    expect(text).toContain('putyouat.com/c/K7Q2M9')
    expect(text).not.toContain('phone')
  })
})
