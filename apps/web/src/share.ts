export type Shared = 'shared' | 'cancelled' | 'copied' | 'failed'

/** Opens the phone's share sheet. The player picks who gets it. Copies if there is no sheet. */
export async function share(text: string): Promise<Shared> {
  if (navigator.share) {
    try {
      await navigator.share({ text })
      return 'shared'
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled'
    }
  }
  return copy(text)
}

export async function copy(text: string): Promise<Shared> {
  try {
    await navigator.clipboard.writeText(text)
    return 'copied'
  } catch {
    return 'failed'
  }
}
