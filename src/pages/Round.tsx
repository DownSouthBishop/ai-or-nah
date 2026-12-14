import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Logomark } from '../components/brand'
import { ProgressDots, type Answer } from '../components/game'
import { ItemBody } from '../components/items'
import { ChevronLeft } from '../components/icons'
import { Screen, Toast, useToast } from '../components/layout'
import { RevealView } from '../components/reveal'
import { SwipeDeck } from '../components/swipe'
import { AgeGate } from '../components/age-gate'
import { track } from '../lib/analytics'
import { api, ApiError, type Reveal, type Round, type RoundItem, type RoundKind } from '../lib/api'
import type { InputKind } from '../components/swipe'
import { questionFor } from '../components/items'
import { SignInButton } from '../components/sign-in'

const COMPLETE_EVENT: Partial<Record<RoundKind, string>> = { first: 'first_session_complete', daily: 'daily_complete', friend: 'friend_round_complete' }
const START_EVENT: Partial<Record<RoundKind, string>> = { first: 'first_session_start', daily: 'daily_start' }

const FIRST_HINT: Record<string, string> = {
  photo: 'Swipe or tap. Nah means a real photo. Drag farther when you are sure.',
  scam: 'Neutral buttons mean the question changed. Same swipe.',
}

const ERRORS: Record<string, { title: string; body: string }> = {
  no_daily: { title: 'No daily yet.', body: 'Today\'s ten are not ready. Practice is open while we fix it.' },
  practice_limit: { title: 'That is today\'s practice.', body: 'Five practice rounds a day on the free plan. The daily resets at midnight.' },
  no_new_items: { title: 'You have seen them all.', body: 'New items land every day. Come back tomorrow.' },
  no_items: { title: 'Nothing to play yet.', body: 'We are still loading items. Try again soon.' },
  nothing_to_revisit: { title: 'Nothing to revisit.', body: 'Revisits show up three days after a miss.' },
  share_not_found: { title: 'That link has expired.', body: 'Ask your friend to send a new one, or play today\'s ten.' },
}

type Phase = 'loading' | 'answer' | 'submitting' | 'reveal' | 'finishing' | 'error'

const storeKey = (kind: RoundKind, token = '') => `aon_round_${kind}${token}`
const store = {
  get: (k: string) => { try { return sessionStorage.getItem(k) ?? undefined } catch { return undefined } },
  set: (k: string, v: string) => { try { sessionStorage.setItem(k, v) } catch { /* storage blocked */ } },
  del: (k: string) => { try { sessionStorage.removeItem(k) } catch { /* storage blocked */ } },
}

function preload(items: RoundItem[]) {
  for (const i of items) if (i.type === 'photo' && i.media_url) new Image().src = i.media_url
}

export default function RoundPage({ kind, token }: { kind: RoundKind; token?: string }) {
  const navigate = useNavigate()
  const [round, setRound] = useState<Round | null>(null)
  const [index, setIndex] = useState(0)
  const [phase, setPhase] = useState<Phase>('loading')
  const [reveal, setReveal] = useState<Reveal | null>(null)
  const [confidence, setConfidence] = useState(60)
  const [error, setError] = useState('')
  const [toast, setToast] = useToast()
  const [attempt, setAttempt] = useState(0)
  const shownAt = useRef(0)

  const finish = useCallback(async (r: Round) => {
    setPhase('finishing')
    try {
      const result = await api.finishSession(r.session_id)
      if (COMPLETE_EVENT[kind]) track(COMPLETE_EVENT[kind]!, { score: result.score, total: result.total })
      store.del(storeKey(kind, token))
      try { localStorage.setItem('aon_returning', '1') } catch { /* storage blocked */ }
      if (kind === 'first') {
        store.set('aon_first_session', r.session_id)
        navigate('/first-done', { state: { result } })
      } else if (kind === 'daily' || kind === 'friend') {
        navigate(`/result/${r.session_id}`, { state: { result } })
      } else {
        navigate(kind === 'revisit' ? '/learn' : '/home', { state: { toast: `${kind === 'revisit' ? 'Revisit' : 'Practice'}: ${result.score} of ${result.total}.` } })
      }
    } catch {
      setPhase('reveal')
      setToast('Could not save your score. Tap again.')
    }
  }, [kind, token, navigate, setToast])

  useEffect(() => {
    let cancelled = false
    api.getRound(kind, { token, resume_session_id: store.get(storeKey(kind, token)) })
      .then((r) => {
        if (cancelled) return
        store.set(storeKey(kind, token), r.session_id)
        const next = r.items.findIndex((i) => !r.answered.includes(i.id))
        setRound(r)
        if (START_EVENT[kind] && !r.answered.length) track(START_EVENT[kind]!)
        if (next === -1) {
          void finish(r)
          return
        }
        setIndex(next)
        setPhase('answer')
        preload(r.items.slice(next, next + 3))
      })
      .catch((e) => {
        if (cancelled) return
        if (e instanceof ApiError && e.code === 'already_finished') {
          navigate(`/result/${e.extra.session_id}`, { replace: true })
          return
        }
        setError(e instanceof ApiError ? e.code : 'network_error')
        setPhase('error')
      })
    return () => { cancelled = true }
  }, [kind, token, navigate, finish])

  useEffect(() => {
    shownAt.current = performance.now()
    const shown = round?.items[index]
    if (shown && phase === 'answer') track('item_shown', { item_id: shown.id, type: shown.type, position: shown.position })
  }, [index, round]) // eslint-disable-line react-hooks/exhaustive-deps -- once per item

  const item = round?.items[index]
  const isLast = !!round && index === round.items.length - 1

  const onCommit = useCallback(async (answer: Answer, conf: number, input: InputKind) => {
    if (!round || !item) return
    const latency = Math.round(performance.now() - shownAt.current)
    track('swipe', { item_id: item.id, confidence: conf, latency_ms: latency, input })
    setPhase('submitting')
    setConfidence(conf)
    try {
      const data = await api.submitSwipe({
        session_id: round.session_id, item_id: item.id, answer, confidence: conf,
        latency_ms: latency,
      })
      setReveal(data)
      setPhase('reveal')
    } catch {
      setToast('That did not go through. Try again.')
      setAttempt((a) => a + 1) // remount the deck so the card comes back and can be answered again
      setPhase('answer')
    }
  }, [round, item, setToast])

  const onNext = useCallback(() => {
    if (!round) return
    if (isLast) {
      void finish(round)
      return
    }
    setReveal(null)
    setIndex((i) => i + 1)
    setPhase('answer')
    preload(round.items.slice(index + 2, index + 3))
  }, [round, isLast, index, finish])

  // Enter moves on from a reveal.
  useEffect(() => {
    if (phase !== 'reveal') return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !(e.target instanceof HTMLElement && e.target.closest('button, dialog, a'))) onNext()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, onNext])

  if (phase === 'error') {
    const msg = !navigator.onLine
      ? { title: 'You are offline.', body: 'Rounds need a connection. Your streak is safe; play when you are back online.' }
      : ERRORS[error] ?? { title: 'Something went wrong.', body: 'Check your connection and try again.' }
    return (
      <Screen className="justify-center">
        <h1 className="font-display text-[2.125rem] leading-none font-extrabold tracking-[-1px]">{msg.title}</h1>
        <p className="text-muted">{msg.body}</p>
        <Link to={error === 'no_daily' ? '/play/practice' : '/home'}
          className="flex h-14 items-center justify-center rounded-[20px] bg-ai font-display text-xl font-extrabold text-bg">
          {error === 'no_daily' ? 'Practice instead' : 'Back to home'}
        </Link>
      </Screen>
    )
  }

  if (!round || !item) {
    return (
      <Screen aria-busy="true">
        <div className="h-8" />
        <div className="flex-1 animate-pulse rounded-[28px] bg-surface" />
        <div className="h-[68px] animate-pulse rounded-[20px] bg-surface" />
      </Screen>
    )
  }

  const first = kind === 'first'
  const scam = item.question === 'scam_or_legit'

  return (
    <Screen>
      {phase === 'reveal' || phase === 'finishing' ? (
        <RevealView
          key={item.id}
          item={item}
          data={reveal!}
          confidence={confidence}
          index={index}
          total={round.total}
          isLast={isLast}
          busy={phase === 'finishing'}
          onNext={onNext}
          onToast={setToast}
        />
      ) : (
        <>
          <header className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              {first ? <Logomark size={32} /> : (
                <span className="flex items-center gap-3">
                  {/* Answers are saved as you go; coming back resumes the same round. */}
                  <Link to="/home" aria-label="Back to home" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface"><ChevronLeft /></Link>
                  <span className="text-[0.8125rem] font-medium text-muted">
                    {round.daily_number ? `Daily ${round.daily_number}` : { friend: 'Friend round', revisit: 'Revisit' }[kind as string] ?? 'Practice'}
                  </span>
                </span>
              )}
              <div className="flex items-center gap-2.5">
                <span className="text-[0.8125rem] font-medium text-muted">
                  {first ? `${index + 1} of ${round.total}` : `Question ${index + 1} of ${round.total}`}
                </span>
                {first && <ProgressDots total={round.total} current={index} />}
              </div>
            </div>
            {!first && <ProgressDots total={round.total} current={index} stretch />}
          </header>
          {first && index === 0 && (
            <>
              <SignInButton className="-mt-2 self-end text-sm text-muted underline">Have an account? Sign in</SignInButton>
              {/* FTC: about $16B in reported fraud losses for 2025. Update the figure when the FTC publishes a new year. */}
              <p className="text-[0.9375rem] leading-[1.4] text-muted">Americans reported losing <strong className="text-text">$16 billion</strong> to scams in 2025. Can you tell what is fake?</p>
            </>
          )}

          {scam && (
            <span className="w-fit rounded-full bg-surface px-3 py-1.5 text-xs font-semibold tracking-[1px] uppercase">
              A different question: scam or legit
            </span>
          )}

          <SwipeDeck
            key={`${item.id}-${attempt}`}
            variant={scam ? 'scam-legit' : 'ai-nah'}
            question={questionFor(item)}
            hint={first ? (scam ? FIRST_HINT.scam : index === 0 ? FIRST_HINT.photo : undefined) : undefined}
            nudge={first && index === 0}
            disabled={phase === 'submitting'}
            onCommit={onCommit}
          >
            <ItemBody item={item} />
          </SwipeDeck>
        </>
      )}

      <Toast message={toast} />
      <AgeGate />
    </Screen>
  )
}
