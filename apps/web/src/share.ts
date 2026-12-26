export type Shared = 'shared' | 'cancelled' | 'copied' | 'saved' | 'failed'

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

/** Shares a picture, or saves it where pictures cannot be shared. */
export async function sharePicture(blob: Blob): Promise<Shared> {
  const file = new File([blob], 'put-you-at.png', { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return 'shared'
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled'
    }
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
  return 'saved'
}
