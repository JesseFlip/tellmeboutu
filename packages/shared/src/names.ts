export const MAX_NAME = 12
export const MAX_FRIENDS = 7

export type NameCheck = { ok: true; name: string } | { ok: false; reason: string }

export function checkName(raw: string, taken: string[]): NameCheck {
  const name = raw.normalize('NFC').trim().replace(/\s+/g, ' ')
  if (!name) return { ok: false, reason: 'Type a first name.' }
  if ([...name].length > MAX_NAME) return { ok: false, reason: `Keep it to ${MAX_NAME} letters.` }
  if (!/^\p{L}[\p{L}\p{M}'’. -]*$/u.test(name))
    return { ok: false, reason: 'Letters only. A first name or nickname.' }
  if (taken.some((t) => t.toLowerCase() === name.toLowerCase()))
    return { ok: false, reason: `There’s already a ${name}. Try a nickname.` }
  return { ok: true, name }
}
