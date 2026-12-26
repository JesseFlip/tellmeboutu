import { buildInvite, buildNudge, buildResult, checkName, coatFor, gap, gapsIn, rating, verdict, verdictOnGuess, type CrewView } from '@putyouat/shared'
import { useCallback, useEffect, useState } from 'react'
import { api } from './api.ts'
import { markSeen, seenIn } from './device.ts'
import { Line, Marks } from './Line.tsx'
import { Who } from './Names.tsx'
import { go, Heading, Link, linkTo, Notice, Sure, useCoat, useSend, useShare } from './parts.tsx'
import { Placer } from './Placer.tsx'
import { Reveal } from './Reveal.tsx'
import { sharePicture } from './share.ts'
import { drawStory, type Story } from './story.ts'
import s from './ui.module.css'

type Props = { code: string; localDate: string; announce: (text: string) => void }
type Joined = Extract<CrewView, { you: object }>
type Send = ReturnType<typeof useSend>

export function Crew({ code, localDate, announce }: Props) {
  const [view, setView] = useState<CrewView | null>(null)
  const [missing, setMissing] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const load = useCallback(async () => setView(await api.crew(code)), [code])
  const sending = useSend((p) => {
    if (p.code === 'no_crew') return setMissing(true), true
    if (p.code === 'not_eligible') return setBlocked(true), true
    // Something changed under us: show the crew as it is now, with the reason.
    if (!['round_closed', 'seat_taken', 'no_seat', 'locked', 'not_in_crew', 'already_in'].includes(p.code)) return
    void load().then(() => sending.setProblem(p.message), () => {})
    return true
  })
  useEffect(() => {
    void sending.send(load)
    const back = () => { if (document.visibilityState === 'visible') void load().catch(() => {}) }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [load])
  useCoat(view?.date ?? localDate)

  const startOwn = <button className={s.main} onClick={() => go('/?start')}>Start your own</button>
  if (blocked) return <Notice title="You can’t play this one." />
  if (missing) return <Notice title="There’s no crew at that link.">{startOwn}</Notice>
  if (!view)
    return sending.problem ? <Notice title={sending.problem}><button className={s.main} onClick={() => sending.send(load)}>Try again</button></Notice> : null
  const shared = { announce, setView, sending }
  return view.you ? <Member key={view.date} view={view} {...shared} /> : <Join key={view.date} view={view} {...shared} />
}

type Shared = { announce: (text: string) => void; setView: (v: CrewView) => void; sending: Send }

function Join({ view, announce, setView, sending: { busy, problem, send, setProblem } }: Shared & { view: CrewView }) {
  const [seatId, setSeatId] = useState<string | null>(null)
  const [locked, setLocked] = useState<number | null>(null)
  const [removing, setRemoving] = useState(false)
  const { code, date, question, player } = view
  const from = view.startedBy ?? 'Your friend'
  const seat = view.others.find((o) => o.seatId === seatId && !o.claimed)
  const answered = player?.answer != null

  const claim = async (id: string) => setView(await api.claim(code, id))
  const answer = (value: number, birthYear?: number) => send(async () => {
    await api.answer({ date, value, crew: code, newPlayer: birthYear && seat ? { name: seat.name, birthYear } : undefined })
    await claim(seat!.seatId)
  })

  if (seat && locked !== null && !player)
    return <Who name={seat.name} busy={busy} problem={problem} onDone={({ birthYear }) => answer(locked, birthYear)} />
  if (seat && !answered)
    return (
      <Placer id={`self-${date}`} question={question} name={seat.name} mine label={`${question.text} Where are you, ${seat.name}?`}
        head={<Heading question={question}>{from}’s guess is locked until you answer.</Heading>} busy={busy} problem={problem}
        extra={<button className={s.quiet} onClick={() => setSeatId(null)}>I’m not {seat.name}</button>}
        onLock={(value) => {
          announce(`Locked. You are at ${value}.`)
          if (player) void answer(value)
          else setLocked(value)
        }} />
    )

  const open = view.others.filter((o) => !o.claimed)
  const full = !open.length && view.others.length >= 8
  const pick = (id: string) => { setProblem(''); setSeatId(id); if (answered) void send(() => claim(id)) }
  return (
    <main className={`${s.screen} ${s.scrolls}`}>
      <div className={s.body}>
        <h1 className={s.question} tabIndex={-1}>
          {removing ? 'Which name should go?' : open.length ? `${from} put you on the line. Which one are you?`
            : full ? 'This crew has all 8 seats taken. Start your own.' : 'Every name here is taken.'}
        </h1>
        {removing && <p>It comes off for everyone, with every guess about it.</p>}
        <ul className={s.names}>
          {(removing ? open : view.others).map((o) => (
            <li key={o.seatId}>
              {removing
                ? <Sure className={s.row} ask={`Take ${o.name} off for good?`} onYes={() => send(async () => { setView(await api.removeSeat(code, o.seatId)); setRemoving(false) })}>
                    <span>{o.name}</span><span>Take off</span>
                  </Sure>
                : <button className={s.row} onClick={() => (o.claimed ? setProblem(`That’s taken. Is it you? Ask ${from} to reopen it.`) : pick(o.seatId))}>
                    <span>{o.name}</span><span>{o.claimed ? 'Taken' : 'That’s me'}</span>
                  </button>}
            </li>
          ))}
        </ul>
        <p role="alert" className={s.error}>{problem}</p>
      </div>
      <div className={s.foot}>
        {!open.length && <button className={s.main} onClick={() => go('/?start')}>Start your own</button>}
        {open.length > 0 && <button className={s.quiet} onClick={() => setRemoving(!removing)}>{removing ? 'Never mind' : 'Take my name off this'}</button>}
      </div>
    </main>
  )
}

function Member({ view, announce, setView, sending: { busy, problem, send } }: Shared & { view: Joined }) {
  const { code, date, question, you, others } = view
  const round = `${code}-${date}`
  const [seen, setSeen] = useState(() => seenIn(round))
  const [editing, setEditing] = useState(false)
  const saw = (id: string) => { markSeen(round, id); setSeen([...seen, id]) }
  const ends = { low: question.lowLabel, high: question.highLabel }

  if (you.answer === null)
    return (
      <Placer id={`self-${date}`} question={question} name={you.name} mine label={`${question.text} Where are you?`}
        head={<Heading question={question}>Where are <strong>you</strong>?</Heading>} busy={busy} problem={problem}
        onLock={(value) => {
          announce(`Locked. You are at ${value}.`)
          void send(async () => { await api.answer({ date, value, crew: code }); setView(await api.crew(code)) })
        }} />
    )
  const mine = you.answer

  for (const o of others) {
    if (o.aboutYou && !o.aboutYou.locked && !seen.includes(`you-${o.seatId}`)) {
      const off = gap(o.aboutYou.value, mine)
      const words = verdict(off, o.name)
      const yours = { name: you.name, value: mine }
      const theirs = { name: o.name, value: o.aboutYou.value }
      return (
        <Reveal key={`you-${o.seatId}`} {...ends} head={<Heading question={question}><strong>{o.name}</strong> put you at…</Heading>}
          yours={yours} theirs={theirs} gap={off} emoji={rating(off).emoji} verdict={words}
          say={`You said ${mine}. ${o.name} put you at ${theirs.value}. ${words}`} announce={announce}
          extra={<Picture story={{ coat: coatFor(date).hex, question: question.text, ...ends, yours, theirs, gap: off, verdict: words }} />}
          onDone={() => saw(`you-${o.seatId}`)} />
      )
    }
    if (!o.answer.locked && o.yourPlacement !== null && !seen.includes(`them-${o.seatId}`)) {
      const off = gap(o.yourPlacement, o.answer.value)
      const words = verdictOnGuess(off, o.name)
      return (
        <Reveal key={`them-${o.seatId}`} {...ends} head={<Heading question={question}>You guessed. <strong>{o.name}</strong> says…</Heading>}
          yours={{ name: 'Your guess', value: o.yourPlacement }} theirs={{ name: o.name, value: o.answer.value }}
          gap={off} emoji={rating(off).emoji} verdict={words}
          say={`You put ${o.name} at ${o.yourPlacement}. ${o.name} said ${o.answer.value}. ${words}`} announce={announce}
          onDone={() => saw(`them-${o.seatId}`)} />
      )
    }
  }

  if (editing) return <Edit view={view} setView={setView} send={send} problem={problem} onBack={() => setEditing(false)} />

  const placed = others.flatMap((o) => (o.yourPlacement === null ? [] : [{ name: o.name, value: o.yourPlacement }]))
  const next = others.find((o) => o.yourPlacement === null)
  if (next)
    return (
      <Placer key={next.seatId} id={`place-${round}-${next.seatId}`} question={question} name={next.name} marks={placed}
        label={`Where would you put ${next.name}?`} busy={busy} problem={problem}
        head={<Heading question={question}>Where would you put <strong>{next.name}</strong>?</Heading>}
        onLock={(value) => {
          announce(`Locked. ${next.name} is at ${value}.`)
          void send(async () => setView(await api.place(code, date, next.seatId, value)))
        }} />
    )
  return <Board view={view} marks={[...placed, { name: you.name, value: mine, mine: true }]} problem={problem} onEdit={() => setEditing(true)} />
}

function Picture({ story }: { story: Story }) {
  const [saved, setSaved] = useState(false)
  return (
    <button className={s.quiet} onClick={async () => setSaved((await sharePicture(await drawStory(story))) === 'saved')}>
      {saved ? 'Picture saved' : 'Share as a picture'}
    </button>
  )
}

function Board({ view, marks, problem, onEdit }: { view: Joined; marks: { name: string; value: number; mine?: boolean }[]; problem: string; onEdit: () => void }) {
  const { question, others, code } = view
  const { share, copy, status } = useShare()
  const link = linkTo(code)
  const topic = question.shortLabel
  const gaps = new Map(gapsIn(view).map((g) => [g.name, g.gap]))
  const waiting = others.filter((o) => !o.answered)
  const text = gaps.size ? buildResult(view, link) : buildInvite({ topic, link })
  return (
    <main className={`${s.screen} ${s.scrolls} ${s.board}`}>
      <div className={s.head}>
        <Heading question={question}>
          {waiting.length === 0 ? (others.length ? 'Everyone’s in.' : 'Nobody else is here yet.')
            : waiting.length === 1 ? `${waiting[0]!.name} hasn’t answered yet. Classic ${waiting[0]!.name}?` : `${waiting.length} still to answer.`}
        </Heading>
      </div>
      <Line low={question.lowLabel} high={question.highLabel}>{(size) => <Marks size={size} sides="both" marks={marks} />}</Line>
      <ul className={s.names}>
        {others.map((o) => {
          const off = gaps.get(o.name)
          return (
            <li key={o.seatId} className={s.row}>
              <span>{o.name}</span>
              {off !== undefined ? <span>{rating(off).emoji} {rating(off).label}</span>
                : <button className={s.add} aria-label={`Nudge ${o.name}`} onClick={() => share(buildNudge({ to: o.name, topic, link }))}>Nudge</button>}
            </li>
          )
        })}
      </ul>
      {status}
      <p role="alert" className={s.hint}>{problem}</p>
      <div className={s.pinned}><button className={s.main} onClick={() => share(text)}>{gaps.size ? 'Send your result' : 'Send it to them'}</button></div>
      <div className={s.foot}>
        <button className={s.second} onClick={() => go('/?start')}>Start one with another chat</button>
        <div className={s.pair}>
          <button className={s.quiet} onClick={() => copy(link)}>Copy link</button>
          <button className={s.quiet} onClick={onEdit}>Edit crew</button>
          <Link to="/me" className={s.quiet}>Your data</Link>
        </div>
      </div>
    </main>
  )
}

function Edit({ view, setView, send, problem, onBack }: { view: Joined; setView: (v: CrewView) => void; send: Send['send']; problem: string; onBack: () => void }) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const { code, others, you, isCreator } = view
  const add = () => {
    const check = checkName(text, [you.name, ...others.map((o) => o.name)])
    if (!check.ok) return setError(check.reason)
    void send(async () => { setView(await api.addSeat(code, check.name)); setText('') })
  }
  return (
    <main className={`${s.screen} ${s.scrolls}`}>
      <div className={s.body}>
        <h1 className={s.question} tabIndex={-1}>Who’s on this line?</h1>
        {others.length < 7 && (
          <form className={s.field} noValidate onSubmit={(e) => { e.preventDefault(); add() }}>
            <input className={s.input} aria-label="Add a friend" placeholder="Another friend" value={text} autoComplete="off" autoCapitalize="words"
              onChange={(e) => { setText(e.target.value); setError('') }} />
            <button className={s.add}>Add</button>
          </form>
        )}
        <p role="alert" className={s.error}>{error || problem}</p>
        <ul className={s.names}>
          {others.map((o) => (
            <li key={o.seatId} className={s.row}>
              <span>{o.name}</span>
              <span>
                {isCreator && o.claimed && (
                  <Sure className={s.remove} label={`Reopen ${o.name}`} ask="Let someone claim it again?" onYes={() => send(async () => setView(await api.reopen(code, o.seatId)))}>Reopen</Sure>
                )}
                {(isCreator || !o.claimed) && (
                  <Sure className={s.remove} label={`Remove ${o.name}`} ask="Remove for good?" onYes={() => send(async () => setView(await api.removeSeat(code, o.seatId)))}>Remove</Sure>
                )}
              </span>
            </li>
          ))}
        </ul>
        {isCreator && others.some((o) => o.claimed) && <p>Reopen a name if a friend lost their place on it.</p>}
      </div>
      <div className={s.foot}>
        <button className={s.main} onClick={onBack}>Done</button>
        <Sure className={s.quiet} ask="Take your name and guesses off this crew?" onYes={() => send(async () => setView(await api.removeSeat(code, you.seatId)))}>Take me off this crew</Sure>
      </div>
    </main>
  )
}
