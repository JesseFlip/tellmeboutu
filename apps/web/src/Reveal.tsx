import { rating, valueToY, verdict } from '@putyouat/shared'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Line, nameClass, type Size } from './Line.tsx'
import s from './ui.module.css'

type Props = {
  head: ReactNode
  low: string
  high: string
  me: string
  guesser: string
  answer: number
  placement: number
  gap: number
  announce: (text: string) => void
  onDone: () => void
}

const HOLD = 400
const DROP = 600
const COUNT = 600

export function Reveal({ head, low, high, me, guesser, answer, placement, gap, announce, onDone }: Props) {
  const [done, setDone] = useState(false)
  const count = useRef<HTMLParagraphElement>(null)
  const finish = () => {
    setDone(true)
    announce(`You said ${answer}. ${guesser} put you at ${placement}. ${verdict(gap, guesser)}`)
  }
  return (
    <main className={s.screen}>
      <div className={s.head}>{head}</div>
      <Line low={low} high={high}>
        {(size) => <Drop {...{ size, me, guesser, answer, placement, gap, count }} onFinish={finish} />}
      </Line>
      <div className={s.foot}>
        <p key={String(done)} ref={count} className={s.gap} aria-hidden="true" data-testid="gap">{done ? gap : ''}&nbsp;</p>
        {/* Laid out from the start, so nothing shifts when it appears. */}
        <p className={s.verdict} style={{ visibility: done ? 'visible' : 'hidden' }} data-testid="verdict">
          <span aria-hidden="true">{rating(gap).emoji} </span>{verdict(gap, guesser)}
        </p>
        <button className={s.main} style={{ visibility: done ? 'visible' : 'hidden' }} onClick={onDone}>Pass it on</button>
      </div>
    </main>
  )
}

type DropProps = Pick<Props, 'me' | 'guesser' | 'answer' | 'placement' | 'gap'> & {
  size: Size
  count: React.RefObject<HTMLParagraphElement | null>
  onFinish: () => void
}

function Drop({ size: { h }, me, guesser, answer, placement, gap, count, onFinish }: DropProps) {
  const theirs = useRef<HTMLDivElement>(null)
  const bracket = useRef<HTMLDivElement>(null)
  const mineY = valueToY(answer, h)
  const theirY = valueToY(placement, h)

  // Plays once. A later resize only moves the finished marks.
  useLayoutEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return onFinish()
    const above = -theirs.current!.parentElement!.getBoundingClientRect().top - 40
    const moves = [
      theirs.current!.animate(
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
      {gap > 0 && (
        <div ref={bracket} className={s.bracket}
          style={{ top: Math.min(mineY, theirY), height: Math.abs(mineY - theirY), transformOrigin: mineY < theirY ? 'top' : 'bottom' }} />
      )}
      {gap === 0 && <div ref={bracket} />}
      <div className={`${s.mark} ${s.fixed} ${s.mine}`} style={{ transform: `translateY(${mineY}px)` }}>
        <span className={nameClass(me)} data-side="left">{me}</span>
        <span className={s.value} data-side="left">{answer}</span>
      </div>
      <div ref={theirs} className={`${s.mark} ${s.fixed}`} style={{ transform: `translateY(${theirY}px)` }}>
        <span className={nameClass(guesser)} data-side="right">{guesser}</span>
        <span className={s.value} data-side="right">{placement}</span>
      </div>
    </div>
  )
}
