// Prints SQL that loads the questions and schedules one a day, in order.
//   node db/seed.ts 2026-12-28 [days] [--drafts]
// Only approved questions are used unless --drafts is given.
import { pathToFileURL } from 'node:url'
import questions from '../content/questions.json' with { type: 'json' }

const quote = (s: string) => `'${s.replaceAll("'", "''")}'`

export function seedSql(start: string, days: number, drafts: boolean) {
  const use = questions.filter((q) => drafts || q.status === 'approved')
  if (!use.length) throw new Error('No approved questions in content/questions.json. Use --drafts for local testing.')
  const day = (n: number) => new Date(Date.parse(`${start}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
  return [
    ...use.map((q) => `insert or replace into questions values (${[q.id, q.text, q.short_label, q.low_label, q.high_label, q.status].map(quote).join(', ')});`),
    ...Array.from({ length: days }, (_, n) =>
      `insert or ignore into schedule values (${n + 1}, ${quote(day(n))}, ${quote(use[n % use.length]!.id)});`),
  ]
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [start = '', days = '60'] = process.argv.slice(2).filter((a) => !a.startsWith('--'))
  if (!/^\d{4}-\d\d-\d\d$/.test(start)) throw new Error('Give a start date, like 2026-12-28.')
  console.log(seedSql(start, Number(days), process.argv.includes('--drafts')).join('\n'))
}
