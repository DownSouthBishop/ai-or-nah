import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Wordmark } from '../components/brand'
import { CrowdBar, type Answer } from '../components/game'
import { ItemBody, questionFor } from '../components/items'
import { ApiError } from '../lib/api'
import { ANSWER_LABEL, liveApi, useLiveState, type LiveState } from '../lib/live'

// Host mode: this page goes on a TV or projector. A clicker or keyboard (Space, Right arrow,
// Page Down) moves it on, so the host can stand at the front of the room.
function useWideLayout() {
  useEffect(() => {
    document.body.classList.add('wide')
    return () => document.body.classList.remove('wide')
  }, [])
}

const WORD: Record<Answer, { text: string; color: string }> = {
  ai: { text: 'AI', color: 'text-ai' }, real: { text: 'real', color: 'text-nah' },
  scam: { text: 'a scam', color: 'text-nah' }, legit: { text: 'legit', color: 'text-ai' },
}

export default function Host() {
  const { id } = useParams()
  useWideLayout()
  return id ? <HostScreen id={id} /> : <HostStart />
}

function HostStart() {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const start = async () => {
    setBusy(true)
    setProblem(null)
    try {
      const { id } = await liveApi.create()
      navigate(`/host/${id}`)
    } catch (e) {
      setProblem(e instanceof ApiError ? e.code : 'network_error')
      setBusy(false)
    }
  }
  return (
    <main id="main" tabIndex={-1} data-theme="ink" className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-bg px-6 text-center text-text outline-none">
      <Wordmark />
      <h1 className="font-display text-[3.5rem] leading-none font-extrabold tracking-[-2px]">Scam Night</h1>
      <p className="max-w-xl text-xl text-muted">Put this page on a TV or projector. Everyone in the room joins on their phone and votes. Eight items, about 20 minutes.</p>
      <button type="button" onClick={start} disabled={busy}
        className="h-16 rounded-[20px] bg-ai px-10 font-display text-2xl font-extrabold text-on-accent disabled:opacity-50">
        {busy ? 'Starting' : 'Start a Scam Night'}
      </button>
      {problem === 'host_pass_required' && (
        <p role="alert" className="text-lg">Hosting needs a Scam Night kit. <Link to="/kit" className="font-semibold text-ai underline">See the kit</Link></p>
      )}
      {problem === 'no_items' && <p role="alert" className="text-lg">No items are live yet. Publish some in the admin console first.</p>}
      {problem && !['host_pass_required', 'no_items'].includes(problem) && <p role="alert" className="text-lg">Could not start. Check your connection and try again.</p>}
      <Link to="/kit/script" className="text-muted underline">Read the host script first</Link>
    </main>
  )
}

function HostScreen({ id }: { id: string }) {
  const { state, error, refresh } = useLiveState(id)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)

  const advance = useCallback(async () => {
    if (!state || state.phase === 'done' || busyRef.current) return
    busyRef.current = true
    setBusy(true)
    try { await liveApi.advance(state) } finally {
      busyRef.current = false
      setBusy(false)
      refresh()
    }
  }, [state, refresh])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('button, a, input, textarea')) return // let focused controls act normally
      if ([' ', 'ArrowRight', 'PageDown', 'Enter'].includes(e.key)) { e.preventDefault(); void advance() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [advance])

  if (error === 'not_in_session' || error === 'session_not_found') {
    return (
      <main id="main" data-theme="ink" className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-bg text-text">
        <h1 className="font-display text-4xl font-extrabold">This Scam Night is not yours to host.</h1>
        <Link to="/host" className="text-ai underline">Start a new one</Link>
      </main>
    )
  }
  if (!state) return <main id="main" data-theme="ink" aria-busy="true" className="min-h-dvh bg-bg" />

  const joinUrl = `${location.host}/join`
  const nextLabel = state.phase === 'lobby' ? 'Start' : state.phase === 'question' ? 'Reveal' : state.position + 1 >= state.total ? 'See the results' : 'Next item'

  return (
    <main id="main" tabIndex={-1} data-theme="ink" className="flex min-h-dvh flex-col gap-6 bg-bg px-8 py-6 text-text outline-none lg:px-14">
      <header className="flex items-center justify-between gap-6 text-lg text-muted">
        <Wordmark />
        {state.phase !== 'lobby' && state.phase !== 'done' && <span>Item {state.position + 1} of {state.total}</span>}
        <span>Join at <strong className="text-text">{joinUrl}</strong> · code <strong className="tracking-[0.15em] text-text">{state.code}</strong></span>
      </header>

      {state.phase === 'lobby' && (
        <section className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
          <p className="caps !text-xl">Scam Night</p>
          <h1 className="font-display text-5xl font-extrabold tracking-[-1px]">Join on your phone</h1>
          <p className="text-3xl">Go to <strong>{joinUrl}</strong> and enter</p>
          <p aria-label={`Code ${state.code.split('').join(' ')}`} className="font-display text-[9rem] leading-none font-extrabold tracking-[0.12em] text-ai">{state.code}</p>
          <p role="status" className="text-2xl text-muted">{state.players === 1 ? '1 person has joined' : `${state.players} people have joined`}</p>
        </section>
      )}

      {(state.phase === 'question' || state.phase === 'reveal') && state.item && (
        <section className="grid flex-1 items-stretch gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div className="flex min-h-[55vh] min-w-0 flex-col [zoom:1.35] [&_[data-solo-hint]]:hidden">
            <ItemBody item={state.item} />
          </div>
          <div className="flex min-w-0 flex-col justify-center gap-6">
            {state.phase === 'question' ? (
              <>
                <h1 className="font-display text-6xl leading-none font-extrabold tracking-[-2px]">{questionFor(state.item)}</h1>
                <p role="status" className="text-3xl text-muted">
                  <strong className="text-text">{state.answered ?? 0}</strong> of {state.players} answered
                </p>
              </>
            ) : state.reveal && <Reveal state={state} />}
          </div>
        </section>
      )}

      {state.phase === 'done' && (
        <section className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
          <h1 className="font-display text-6xl font-extrabold tracking-[-2px]">
            {state.room?.correct_pct == null ? 'Thanks for playing.' : <>The room got <span className="text-ai">{state.room.correct_pct}%</span> right.</>}
          </h1>
          <ol className="flex max-w-3xl flex-col gap-3 text-left text-2xl">
            <li><strong>1. Slow down.</strong> Scams rush you. A real bank or relative can wait ten minutes.</li>
            <li><strong>2. Call back on a number you already know.</strong> Never the number in the message.</li>
            <li><strong>3. Gift cards, wire transfers and crypto are a red flag.</strong> Real organisations do not ask for them.</li>
          </ol>
          <p className="text-xl text-muted">Keep practising: two minutes a day at {location.host}</p>
          <Link to="/kit/card" className="text-lg text-ai underline">Print the fridge card</Link>
        </section>
      )}

      {state.phase !== 'done' && (
        <footer className="flex items-center justify-end gap-4">
          <span className="text-muted">Space or → to continue</span>
          <button type="button" onClick={() => void advance()} disabled={busy}
            className="h-16 rounded-[20px] bg-text px-10 font-display text-2xl font-extrabold text-bg disabled:opacity-50">{nextLabel}</button>
        </footer>
      )}
    </main>
  )
}

function Reveal({ state }: { state: LiveState }) {
  const r = state.reveal!
  const scam = state.question?.question === 'scam_or_legit'
  const [left, right]: Answer[] = scam ? ['legit', 'scam'] : ['real', 'ai']
  const votes = (r.split[left] ?? 0) + (r.split[right] ?? 0)
  const word = WORD[r.correct_answer]
  return (
    <>
      <h1 className="anim-verdict font-display text-7xl leading-none font-extrabold tracking-[-2px]">It was <span className={word.color}>{word.text}</span>.</h1>
      {votes > 0
        ? <CrowdBar leftLabel={`Said ${ANSWER_LABEL[left]}`} rightLabel={`Said ${ANSWER_LABEL[right]}`} leftPct={((r.split[left] ?? 0) / votes) * 100} />
        : <p className="text-2xl text-muted">Nobody answered this one.</p>}
      {r.transcript && <p className="text-2xl leading-snug text-muted">What it said: <span className="text-text">"{r.transcript}"</span></p>}
      {r.tell && (
        <div className="flex flex-col gap-3">
          <p className="caps !text-lg">The tell · {r.tell.name}</p>
          <p className="text-3xl leading-tight font-semibold">{r.tell.explanation}</p>
          <p className="rounded-[20px] bg-surface px-5 py-4 text-2xl"><span className="caps !text-ai">Do this </span>{r.tell.action_text}</p>
        </div>
      )}
    </>
  )
}
