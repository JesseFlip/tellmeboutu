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

/** The game's date on this device. Milestone 2 replaces this with the crew's time zone. */
export function gameDate(now: Date) {
  const back = now.getHours() < DAY_STARTS_AT_HOUR ? 1 : 0
  // Calendar arithmetic, not minus 6 hours, so daylight saving changes cannot shift it.
  return dateOf(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() - back) / DAY_MS)
}

export const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY_MS
export const dateOf = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10)
export const coatFor = (date: string) => COATS[new Date(`${date}T00:00:00Z`).getUTCDay()]!
export const questionFor = (day: number): Question => questions[day % questions.length]!
