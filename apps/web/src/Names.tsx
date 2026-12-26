import { checkName, MAX_FRIENDS } from '@putyouat/shared'
import { useState, type FormEvent } from 'react'
import s from './ui.module.css'

type WhoProps = {
  /** Already known when the player tapped their name on a friend's line. */
  name?: string
  busy: boolean
  problem: string
  onDone: (who: { name: string; birthYear: number }) => void
}

/** Asked once, after the first lock. */
export function Who({ name: known, busy, problem, onDone }: WhoProps) {
  const [name, setName] = useState(known ?? '')
  const [year, setYear] = useState('')
  const [error, setError] = useState('')
  const thisYear = new Date().getFullYear()
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const check = checkName(name, [])
    if (!check.ok) return setError(check.reason)
    if (!year) return setError('Pick the year you were born.')
    onDone({ name: check.name, birthYear: Number(year) })
  }
  return (
    <main className={`${s.screen} ${s.scrolls}`}>
      <form className={s.body} onSubmit={submit} noValidate>
        <h1 className={s.question} tabIndex={-1}>{known ? `Locked. One thing, ${known}.` : 'Locked. Who are you?'}</h1>
        {!known && (
          <input className={s.input} value={name} onChange={(e) => { setName(e.target.value); setError('') }} aria-label="First name"
            placeholder="First name" autoComplete="given-name" autoCapitalize="words" enterKeyHint="next" autoFocus aria-describedby="who-error" />
        )}
        <label className={s.label}>
          What year were you born?
          <select className={s.input} value={year} onChange={(e) => { setYear(e.target.value); setError('') }} aria-describedby="who-error">
            <option value="" disabled>Year</option>
            {Array.from({ length: 107 }, (_, i) => <option key={i}>{thisYear - i}</option>)}
          </select>
        </label>
        <p>We don’t keep the year.</p>
        <p id="who-error" role="alert" className={s.error}>{error || problem}</p>
        <button className={s.main} aria-disabled={busy}>That’s me</button>
      </form>
    </main>
  )
}

export function Friends({ me, onDone }: { me: string; onDone: (names: string[]) => void }) {
  const [names, setNames] = useState<string[]>([])
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const full = names.length >= MAX_FRIENDS

  /** Returns the list with the typed name added, or null if the name was refused. */
  const add = () => {
    const check = checkName(text, [me, ...names])
    if (!check.ok) {
      setError(check.reason)
      return null
    }
    const next = [...names, check.name]
    setNames(next)
    setText('')
    setError('')
    return next
  }
  const finish = () => {
    const list = text.trim() || !names.length ? add() : names
    if (list) onDone(list)
  }
  return (
    <main className={`${s.screen} ${s.scrolls}`}>
      <div className={s.body}>
        <h1 className={s.question}><label htmlFor="friend">Who are you putting on the line?</label></h1>
        {!full && (
          <form className={s.field} onSubmit={(e) => { e.preventDefault(); add() }} noValidate>
            <input id="friend" className={s.input} value={text} onChange={(e) => { setText(e.target.value); setError('') }}
              placeholder={names.length ? 'Another friend' : 'A friend’s name'} autoComplete="off" autoCapitalize="words" enterKeyHint="done" autoFocus aria-describedby="friend-error" />
            <button className={s.add}>Add</button>
          </form>
        )}
        <p id="friend-error" role="alert" className={s.error}>{error || (full ? 'That’s all 7.' : '')}</p>
        {names.length > 0 && (
          <ul className={s.names}>
            {names.map((name) => (
              <li key={name} className={s.row}>
                <span>{name}</span>
                <button className={s.remove} aria-label={`Remove ${name}`} onClick={() => setNames(names.filter((n) => n !== name))}>Remove</button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <button className={s.main} style={{ flex: 'none' }} onClick={finish}>Put them on the line</button>
    </main>
  )
}
