import { gameDate } from '@putyouat/shared'
import { useEffect, useState } from 'react'
import { Crew } from './Crew.tsx'
import { Home } from './Home.tsx'
import { Me } from './Me.tsx'
import { Link, Notice } from './parts.tsx'
import s from './ui.module.css'

const here = () => location.pathname + location.search

export function App() {
  const [path, setPath] = useState(here)
  const [said, announce] = useState('')
  const [localDate] = useState(() => gameDate(new Date()))
  useEffect(() => {
    const moved = () => { setPath(here()); scrollTo(0, 0) }
    addEventListener('popstate', moved)
    return () => removeEventListener('popstate', moved)
  }, [])

  // Screens without a field or slider take focus on their heading, so screen readers start there.
  useEffect(() => {
    const watch = new MutationObserver(() => {
      if (document.activeElement === document.body && navigator.userActivation?.hasBeenActive) document.querySelector('h1')?.focus({ preventScroll: true })
    })
    watch.observe(document.getElementById('root')!, { childList: true, subtree: true })
    return () => watch.disconnect()
  }, [])

  return (
    <>
      <p className="sr" aria-live="polite" data-testid="live">{said}</p>
      {page()}
    </>
  )

  function page() {
    const { pathname, searchParams } = new URL(path, location.origin)
    const code = /^\/c\/([^/]+)\/?$/.exec(pathname)?.[1]
    if (code) return <Crew key={code} code={code.toUpperCase()} {...{ localDate, announce }} />
    if (pathname === '/me') return <Me localDate={localDate} />
    if (pathname === '/') return <Home key={path} starting={searchParams.has('start')} {...{ localDate, announce }} />
    return <Notice title="Nothing here."><Link to="/" className={s.main}>Play today</Link></Notice>
  }
}
