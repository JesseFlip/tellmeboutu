/** Small things kept on this phone. The game still works if storage is blocked. */
const read = <T,>(key: string): T | null => {
  try { return JSON.parse(localStorage.getItem(`putyouat.${key}`) ?? 'null') as T | null } catch { return null }
}
const write = (key: string, value: unknown) => {
  try {
    if (value === null) localStorage.removeItem(`putyouat.${key}`)
    else localStorage.setItem(`putyouat.${key}`, JSON.stringify(value))
  } catch { /* Nothing to do. */ }
}

/** Where the mark was when a lock did not get through. */
export const savedMark = (id: string) => {
  const mark = read<{ id: string; value: number }>('mark')
  return mark?.id === id ? mark.value : null
}
export const saveMark = (id: string, value: number) => write('mark', { id, value })

export type Draft = { date: string; friends: { name: string; value: number | null }[] }
export const loadDraft = (date: string) => {
  const draft = read<Draft>('draft')
  return draft?.date === date ? draft : null
}
export const saveDraft = (draft: Draft | null) => write('draft', draft)

/** Which reveals this phone has already played today, so each plays once. */
export const seenIn = (round: string) => {
  const seen = read<{ round: string; ids: string[] }[]>('seen') ?? []
  return seen.find((s) => s.round === round)?.ids ?? []
}
export const markSeen = (round: string, id: string) => {
  const others = (read<{ round: string; ids: string[] }[]>('seen') ?? []).filter((s) => s.round !== round)
  write('seen', [...others.slice(-20), { round, ids: [...seenIn(round), id] }])
}

export const forgetDevice = () => ['mark', 'draft', 'seen', 'm1'].forEach((k) => write(k, null))
