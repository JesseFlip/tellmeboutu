import { coatFor, type Question } from '@putyouat/shared'
import { useEffect, useState, type MouseEvent, type ReactNode } from 'react'
import { Problem } from './api.ts'
import { copy, share, type Shared } from './share.ts'
import s from './ui.module.css'

export const go = (path: string) => {
  history.pushState(null, '', path)
  dispatchEvent(new PopStateEvent('popstate'))
}

export function Link({ to, className, children }: { to: string; className?: string; children: ReactNode }) {
  const follow = (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return
    e.preventDefault()
    go(to)
  }
  return <a href={to} className={className} onClick={follow}>{children}</a>
}

export const linkTo = (code: string) => `${location.origin}/c/${code}`

export function useCoat(date: string) {
  const coat = coatFor(date).hex
  useEffect(() => {
    document.documentElement.style.setProperty('--coat', coat)
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', coat)
  }, [coat])
}

/** Runs one request at a time and keeps the message if it fails. */
export function useSend(onProblem?: (p: Problem) => boolean | void) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const send = async (work: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    setProblem('')
    try {
      await work()
    } catch (e) {
      const p = e instanceof Problem ? e : new Problem('server', 'Something broke. Try again.')
      if (!(e instanceof Problem)) console.error(e)
      if (!onProblem?.(p)) setProblem(p.message)
    } finally {
      setBusy(false)
    }
  }
  return { busy, problem, setProblem, send }
}

export const Heading = ({ question, children }: { question: Question; children?: ReactNode }) => (
  <>
    <h1 className={s.question} tabIndex={-1}>{question.text}</h1>
    {children && <p className={s.prompt}>{children}</p>}
  </>
)

/** A page with a message and somewhere to go. */
export const Notice = ({ title, children }: { title: string; children?: ReactNode }) => (
  <main className={`${s.screen} ${s.scrolls}`}>
    <div className={s.body}><h1 className={s.question} tabIndex={-1}>{title}</h1>{children}</div>
  </main>
)

/** Asks once more before doing something that cannot be undone. */
export function Sure({ ask, className, children, label, onYes }: { ask: string; className?: string; children: ReactNode; label?: string; onYes: () => void }) {
  const [asking, setAsking] = useState(false)
  return (
    <button className={className} aria-label={asking ? undefined : label} onBlur={() => setAsking(false)}
      onClick={() => { if (asking) onYes(); setAsking(!asking) }}>
      {asking ? ask : children}
    </button>
  )
}

/** Remembers what was sent last, and shows the text if it could not even be copied. */
export function useShare() {
  const [last, setLast] = useState<{ text: string; result: Shared } | null>(null)
  const how = (send: (text: string) => Promise<Shared>) => async (text: string) => setLast({ text, result: await send(text) })
  const status = (
    <div role="status">
      {last?.result === 'copied' && <p className={s.hint}>Copied. Paste it in the chat.</p>}
      {last?.result === 'failed' && <><p className={s.hint}>Couldn’t copy. Here it is:</p><p className={s.message}>{last.text}</p></>}
    </div>
  )
  return { share: how(share), copy: how(copy), status }
}
