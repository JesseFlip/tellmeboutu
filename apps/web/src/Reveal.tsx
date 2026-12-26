import { valueToY } from '@putyouat/shared'
import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Line, nameClass, type Size } from './Line.tsx'
import s from './ui.module.css'

export type Mark = { name: string; value: number }
type Props = {
  head: ReactNode
  low: string
  high: string
  /** Already on the line. */
  yours: Mark
  /** Drops in. */
  theirs: Mark
  gap: number
  emoji: string
  verdict: string
  /** What a screen reader hears at the end. */
  say: string
  announce: (text: string) => void
  extra?: ReactNode
  onDone: () => void
}

const HOLD = 400
const DROP = 600
const COUNT = 600

export function Reveal({ head, low, high, yours, theirs, gap, emoji, verdict, say, announce, extra, onDone }: Props) {
  const [done, setDone] = useState(false)
  const count = useRef<HTMLParagraphElement>(null)
  const after = { visibility: done ? 'visible' : 'hidden' } as const
  return (
    <main className={s.screen}>
      <div className={s.head}>{head}</div>
      <Line low={low} high={high}>
        {(size) => <Drop {...{ size, yours, theirs, gap, count }} onFinish={() => { setDone(true); announce(say) }} />}
      </Line>
      <div className={s.foot}>
        <p key={String(done)} ref={count} className={s.gap} aria-hidden="true" data-testid="gap">{done ? gap : ''}&nbsp;</p>
        {/* Laid out from the start, so nothing shifts when it appears. */}
        <p className={s.verdict} style={after} data-testid="verdict"><span aria-hidden="true">{emoji} </span>{verdict}</p>
        <button className={s.main} style={after} onClick={onDone}>Keep going</button>
        {extra && <div style={after}>{extra}</div>}
      </div>
    </main>
  )
}

type DropProps = Pick<Props, 'yours' | 'theirs' | 'gap'> & {
  size: Size
  count: RefObject<HTMLParagraphElement | null>
  onFinish: () => void
}

function Drop({ size: { h }, yours, theirs, gap, count, onFinish }: DropProps) {
  const falling = useRef<HTMLDivElement>(null)
  const bracket = useRef<HTMLDivElement>(null)
  const yourY = valueToY(yours.value, h)
  const theirY = valueToY(theirs.value, h)

  // Plays once. A later resize only moves the finished marks.
  useLayoutEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return onFinish()
    const above = -falling.current!.parentElement!.getBoundingClientRect().top - 40
    const moves = [
      falling.current!.animate(
        [{ transform: `translateY(${above}px)` }, { transform: `translateY(${theirY}px)` }],
        { delay: HOLD, duration: DROP, fill: 'backwards', easing: 'cubic-bezier(.3,1.25,.5,1)' }),
      bracket.current!.animate(
        [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }],
        { delay: HOLD + DROP, duration: COUNT, fill: 'backwards', easing: 'ease-out' }),
    ]
    let frame = 0
    let start = 0
    const tick = (now: number) => {
      start ||= now
      const t = (now - start - HOLD - DROP) / COUNT
      if (t >= 1) return onFinish()
      if (t >= 0 && count.current) count.current.textContent = String(Math.round(gap * (1 - (1 - t) ** 2)))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      moves.forEach((m) => m.cancel())
    }
  }, [])

  return (
    <div className={s.reveal} aria-hidden="true">
      <div ref={bracket} className={s.bracket} hidden={gap === 0}
        style={{ top: Math.min(yourY, theirY), height: Math.abs(yourY - theirY), transformOrigin: yourY < theirY ? 'top' : 'bottom' }} />
      <div className={`${s.mark} ${s.fixed} ${s.mine}`} style={{ transform: `translateY(${yourY}px)` }}>
        <span className={nameClass(yours.name)} data-side="left">{yours.name}</span>
        <span className={s.value} data-side="left">{yours.value}</span>
      </div>
      <div ref={falling} className={`${s.mark} ${s.fixed}`} style={{ transform: `translateY(${theirY}px)` }}>
        <span className={nameClass(theirs.name)} data-side="right">{theirs.name}</span>
        <span className={s.value} data-side="right">{theirs.value}</span>
      </div>
    </div>
  )
}
