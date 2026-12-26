export const NAME_SPACING = 28

export const snapToLine = (y: number, height: number) => Math.min(height, Math.max(0, y))
export const valueToY = (value: number, height: number) => height * (1 - value / 100)
export const yToValue = (y: number, height: number) =>
  Math.round(100 * (1 - snapToLine(y, height) / height))

export type Side = 'left' | 'right'
export type Spot = { labelY: number; side: Side }

/**
 * Finds a place for each name: as near its true position as it can be while
 * staying NAME_SPACING from its neighbours and inside the line.
 */
export function fanOut(ys: number[], height: number, sides: 'left' | 'both'): Spot[] {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y || a.i - b.i)
  const out: Spot[] = Array(ys.length)
  const groups: Side[] = sides === 'left' ? ['left'] : ['left', 'right']
  groups.forEach((side, g) => {
    const mine = order.filter((_, k) => k % groups.length === g)
    const placed = spread(mine.map((m) => m.y), height)
    mine.forEach((m, k) => (out[m.i] = { labelY: placed[k]!, side }))
  })
  return out
}

/** Least total movement for sorted positions with a minimum spacing. */
function spread(ys: number[], height: number) {
  const step = Math.min(NAME_SPACING, height / Math.max(1, ys.length - 1))
  const blocks: { sum: number; n: number }[] = []
  ys.forEach((y, i) => {
    blocks.push({ sum: y - i * step, n: 1 })
    while (blocks.length > 1) {
      const b = blocks.at(-1)!
      const a = blocks.at(-2)!
      if (a.sum / a.n <= b.sum / b.n) break
      blocks.splice(-2, 2, { sum: a.sum + b.sum, n: a.n + b.n })
    }
  })
  const max = height - (ys.length - 1) * step
  return blocks
    .flatMap((b) => Array<number>(b.n).fill(Math.min(max, Math.max(0, b.sum / b.n))))
    .map((z, i) => z + i * step)
}
