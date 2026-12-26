export const gap = (placement: number, answer: number) => Math.abs(placement - answer)

export type Rating = { emoji: string; label: string }

export function rating(gap: number): Rating {
  if (gap <= 5) return { emoji: '🎯', label: 'Spot on' }
  if (gap <= 15) return { emoji: '🟢', label: 'Close' }
  if (gap <= 30) return { emoji: '🟡', label: 'Off' }
  return { emoji: '🔴', label: 'Way off' }
}

/** Addressed to the person who was guessed. */
export function verdict(gap: number, guesser: string) {
  if (gap <= 5) return `${gap} off. Slightly creepy.`
  if (gap <= 15) return `${gap} off. Solid friend.`
  if (gap <= 30) return `${gap} off. You two should talk.`
  return `${gap} off. ${guesser} has never met you.`
}
