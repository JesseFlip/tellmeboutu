import { buildNudge, coatFor, dateOf, dayNumber, gameDate, questionFor } from '@putyouat/shared'
import { useEffect, useReducer, useRef, useState } from 'react'
import { claimable, load, nextToPlace, reduce, revealFor, save } from './game.ts'
import { Line, Marks } from './Line.tsx'
import { Friends, MyName } from './Names.tsx'
import { Placer } from './Placer.tsx'
import { Reveal } from './Reveal.tsx'
import { copy, share, type Shared } from './share.ts'
import s from './ui.module.css'

const TEST_BUILD = import.meta.env.VITE_TEST_BUILD === '1'

export function App() {
  const [today] = useState(() => dayNumber(gameDate(new Date())))
  const [game, act] = useReducer(reduce, today, load)
  const [said, announce] = useState('')
  const [askedForMore, setAskedForMore] = useState(false)
  const question = questionFor(game.day)
  const coat = coatFor(dateOf(game.day)).hex

  useEffect(() => save(today, game), [today, game])
  useEffect(() => {
    document.documentElement.style.setProperty('--coat', coat)
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', coat)
  }, [coat])

  // Screens without a field or slider take focus on their heading, so screen readers start there.
  useEffect(() => {
    if (['placed', 'claim', 'nudge'].includes(game.step)) document.querySelector('h1')?.focus()
  }, [game.step])

  const showNext = () => setAskedForMore(true)
  const heading = <h1 className={s.question} tabIndex={-1}>{question.text}</h1>

  return (
    <>
      <p className="sr" aria-live="polite" data-testid="live">{said}</p>
      {screen()}
    </>
  )

  function screen() {
    const { step, friends, me } = game
    if (step === 'self')
      return (
        <Placer key={`self-${game.day}`} question={question} name={me || 'You'} mine label={`${question.text} Where are you?`}
          head={<>{heading}<p className={s.prompt}>Where are <strong>you</strong>?</p></>}
          onLock={(value) => { announce(`Locked. You are at ${value}.`); act({ type: 'lockSelf', value }) }} />
      )
    if (step === 'name') return <MyName onDone={(name) => act({ type: 'setName', name })} />
    if (step === 'friends') return <Friends me={me} onDone={(names) => act({ type: 'setFriends', names })} />

    const placements = friends.flatMap((f) => (f.placement === null ? [] : [{ name: f.name, value: f.placement }]))
    if (step === 'place') {
      const i = nextToPlace(game)
      const { name } = friends[i]!
      return (
        <Placer key={`place-${game.day}-${i}`} question={question} name={name} marks={placements} label={`Where would you put ${name}?`}
          head={<>{heading}<p className={s.prompt}>Where would you put <strong>{name}</strong>?</p></>}
          onLock={(value) => { announce(`Locked. ${name} is at ${value}.`); act({ type: 'lockPlacement', value }) }} />
      )
    }
    if (step === 'placed')
      return (
        <main className={s.screen}>
          <div className={s.head}>{heading}<p className={s.prompt}>Everyone’s up. Now see if you’re right.</p></div>
          <Line low={question.low_label} high={question.high_label}>
            {(size) => <Marks size={size} sides="both" marks={[...placements, { name: me, value: game.mine!, mine: true }]} />}
          </Line>
          <div className={s.foot}>
            <button className={s.main} onClick={() => act({ type: 'pass' })}>Pass the phone</button>
            <button className={s.quiet} onClick={() => act({ type: 'openNudge' })}>Nudge someone who isn’t here</button>
          </div>
        </main>
      )

    const list = claimable(game)
    const waiting = list.filter((f) => !f.rating)
    if (step === 'claim')
      return (
        <main className={`${s.screen} ${s.scrolls}`}>
          <div className={s.body}>
            <h1 className={s.question} tabIndex={-1}>
              {waiting.length ? `${me} put you on the line. Which one are you?` : 'That’s everyone.'}
            </h1>
            <Question text={question.text} onTripleTap={TEST_BUILD ? showNext : undefined} />
            <ul className={s.names}>
              {list.map((f) => (
                <li key={f.name}>
                  {f.rating
                    ? <div className={s.row}><span>{f.name}</span><span>{f.rating.emoji} {f.rating.label}</span></div>
                    : <button className={s.row} onClick={() => act({ type: 'claim', index: f.index })}><span>{f.name}</span><span>That’s me</span></button>}
                </li>
              ))}
            </ul>
          </div>
          <div className={s.foot}>
            {TEST_BUILD && askedForMore && <button className={s.main} onClick={() => { setAskedForMore(false); act({ type: 'nextDay' }) }}>Next question</button>}
            {waiting.length > 0 && <button className={s.quiet} onClick={() => act({ type: 'openNudge' })}>Nudge someone who isn’t here</button>}
            <StartOver onConfirm={() => { setAskedForMore(false); act({ type: 'startOver' }) }} />
          </div>
        </main>
      )
    if (step === 'nudge')
      return <Nudge names={waiting.map((f) => f.name)} topic={question.short_label} onBack={() => act({ type: 'closeNudge' })} />

    const friend = friends[game.current!]!
    if (step === 'answer')
      return (
        <Placer key={`answer-${game.day}-${game.current}`} question={question} name={friend.name} mine label={`${question.text} Where are you, ${friend.name}?`}
          head={<>{heading}<p className={s.prompt}>{me}’s guess is locked until you answer.</p></>}
          extra={<button className={s.quiet} onClick={() => act({ type: 'unclaim' })}>I’m not {friend.name}</button>}
          onLock={(value) => { announce(`Locked. You are at ${value}.`); act({ type: 'lockAnswer', value }) }} />
      )
    const reveal = revealFor(game, game.current!)
    if (reveal.locked) return null
    return (
      <Reveal key={`${game.day}-${game.current}`} head={heading} low={question.low_label} high={question.high_label} me={friend.name} guesser={me}
        answer={reveal.answer} placement={reveal.placement} gap={reveal.gap} announce={announce} onDone={() => act({ type: 'pass' })} />
    )
  }
}

/** In test builds only, three quick taps bring out the Next question button. */
function Question({ text, onTripleTap }: { text: string; onTripleTap?: () => void }) {
  const taps = useRef<number[]>([])
  const tap = () => {
    const now = Date.now()
    taps.current = [...taps.current.filter((t) => now - t < 1000), now]
    if (taps.current.length >= 3) onTripleTap?.()
  }
  return <p onClick={onTripleTap && tap}>{text}</p>
}

function StartOver({ onConfirm }: { onConfirm: () => void }) {
  const [asking, setAsking] = useState(false)
  return (
    <button className={s.quiet} onClick={() => (asking ? onConfirm() : setAsking(true))} onBlur={() => setAsking(false)}>
      {asking ? 'Clear every name and start over?' : 'Start over'}
    </button>
  )
}

function Nudge({ names, topic, onBack }: { names: string[]; topic: string; onBack: () => void }) {
  const [sent, setSent] = useState<{ name: string; result: Shared } | null>(null)
  const send = async (name: string, how: (text: string) => Promise<Shared>) =>
    setSent({ name, result: await how(buildNudge({ to: name, topic })) })
  const status = sent && {
    shared: '',
    cancelled: '',
    copied: `Copied. Paste it to ${sent.name}.`,
    failed: `Couldn’t copy. Here it is for ${sent.name}:`,
  }[sent.result]
  return (
    <main className={`${s.screen} ${s.scrolls}`}>
      <div className={s.body}>
        <h1 className={s.question} tabIndex={-1}>Who needs a nudge?</h1>
        <p>You choose where it goes. It won’t say where you put them.</p>
        <ul className={s.names}>
          {names.map((name) => (
            <li key={name} className={s.row}>
              <span>{name}</span>
              <span>
                <button className={s.remove} aria-label={`Copy a nudge for ${name}`} onClick={() => send(name, copy)}>Copy</button>
                {' '}
                <button className={s.add} aria-label={`Nudge ${name}`} onClick={() => send(name, share)}>Nudge</button>
              </span>
            </li>
          ))}
        </ul>
        <p role="status">{status}</p>
        {sent?.result === 'failed' && <p className={s.message}>{buildNudge({ to: sent.name, topic })}</p>}
      </div>
      <button className={s.quiet} style={{ flex: 'none' }} onClick={onBack}>Back</button>
    </main>
  )
}
