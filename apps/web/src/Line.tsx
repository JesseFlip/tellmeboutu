import { fanOut, valueToY } from '@putyouat/shared'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import s from './ui.module.css'

export type Size = { w: number; h: number }
export type Mark = { name: string; value: number; mine?: boolean }

/** Small repeatable wobble, so the pencil strokes look drawn but never change. */
const wobble = (n: number) => ((Math.sin(n * 127.1) * 43758.5453) % 1) * 2

function Pencil({ w, h }: Size) {
  const x = w / 2
  let line = `M${x} 0`
  for (let i = 1; i <= 10; i++) {
    const y = (h * i) / 10
    line += ` Q${x + wobble(i)} ${y - h / 20} ${x + wobble(i + 40) / 3} ${y}`
  }
  return (
    <svg className={s.pencil} aria-hidden="true">
      <path d={line} strokeWidth="3" />
      {Array.from({ length: 11 }, (_, i) => {
        const y = (h * i) / 10
        const half = i % 5 === 0 ? 15 : 9
        return (
          <path key={i} strokeWidth={i % 5 === 0 ? 2.5 : 1.8}
            d={`M${x - half - wobble(i + 7)} ${y + wobble(i + 9) / 2} L${x + half + wobble(i + 3)} ${y - wobble(i + 5) / 2}`} />
        )
      })}
    </svg>
  )
}

/** Long names are set a little smaller, so 12 letters fit beside the line at 360 px. */
export const nameClass = (name: string) => `${s.name} ${name.length > 10 ? s.long : ''}`

export function Line({ low, high, children }: { low: string; high: string; children: (size: Size) => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<Size | null>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight })
    measure()
    const watcher = new ResizeObserver(measure)
    watcher.observe(el)
    return () => watcher.disconnect()
  }, [])
  return (
    <div className={s.lineWrap}>
      <div className={s.end}>{high}</div>
      <div ref={ref} className={s.track} data-testid="track">
        {size && size.h > 0 && <><Pencil {...size} />{children(size)}</>}
      </div>
      <div className={s.end}>{low}</div>
    </div>
  )
}

/** Locked names. Crowded ones move apart, each with a leader to its true position. */
export function Marks({ marks, size: { w, h }, sides, dimmed }: { marks: Mark[]; size: Size; sides: 'left' | 'both'; dimmed?: boolean }) {
  const spots = fanOut(marks.map((m) => valueToY(m.value, h)), h, sides)
  return (
    <div className={`${s.resting} ${dimmed ? s.dimmed : ''}`}>
      <svg className={s.pencil} aria-hidden="true">
        {marks.map((m, i) => {
          const y = valueToY(m.value, h)
          const out = spots[i]!.side === 'left' ? -1 : 1
          const x = w / 2
          return (
            <path key={m.name} strokeWidth="2" style={m.mine ? { stroke: 'var(--yellow)' } : undefined}
              d={`M${x - out * 5} ${y} L${x + out * 12} ${y} L${x + out * 28} ${spots[i]!.labelY}`} />
          )
        })}
      </svg>
      <ul>
        {marks.map((m, i) => (
          <li key={m.name} className={`${s.mark} ${m.mine ? s.mine : ''}`} style={{ transform: `translateY(${spots[i]!.labelY}px)` }}>
            <span className={nameClass(m.name)} data-side={spots[i]!.side} data-testid="name">{m.name}</span>
            <span className="sr">at {m.value}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
