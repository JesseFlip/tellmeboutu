import { describe, expect, it } from 'vitest'
import { gameDate, isAdult, isTimeZone } from './index.ts'

const at = (iso: string, zone: string) => gameDate(new Date(iso), zone)

describe('a crew’s day starts at 6 a.m. where its creator is', () => {
  it.each([
    // zone, 5:59 a.m. and 6:00 a.m. there on January 15, in UTC
    ['Pacific/Honolulu', '2027-01-15T15:59:59Z', '2027-01-15T16:00:00Z'],
    ['America/Chicago', '2027-01-15T11:59:59Z', '2027-01-15T12:00:00Z'], // Dallas
    ['Europe/London', '2027-01-15T05:59:59Z', '2027-01-15T06:00:00Z'],
    ['Pacific/Auckland', '2027-01-14T16:59:59Z', '2027-01-14T17:00:00Z'],
  ])('%s', (zone, before, after) => {
    expect(at(before, zone)).toBe('2027-01-14')
    expect(at(after, zone)).toBe('2027-01-15')
  })

  it('holds 6 a.m. on the clock across daylight saving changes', () => {
    // Dallas springs forward March 14, 2027 and falls back November 7, 2027.
    expect(at('2027-03-13T11:59:59Z', 'America/Chicago')).toBe('2027-03-12')
    expect(at('2027-03-13T12:00:00Z', 'America/Chicago')).toBe('2027-03-13')
    expect(at('2027-03-14T10:59:59Z', 'America/Chicago')).toBe('2027-03-13')
    expect(at('2027-03-14T11:00:00Z', 'America/Chicago')).toBe('2027-03-14')
    expect(at('2027-11-07T11:59:59Z', 'America/Chicago')).toBe('2027-11-06')
    expect(at('2027-11-07T12:00:00Z', 'America/Chicago')).toBe('2027-11-07')
    // London, March 28 and October 31, 2027.
    expect(at('2027-03-28T04:59:59Z', 'Europe/London')).toBe('2027-03-27')
    expect(at('2027-03-28T05:00:00Z', 'Europe/London')).toBe('2027-03-28')
    expect(at('2027-10-31T05:59:59Z', 'Europe/London')).toBe('2027-10-30')
    expect(at('2027-10-31T06:00:00Z', 'Europe/London')).toBe('2027-10-31')
    // Auckland falls back April 4 and springs forward September 26, 2027.
    expect(at('2027-04-03T17:59:59Z', 'Pacific/Auckland')).toBe('2027-04-03')
    expect(at('2027-04-03T18:00:00Z', 'Pacific/Auckland')).toBe('2027-04-04')
    expect(at('2027-09-25T16:59:59Z', 'Pacific/Auckland')).toBe('2027-09-25')
    expect(at('2027-09-25T17:00:00Z', 'Pacific/Auckland')).toBe('2027-09-26')
  })

  it.each(['Pacific/Honolulu', 'America/Chicago', 'Europe/London', 'Pacific/Auckland'])(
    'never skips or repeats a date in %s over a year', (zone) => {
      const hour = 3_600_000
      const start = Date.parse('2027-01-01T00:00:00Z')
      let last = gameDate(new Date(start), zone)
      let changes = 0
      for (let t = start; t < start + 366 * 24 * hour; t += hour) {
        const date = gameDate(new Date(t), zone)
        if (date === last) continue
        expect(Date.parse(date) - Date.parse(last)).toBe(24 * hour)
        last = date
        changes++
      }
      expect(changes).toBe(366)
    })

  it('puts Dallas and London on different dates at the same moment', () => {
    const now = '2027-01-15T08:00:00Z'
    expect(at(now, 'Europe/London')).toBe('2027-01-15')
    expect(at(now, 'America/Chicago')).toBe('2027-01-14')
  })
})

it('knows a real time zone', () => {
  expect(isTimeZone('America/Chicago')).toBe(true)
  expect(isTimeZone('Mars/Olympus')).toBe(false)
  expect(isTimeZone('')).toBe(false)
})

it('blocks anyone who could still be 17', () => {
  expect(isAdult(2008, '2026-12-28')).toBe(false)
  expect(isAdult(2007, '2026-12-28')).toBe(true)
  expect(isAdult(2008, '2027-01-01')).toBe(true)
})
