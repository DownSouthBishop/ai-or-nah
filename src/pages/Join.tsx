import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { AgeGate } from '../components/age-gate'
import { Wordmark } from '../components/brand'
import type { Answer } from '../components/game'
import { questionFor } from '../components/items'
import { Screen } from '../components/layout'
import { ApiError, type RoundItem } from '../lib/api'
import { ANSWER_LABEL, answersFor, liveApi, useLiveState } from '../lib/live'

// The phone side of a Scam Night: /join to enter the code on the screen, /live/:id to vote.
export default function Join() {
  const { id } = useParams()
  return id ? <Play id={id} /> : <EnterCode />
}

function EnterCode() {
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setProblem('')
    try {
      const { id } = await liveApi.join(code.trim())
      navigate(`/live/${id}`)
    } catch (err) {
      setProblem(err instanceof ApiError && err.code === 'session_not_found'
        ? 'No Scam Night uses that code. Check the code on the screen.'
        : 'Could not join. Check your connection and try again.')
      setBusy(false)
    }
  }
  return (
    <Screen className="justify-center gap-6">
      <Wordmark />
      <h1 className="font-display text-[2.5rem] leading-none font-extrabold tracking-[-1.5px]">Join a Scam Night</h1>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <label className="flex flex-col gap-2 text-base font-semibold">Code on the screen
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
            required minLength={6} maxLength={6} autoComplete="off" autoCapitalize="characters" spellCheck={false}
            className="h-16 rounded-2xl border border-line bg-surface px-4 text-center font-display text-3xl font-extrabold tracking-[0.3em]" />
        </label>
        <button disabled={busy || code.length !== 6} className="h-16 rounded-[20px] bg-ai font-display text-2xl font-extrabold text-on-accent disabled:opacity-50">
          {busy ? 'Joining' : 'Join'}
        </button>
        {problem && <p role="alert" className="font-semibold text-nah">{problem}</p>}
      </form>
    </Screen>
  )
}

function Play({ id }: { id: string }) {
  const { state, error, refresh } = useLiveState(id)
  const [sending, setSending] = useState<Answer | null>(null)

  const vote = async (a: Answer) => {
    setSending(a)
    try { await liveApi.vote(id, a) } catch { /* closed already: the refresh shows the reveal */ } finally {
      setSending(null)
      refresh()
    }
  }

  if (error === 'not_in_session' || error === 'session_not_found') {
    return (
      <Screen className="justify-center gap-4">
        <h1 className="font-display text-[2.125rem] font-extrabold">This Scam Night has ended.</h1>
        <Link to="/join" className="text-ai underline">Join another</Link>
      </Screen>
    )
  }
  if (!state) return <Screen aria-busy="true"><div className="h-72 animate-pulse rounded-[28px] bg-surface" /></Screen>

  const q = state.question
  const progress = state.phase === 'question' || state.phase === 'reveal'
    ? <p className="text-[0.9375rem] font-medium text-muted">Item {state.position + 1} of {state.total}</p> : null

  return (
    <Screen className="gap-6">
      <header className="flex items-center justify-between"><Wordmark />{progress}</header>

      {state.phase === 'lobby' && (
        <section className="flex flex-1 flex-col justify-center gap-3">
          <h1 className="font-display text-[2.5rem] leading-none font-extrabold tracking-[-1.5px]">You're in.</h1>
          <p className="text-xl text-muted">Watch the screen. The host will start soon.</p>
        </section>
      )}

      {state.phase === 'question' && q && (
        <section className="flex flex-1 flex-col justify-center gap-5">
          <p className="text-lg text-muted">Look at the screen, then answer here.</p>
          <h1 className="font-display text-[2.5rem] leading-none font-extrabold tracking-[-1.5px]">{questionFor({ type: q.type, question: q.question } as RoundItem)}</h1>
          {state.my_answer ? (
            <p role="status" className="text-xl">Locked in: <strong>{ANSWER_LABEL[state.my_answer]}</strong>. Watch the screen.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {answersFor(q.question).map((a) => (
                <button key={a} type="button" disabled={!!sending} onClick={() => vote(a)}
                  className={`h-28 rounded-[24px] font-display text-4xl font-extrabold disabled:opacity-50 ${a === 'ai' || a === 'legit' ? 'bg-ai text-on-accent' : 'border-[3px] border-nah text-nah'}`}>
                  {ANSWER_LABEL[a]}
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {state.phase === 'reveal' && state.reveal && (
        <section aria-live="polite" className="flex flex-1 flex-col justify-center gap-4">
          <h1 className="font-display text-[2.5rem] leading-none font-extrabold tracking-[-1.5px]">
            {!state.my_answer ? 'No answer this time.' : state.my_answer === state.reveal.correct_answer ? 'Right.' : 'Not this time.'}
          </h1>
          <p className="text-xl">It was <strong>{ANSWER_LABEL[state.reveal.correct_answer]}</strong>.</p>
          {state.reveal.tell && <p className="text-lg text-muted">The tell: <strong className="text-text">{state.reveal.tell.name}</strong>. The screen explains it.</p>}
        </section>
      )}

      {state.phase === 'done' && (
        <section className="flex flex-1 flex-col justify-center gap-4">
          <h1 className="font-display text-[2.75rem] leading-none font-extrabold tracking-[-1.5px]">You got {state.mine?.right ?? 0} of {state.mine?.total ?? state.total}.</h1>
          {state.room?.correct_pct != null && <p className="text-xl text-muted">The room got {state.room.correct_pct}% right.</p>}
          <p className="text-lg">Keep it up at home: two minutes a day.</p>
          <Link to="/home" className="flex h-16 items-center justify-center rounded-[20px] bg-ai font-display text-2xl font-extrabold text-on-accent">Play today's ten</Link>
        </section>
      )}
      <AgeGate />
    </Screen>
  )
}
