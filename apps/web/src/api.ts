import type { CrewView, TodayView } from '@putyouat/shared'

export class Problem extends Error {
  constructor(readonly code: string, message: string) { super(message) }
}

/** The same request keeps the same key until it gets through, even across a reload. */
async function keyFor(request: string) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(request)))
  const name = `putyouat.key.${Array.from(digest.slice(0, 12), (b) => b.toString(16)).join('')}`
  try {
    const key = sessionStorage.getItem(name) ?? crypto.randomUUID()
    sessionStorage.setItem(name, key)
    return { key, done: () => sessionStorage.removeItem(name) }
  } catch {
    return { key: crypto.randomUUID(), done: () => {} }
  }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const text = body === undefined ? undefined : JSON.stringify(body)
  const once = text === undefined ? null : await keyFor(`${method} ${path} ${text}`)
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method, body: text,
      headers: once ? { 'Content-Type': 'application/json', 'Idempotency-Key': once.key } : {},
    })
  } catch {
    throw new Problem('offline', 'No connection. Your spot is saved on this phone.')
  }
  const data = await res.json().catch(() => null)
  if (res.status < 500) once?.done()
  if (!res.ok || !data) throw new Problem(data?.error ?? 'server', data?.message ?? 'Something broke on our side. Try again.')
  return data as T
}

export const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

type Answer = { date: string; value: number; crew?: string; newPlayer?: { name: string; birthYear: number } }
type Placed = { name: string; value: number }

export const api = {
  today: () => call<TodayView>('GET', `/today?tz=${encodeURIComponent(timeZone)}`),
  answer: (a: Answer) => call('POST', '/answers', { ...a, timeZone }),
  start: (date: string, friends: Placed[]) => call<CrewView>('POST', '/crews', { date, timeZone, friends }),
  crew: (code: string) => call<CrewView>('GET', `/crews/${code}`),
  claim: (code: string, seatId: string) => call<CrewView>('POST', `/crews/${code}/claim`, { seatId }),
  addSeat: (code: string, name: string) => call<CrewView>('POST', `/crews/${code}/seats`, { name }),
  place: (code: string, date: string, seatId: string, value: number) =>
    call<CrewView>('POST', `/crews/${code}/placements`, { date, placements: [{ seatId, value }] }),
  removeSeat: (code: string, seatId: string) => call<CrewView>('DELETE', `/crews/${code}/seats/${seatId}`),
  reopen: (code: string, seatId: string) => call<CrewView>('POST', `/crews/${code}/seats/${seatId}/reopen`, {}),
  deleteMe: () => call('DELETE', '/me'),
}
