import { snapToLine, valueToY, yToValue, type Question } from '@putyouat/shared'
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { saveMark, savedMark } from './device.ts'
import { Line, Marks, nameClass, type Mark, type Size } from './Line.tsx'
import s from './ui.module.css'

type Props = {
  /** Names this mark on the phone, so a lock that fails is not lost. */
  id: string
  question: Question
  head: ReactNode
  /** Spoken label for the slider. */
  label: string
  name: string
  mine?: boolean
  marks?: Mark[]
  extra?: ReactNode
  busy?: boolean
  problem?: string
  onLock: (value: number) => void
}

const NUMBER_LIFT = 62
const THUMB_CLEARANCE = 44
const NUMBER_WIDTH = 92

/** One marker, moved by a thumb anywhere on the screen or by the keyboard. */
export function Placer({ id, question, head, label, name, mine, marks = [], extra, busy, problem, onLock }: Props) {
  const [saved] = useState(() => savedMark(id))
  const size = useRef<Size>({ w: 0, h: 0 })
  const value = useRef(saved ?? 50)
  const marker = useRef<HTMLDivElement>(null)
  const number = useRef<HTMLSpanElement>(null)
  const range = useRef<HTMLInputElement>(null)
  const track = useRef<DOMRect | null>(null)
  const pointer = useRef<{ id: number; x: number; y: number } | null>(null)
  const frame = useRef(0)
  const [moved, setMoved] = useState(saved !== null)
  const [dragging, setDragging] = useState(false)

  // Dragging writes to the page directly. React renders only at the start and end.
  const draw = (y: number, thumbX?: number) => {
    const { w } = size.current
    const middle = w / 2
    let x = middle + 28
    if (thumbX !== undefined) {
      const right = Math.max(x, thumbX + THUMB_CLEARANCE)
      x = right + NUMBER_WIDTH <= w + 12 ? right : thumbX - THUMB_CLEARANCE - NUMBER_WIDTH
    }
    if (marker.current) marker.current.style.transform = `translate3d(0,${y}px,0)`
    if (number.current) {
      number.current.style.transform = `translate3d(${x}px,${y - NUMBER_LIFT}px,0)`
      number.current.textContent = String(value.current)
    }
    if (range.current) {
      range.current.value = String(value.current)
      range.current.setAttribute('aria-valuetext', `${value.current} out of 100`)
    }
  }

  const setValue = (next: number) => {
    if (Math.floor(next / 10) !== Math.floor(value.current / 10)) navigator.vibrate?.(8)
    value.current = next
  }

  const follow = () => {
    frame.current = 0
    const p = pointer.current
    const box = track.current
    if (!p || !box) return
    setValue(yToValue(p.y - box.top, box.height))
    draw(snapToLine(p.y - box.top, box.height), p.x - box.left)
  }

  const lock = () => {
    if (!moved || busy) return
    saveMark(id, value.current)
    onLock(value.current)
  }

  const settle = () => draw(valueToY(value.current, size.current.h))

  const down = (e: PointerEvent<HTMLElement>) => {
    if (!e.isPrimary || e.button !== 0 || (e.target as Element).closest('button')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    track.current = range.current!.parentElement!.getBoundingClientRect()
    pointer.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
    setDragging(true)
    setMoved(true)
    follow()
  }
  const move = (e: PointerEvent) => {
    if (pointer.current?.id !== e.pointerId) return
    pointer.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
    frame.current ||= requestAnimationFrame(follow)
  }
  const up = (e: PointerEvent) => {
    if (pointer.current?.id !== e.pointerId) return
    cancelAnimationFrame(frame.current)
    if (e.type === 'pointerup') {
      pointer.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
      follow()
    }
    frame.current = 0
    pointer.current = null
    settle()
    setDragging(false)
  }

  // Between steps, so a keyboard player can carry on. Not on page load, where it would only draw a ring.
  const focusSlider = () => {
    if (navigator.userActivation?.hasBeenActive ?? true) range.current?.focus({ preventScroll: true })
  }

  const step = (next: number) => {
    setValue(Math.min(100, Math.max(0, next)))
    setMoved(true)
    settle()
  }

  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  return (
    <main className={`${s.screen} ${s.drag}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div className={s.head}>{head}</div>
      <Line low={question.lowLabel} high={question.highLabel}>
        {(measured) => (
          <>
            <Marks marks={marks} size={measured} sides="left" dimmed={dragging} />
            <div ref={marker} className={`${s.mark} ${s.active} ${mine ? s.mine : ''}`} data-testid="active">
              <span className={nameClass(name)} data-side="right">{name}</span>
            </div>
            <span ref={number} className={s.number} aria-hidden="true" data-testid="number" />
            <input ref={range} className={s.range} type="range" min="0" max="100" step="1" defaultValue={value.current} aria-label={label}
              onChange={(e) => step(Number(e.currentTarget.value))}
              onKeyDown={(e) => {
                const by = { PageUp: 10, PageDown: -10 }[e.key]
                if (by === undefined) return
                e.preventDefault()
                step(value.current + by)
              }} />
            {/* Last, so everything it draws already exists. */}
            <Ready size={measured} onSize={(next) => { size.current = next; settle() }} onReady={focusSlider} />
          </>
        )}
      </Line>
      <div className={s.foot}>
        <p className={s.hint} role="status">{problem ? problem : moved ? '' : 'Drag anywhere to move the mark.'}</p>
        <button className={s.main} aria-disabled={!moved || busy} onClick={lock}>Lock it in</button>
        {extra}
      </div>
    </main>
  )
}

function Ready({ size, onSize, onReady }: { size: Size; onSize: (size: Size) => void; onReady: () => void }) {
  useLayoutEffect(() => onSize(size), [size.w, size.h])
  useEffect(onReady, [])
  return null
}
