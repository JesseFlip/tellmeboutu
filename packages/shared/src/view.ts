import type { RoundView } from './round.ts'

export type Question = { dayNumber: number; text: string; shortLabel: string; lowLabel: string; highLabel: string }

/** GET /api/today */
export type TodayView = {
  date: string
  question: Question
  you: { name: string; answer: number | null; crews: { code: string; names: string[] }[] } | null
}

/** GET /api/crews/:code */
export type CrewView = {
  code: string
  date: string
  question: Question
  isCreator: boolean
  /** The viewer's own name and answer, which they have even before they claim a seat here. */
  player: { name: string; answer: number | null } | null
} & RoundView
