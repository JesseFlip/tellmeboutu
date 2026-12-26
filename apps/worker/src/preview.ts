export type Preview = { from: string; names: string[] }

/** What the preview says. It names people and never hints at where anyone was put. */
export function previewText({ from, names }: Preview) {
  if (!names.length) return `Where would ${from} put you?`
  const shown = names.slice(0, 3).join(', ')
  return `${shown}${names.length > 3 ? ` +${names.length - 3}` : ''}: where did ${from} put you?`
}
