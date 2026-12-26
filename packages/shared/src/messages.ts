import type { CrewView } from './view.ts'
import { gap, rating } from './scoring.ts'

/** What gets sent. None of these can carry a placement or an answer. */
export const buildInvite = ({ topic, link }: { topic: string; link: string }) =>
  ['I put you all on the line 👀', `today: ${topic}`, link].join('\n')

export const buildNudge = ({ to, topic, link }: { to: string; topic: string; link: string }) =>
  [`${to}, I put you on the line 👀`, `today: ${topic}`, link].join('\n')

/** How close you were on everyone you've seen revealed. */
export function gapsIn(view: CrewView) {
  if (!view.you) return []
  return view.others.flatMap((o) =>
    o.answer.locked || o.yourPlacement === null ? [] : [{ name: o.name, gap: gap(o.yourPlacement, o.answer.value) }])
}

/** Ratings only. With one friend the average would be their exact gap, so it waits for two. */
export function buildResult(view: CrewView, link: string) {
  const gaps = gapsIn(view)
  const average = Math.round(gaps.reduce((sum, g) => sum + g.gap, 0) / gaps.length)
  return [
    `Put You At #${view.question.dayNumber}: ${view.question.shortLabel}`,
    gaps.map((g) => `${g.name} ${rating(g.gap).emoji}`).join('  '),
    ...(gaps.length > 1 ? [`${average} off on average`] : []),
    link,
  ].join('\n')
}
