import type { TodayView } from '@putyouat/shared'
import { useEffect, useState } from 'react'
import { api } from './api.ts'
import { forgetDevice } from './device.ts'
import { Link, Notice, Sure, useCoat, useSend } from './parts.tsx'
import s from './ui.module.css'

export function Me({ localDate }: { localDate: string }) {
  const [today, setToday] = useState<TodayView | null>(null)
  const [deleted, setDeleted] = useState(false)
  const { problem, send } = useSend()
  const load = async () => setToday(await api.today())
  useEffect(() => { void send(load) }, [])
  useCoat(today?.date ?? localDate)

  const play = <Link to="/" className={s.main}>Play today</Link>
  if (deleted) return <Notice title="It’s all gone.">{play}</Notice>
  if (!today) return problem ? <Notice title={problem}><button className={s.main} onClick={() => send(load)}>Try again</button></Notice> : null
  if (!today.you) return <Notice title="We have nothing about you on this phone.">{play}</Notice>
  const { name, crews } = today.you
  return (
    <main className={`${s.screen} ${s.scrolls}`}>
      <div className={s.body}>
        <h1 className={s.question} tabIndex={-1}>{name}</h1>
        <p>We keep your name, your answers and where you put people.</p>
        {crews.length > 0 && (
          <ul className={s.names}>
            {crews.map((c) => (
              <li key={c.code}><Link to={`/c/${c.code}`} className={s.row}><span>{c.names.join(', ') || 'Just you'}</span><span>Open</span></Link></li>
            ))}
          </ul>
        )}
        <p role="alert" className={s.error}>{problem}</p>
      </div>
      <div className={s.foot}>
        {play}
        <Sure className={s.quiet} ask="Delete everything about you, right now?"
          onYes={() => send(async () => { await api.deleteMe(); forgetDevice(); setDeleted(true) })}>Delete my data</Sure>
      </div>
    </main>
  )
}
