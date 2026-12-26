import { and, eq } from 'drizzle-orm'
import { Refusal, type Db } from './context.ts'
import { answers, questions, schedule } from './schema.ts'

export async function questionOn(db: Db, date: string) {
  const [row] = await db.select({
    dayNumber: schedule.dayNumber, text: questions.text, shortLabel: questions.shortLabel,
    lowLabel: questions.lowLabel, highLabel: questions.highLabel,
  }).from(schedule).innerJoin(questions, eq(questions.id, schedule.questionId)).where(eq(schedule.date, date))
  if (!row) throw new Refusal(503, 'no_question', 'There’s no question for today yet.')
  return row
}

export async function answerOn(db: Db, playerId: string, date: string) {
  const row = await db.query.answers.findFirst({ where: and(eq(answers.playerId, playerId), eq(answers.date, date)) })
  return row?.value ?? null
}

export function needOpen(date: string, today: string) {
  if (date !== today) throw new Refusal(409, 'round_closed', 'That round is closed. There’s a new question.')
}
