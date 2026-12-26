import type { TodayView } from '@putyouat/shared'
import { useCallback, useEffect, useState } from 'react'
import { api } from './api.ts'
import { loadDraft, saveDraft, type Draft } from './device.ts'
import { Friends, Who } from './Names.tsx'
import { go, Heading, Link, Notice, useCoat, useSend } from './parts.tsx'
import { Placer } from './Placer.tsx'
import s from './ui.module.css'

export function Home({ localDate, starting, announce }: { localDate: string; starting: boolean; announce: (text: string) => void }) {
  const [today, setToday] = useState<TodayView | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [locked, setLocked] = useState<number | null>(null)
  const [blocked, setBlocked] = useState(false)

  const load = useCallback(async () => {
    const next = await api.today()
    setToday(next)
    setDraft(loadDraft(next.date))
    setLocked(null)
  }, [])
  const { busy, problem, send, setProblem } = useSend((p) => {
    if (p.code === 'not_eligible') return setBlocked(true), true
    if (p.code !== 'round_closed') return
    void load().then(() => setProblem(p.message), () => {})
    return true
  })
  useEffect(() => { void send(load) }, [])
  useCoat(today?.date ?? localDate)

  if (blocked) return <Notice title="You can’t play this one." />
  if (!today) return problem ? <Notice title={problem}><button className={s.main} onClick={() => send(load)}>Try again</button></Notice> : null

  const { question, date, you } = today
  if (!you || you.answer === null) {
    if (locked !== null && !you)
      return <Who busy={busy} problem={problem} onDone={(newPlayer) => send(async () => { await api.answer({ date, value: locked, newPlayer }); await load() })} />
    return (
      <Placer id={`self-${date}`} question={question} name={you?.name ?? 'You'} mine label={`${question.text} Where are you?`}
        head={<Heading question={question}>Where are <strong>you</strong>?</Heading>} busy={busy} problem={problem}
        onLock={(value) => {
          announce(`Locked. You are at ${value}.`)
          if (!you) return setLocked(value)
          void send(async () => { await api.answer({ date, value }); await load() })
        }} />
    )
  }

  const change = (next: Draft | null) => { setDraft(next); saveDraft(next) }
  if (!draft && you.crews.length && !starting)
    return (
      <main className={`${s.screen} ${s.scrolls}`}>
        <div className={s.body}>
          <Heading question={question}>You’re at <strong>{you.answer}</strong> today.</Heading>
          <ul className={s.names}>
            {you.crews.map((c) => (
              <li key={c.code}><Link to={`/c/${c.code}`} className={s.row}><span>{c.names.join(', ') || 'Just you'}</span><span>Open</span></Link></li>
            ))}
          </ul>
        </div>
        <div className={s.foot}>
          <button className={s.main} onClick={() => go('/?start')}>Start one with another chat</button>
          <Link to="/me" className={s.quiet}>Your data</Link>
        </div>
      </main>
    )
  if (!draft) return <Friends me={you.name} onDone={(names) => change({ date, friends: names.map((name) => ({ name, value: null })) })} />

  const placed = draft.friends.flatMap((f) => (f.value === null ? [] : [{ name: f.name, value: f.value }]))
  const create = (friends: typeof placed) => send(async () => {
    const crew = await api.start(date, friends)
    saveDraft(null)
    go(`/c/${crew.code}`)
  })
  const i = draft.friends.findIndex((f) => f.value === null)
  // Everyone is placed but the crew was not saved, which means the connection dropped.
  if (i < 0) return <Notice title={problem || 'One moment.'}>{!busy && <button className={s.main} onClick={() => create(placed)}>Try again</button>}</Notice>
  const { name } = draft.friends[i]!
  return (
    <Placer key={i} id={`draft-${date}-${i}`} question={question} name={name} marks={placed} label={`Where would you put ${name}?`}
      head={<Heading question={question}>Where would you put <strong>{name}</strong>?</Heading>} busy={busy} problem={problem}
      onLock={(value) => {
        announce(`Locked. ${name} is at ${value}.`)
        const friends = draft.friends.map((f, k) => (k === i ? { ...f, value } : f))
        change({ date, friends })
        if (friends.every((f) => f.value !== null)) void create(friends.map((f) => ({ name: f.name, value: f.value! })))
      }} />
  )
}
