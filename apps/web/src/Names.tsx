import { checkName, MAX_FRIENDS } from '@putyouat/shared'
import { useState, type FormEvent } from 'react'
import s from './ui.module.css'

export function MyName({ onDone }: { onDone: (name: string) => void }) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const check = checkName(text, [])
    if (check.ok) onDone(check.name)
    else setError(check.reason)
  }
  return (
    <main className={`${s.screen} ${s.scrolls}`}>
      <form className={s.body} onSubmit={submit} noValidate>
        <h1 className={s.question}><label htmlFor="me">Locked. Who are you?</label></h1>
        <input id="me" className={s.input} value={text} onChange={(e) => { setText(e.target.value); setError('') }}
          placeholder="First name" autoComplete="given-name" autoCapitalize="words" enterKeyHint="next" autoFocus aria-describedby="me-error" />
        <p id="me-error" role="alert" className={s.error}>{error}</p>
        <button className={s.main}>That’s me</button>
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
