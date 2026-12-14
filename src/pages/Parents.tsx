import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Logomark } from '../components/brand'
import { AnswerButtons, type Answer } from '../components/game'
import { PlayIcon } from '../components/icons'
import { Screen, Toast, useToast } from '../components/layout'
import { api, ApiError, type Reveal, type Round } from '../lib/api'
import { shareOut } from '../lib/share'

// Parents mode: calmer and larger. No swipe, no confidence, no timer, no streak, no rank.
export default function Parents() {
  const [round, setRound] = useState<Round | null>(null)
  const [index, setIndex] = useState(0)
  const [reveal, setReveal] = useState<Reveal | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<{ score: number; total: number } | null>(null)
  const [error, setError] = useState('')
  const [toast, setToast] = useToast()
  const audio = useRef<HTMLAudioElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    api.getRound('parents').then(setRound).catch((e) => setError(e instanceof ApiError ? e.code : 'network_error'))
  }, [])
  useEffect(() => { heading.current?.focus() }, [reveal, index, done])

  const item = round?.items[index]

  const answer = async (a: Answer) => {
    if (!round || !item) return
    setBusy(true)
    try {
      setReveal(await api.submitSwipe({ session_id: round.session_id, item_id: item.id, answer: a, confidence: 60, latency_ms: 0 }))
    } catch {
      setToast('That did not go through. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const next = async () => {
    if (!round) return
    if (index < round.items.length - 1) {
      setReveal(null)
      setIndex(index + 1)
      return
    }
    setBusy(true)
    try {
      const r = await api.finishSession(round.session_id)
      setDone({ score: r.score, total: r.total })
    } finally {
      setBusy(false)
    }
  }

  const header = (
    <header className="flex items-center justify-between">
      <span className="flex items-center gap-2.5 font-display text-[1.375rem] font-extrabold">
        <span className="text-[#1B1B1F]"><Logomark size={32} mono /></span> Scam check
      </span>
      <Link to="/home" className="flex h-11 items-center rounded-full border-2 border-text px-4 text-base font-bold">Back</Link>
    </header>
  )

  if (error) {
    return (
      <Screen theme="paper" className="gap-5">
        {header}
        <h1 className="font-display text-[2.125rem] leading-tight font-extrabold">Nothing to check right now.</h1>
        <p className="text-xl text-muted">Please try again in a little while.</p>
      </Screen>
    )
  }

  if (done) {
    return (
      <Screen theme="paper" className="gap-5">
        {header}
        <h1 ref={heading} tabIndex={-1} className="font-display text-[2.5rem] leading-tight font-extrabold outline-none">
          You spotted {done.score} of {done.total}.
        </h1>
        <p className="text-xl leading-[1.35] text-muted">Scammers can copy a family member's voice from a short recording. If a call asks for money, hang up and call them back on a number you already know.</p>
        <div className="mt-auto flex flex-col gap-3">
          <button type="button" onClick={async () => {
            const out = await shareOut({ text: 'A five-question scam check. Take your time.', url: `${location.origin}/parents` })
            if (out === 'copied') setToast('Link copied.')
          }} className="min-h-[72px] rounded-[22px] bg-accent px-4 font-display text-2xl font-extrabold text-on-accent">
            Send this to someone you want to protect
          </button>
          <Link to="/home" className="flex h-[72px] items-center justify-center rounded-[22px] border-[3px] border-text font-display text-2xl font-extrabold">
            Back to the game
          </Link>
        </div>
        <Toast message={toast} />
      </Screen>
    )
  }

  if (!round || !item) {
    return <Screen theme="paper" aria-busy="true">{header}<div className="h-80 animate-pulse rounded-[28px] bg-surface" /></Screen>
  }

  const scam = reveal?.correct_answer === 'scam'

  return (
    <Screen theme="paper" className="gap-5">
      {header}
      {!reveal && <p className="text-xl leading-[1.35] text-muted">One at a time. No timer, no streak. Take your time.</p>}

      <div className="flex flex-col justify-center gap-4 rounded-[28px] border-2 border-[#E4DDCB] bg-surface p-6">
        <p className="text-[0.9375rem] font-bold tracking-[1.2px] text-muted-2 uppercase">{item.type === 'voice' ? 'A voicemail' : 'A text message'}</p>
        {item.type === 'voice' ? (
          <>
            <button type="button" disabled={!item.media_url} onClick={() => audio.current?.play()}
              className="flex h-16 w-fit items-center gap-3 rounded-full bg-text px-6 text-xl font-bold text-white disabled:opacity-50">
              <PlayIcon /> Listen
            </button>
            {item.media_url && <audio ref={audio} src={item.media_url} preload="metadata" />}
            {reveal?.transcript
              ? <p className="text-[1.375rem] leading-[1.4] font-semibold">"{reveal.transcript}"</p>
              : <p className="text-lg">Press Listen, then decide.</p>}
          </>
        ) : (
          <p className="text-[1.375rem] leading-[1.4] font-semibold">{item.text_body}</p>
        )}
      </div>

      {reveal ? (
        <div aria-live="polite" className="flex flex-col gap-3">
          <h1 ref={heading} tabIndex={-1} className="font-display text-[2.125rem] leading-tight font-extrabold outline-none">
            {scam ? 'That one was a scam.' : 'That one was real.'}
          </h1>
          {reveal.tell && (
            <>
              <p className="text-[1.375rem] leading-[1.35]">{reveal.tell.explanation}</p>
              <p className="text-[1.375rem] leading-[1.35] font-bold">{reveal.tell.action_text}</p>
            </>
          )}
          <button type="button" onClick={next} disabled={busy}
            className="mt-2 h-[72px] rounded-[22px] bg-text font-display text-2xl font-extrabold text-white disabled:opacity-50">
            {index < round.items.length - 1 ? 'Next' : 'See how I did'}
          </button>
        </div>
      ) : (
        <>
          <h1 ref={heading} tabIndex={-1} className="text-center font-display text-[2.125rem] leading-tight font-extrabold outline-none">Does this look like a scam?</h1>
          <AnswerButtons variant="parents" disabled={busy} onAnswer={answer} />
          <p className="text-center text-base leading-[1.4] text-muted">Before sending money, call them back on a number you already know.</p>
        </>
      )}
      <Toast message={toast} />
    </Screen>
  )
}
