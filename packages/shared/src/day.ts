import questions from '../../../content/questions.json'

export type Question = (typeof questions)[number]

/** Sunday first, to match Date.getUTCDay(). */
export const COATS = [
  { name: 'Slate', hex: '#3A3F47' },
  { name: 'Porch blue', hex: '#1F5F8B' },
  { name: 'Garden green', hex: '#2E6B3F' },
  { name: 'Barn red', hex: '#8C2F39' },
  { name: 'Plum', hex: '#5B3F8C' },
  { name: 'Brick orange', hex: '#A32F1A' },
  { name: 'Deep teal', hex: '#0F6B6B' },
] as const

const DAY_STARTS_AT_HOUR = 6
const DAY_MS = 86_400_000

/** The game's date in a time zone, or on this device if none is given. */
export function gameDate(now: Date, timeZone?: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', hourCycle: 'h23',
  }).formatToParts(now)
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value)
  const back = get('hour') < DAY_STARTS_AT_HOUR ? 1 : 0
  // Reads the clock on the wall, so daylight saving changes cannot shift it.
  return dateOf(Date.UTC(get('year'), get('month') - 1, get('day') - back) / DAY_MS)
}

export function isTimeZone(name: string) {
  try {
    return Boolean(name && new Intl.DateTimeFormat('en-US', { timeZone: name }))
  } catch {
    return false
  }
}

/** Only the year is known, so the year someone turns 18 does not count yet. */
export const isAdult = (birthYear: number, today: string) => Number(today.slice(0, 4)) - birthYear > 18

export const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY_MS
export const dateOf = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10)
export const coatFor = (date: string) => COATS[new Date(`${date}T00:00:00Z`).getUTCDay()]!
export const questionFor = (day: number): Question => questions[day % questions.length]!
