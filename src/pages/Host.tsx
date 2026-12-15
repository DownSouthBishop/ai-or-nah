import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { Wordmark } from '../components/brand'
import { ChevronLeft } from '../components/icons'
import { CrowdBar, type Answer } from '../components/game'
import { ItemBody, questionFor } from '../components/items'
import { api, ApiError, ensureSession, supabase } from '../lib/api'
import { ANSWER_LABEL, liveApi, TEAM_COLOR, useLiveState, type LiveMode, type LiveState } from '../lib/live'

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

const MODES: { mode: LiveMode; name: string; body: string; party: boolean }[] = [
  { mode: 'classic', name: 'Scam Night', body: 'Everyone plays every item. The room sees its score at the end.', party: false },
  { mode: 'elimination', name: 'Last One Standing', body: 'One wrong answer and you are out. The last ones standing win.', party: true },
  { mode: 'teams', name: 'Teams', body: 'Split the room into teams. The team that spots the most fakes wins.', party: true },
]

export default function Host() {
  const { id } = useParams()
  useWideLayout()
  return id ? <HostScreen id={id} /> : <HostStart />
}

function HostStart() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [mode, setMode] = useState<LiveMode>('classic')
  const [teams, setTeams] = useState(2)
  const [credits, setCredits] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const bought = params.get('party') === 'bought'

  useEffect(() => {
    ensureSession().then(() => supabase.auth.getUser()).then(({ data }) => data.user &&
      supabase.from('players').select('party_credits').eq('id', data.user.id).single().then(({ data: p }) => setCredits(p?.party_credits ?? 0)))
  }, [])

  const start = async () => {
    setBusy(true)
    setProblem(null)
    try {
      const { id } = await liveApi.create(mode, teams)
      navigate(`/host/${id}`)
    } catch (e) {
      setProblem(e instanceof ApiError ? e.code : 'network_error')
      setBusy(false)
    }
  }
  const buy = async () => {
    setBusy(true)
    setProblem(null)
    try {
      location.assign((await api.createCheckout('party')).url)
    } catch (e) {
      setProblem(e instanceof ApiError && e.code === 'billing_not_configured' ? 'billing_off' : 'network_error')
      setBusy(false)
    }
  }
  const party = MODES.find((m) => m.mode === mode)!.party

  return (
    <main id="main" tabIndex={-1} data-theme="ink" className="relative flex min-h-dvh flex-col items-center justify-center gap-6 bg-bg px-6 py-10 text-text outline-none">
      <Link to="/home" aria-label="Back to home" className="absolute top-6 left-6 flex size-11 shrink-0 items-center justify-center rounded-full bg-surface"><ChevronLeft /></Link>
      <Wordmark />
      <h1 className="text-center font-display text-[3.25rem] leading-none font-extrabold tracking-[-2px]">Host a game</h1>
      <p className="max-w-xl text-center text-xl text-muted">Put this page on a TV or projector. Everyone joins on their phone and votes. Eight items, about 20 minutes.</p>
      {bought && <p role="status" className="rounded-2xl bg-surface px-5 py-3 text-lg">Thanks. Your game night is ready. If it does not show yet, wait a moment and reload.</p>}

      <fieldset className="grid w-full max-w-4xl gap-3 md:grid-cols-3">
        <legend className="sr-only">Game</legend>
        {MODES.map((m) => (
          <label key={m.mode} className={`flex cursor-pointer flex-col gap-2 rounded-[20px] border-2 p-5 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ai ${mode === m.mode ? 'border-ai bg-surface' : 'border-surface-2'}`}>
            <input type="radio" name="mode" value={m.mode} checked={mode === m.mode} onChange={() => setMode(m.mode)} className="sr-only" />
            <span className="flex items-center justify-between gap-2">
              <span className="font-display text-2xl font-extrabold">{m.name}</span>
              {m.party && <span className="rounded-full bg-nah px-2.5 py-1 text-xs font-bold text-bg">Party Pack</span>}
            </span>
            <span className="text-muted">{m.body}</span>
            {m.mode === 'teams' && mode === 'teams' && (
              <span className="mt-1 flex items-center gap-2">
                <span className="text-sm">Teams:</span>
                {[2, 3, 4].map((n) => (
                  <button key={n} type="button" aria-pressed={teams === n} onClick={(e) => { e.preventDefault(); setTeams(n) }}
                    className={`size-10 rounded-xl font-bold ${teams === n ? 'bg-text text-bg' : 'bg-surface-2'}`}>{n}</button>
                ))}
              </span>
            )}
          </label>
        ))}
      </fieldset>

      {party && (
        <p className="max-w-xl text-center text-lg">
          Party modes use one <strong>game night</strong> ($4.99). Included with the Scam Night kit.
          {credits != null && <> You have <strong>{credits}</strong> {credits === 1 ? 'game night' : 'game nights'}.</>}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-center gap-3">
        <button type="button" onClick={start} disabled={busy}
          className="h-16 rounded-[20px] bg-ai px-10 font-display text-2xl font-extrabold text-on-accent disabled:opacity-50">
          {busy ? 'Starting' : 'Start the game'}
        </button>
        {party && (
          <button type="button" onClick={buy} disabled={busy} className="h-16 rounded-[20px] border-2 border-line px-8 font-display text-xl font-extrabold disabled:opacity-50">
            Buy a game night, $4.99
          </button>
        )}
      </div>

      {problem === 'host_pass_required' && (
        <p role="alert" className="text-lg">Hosting Scam Night needs Plus, a game night or the kit. <Link to="/kit" className="font-semibold text-ai underline">See the kit</Link></p>
      )}
      {problem === 'game_night_required' && <p role="alert" className="text-lg">This mode needs a game night. Buy one above, or use the kit.</p>}
      {problem === 'billing_off' && <p role="alert" className="text-lg">Purchases open soon.</p>}
      {problem === 'no_items' && <p role="alert" className="text-lg">No items are live yet. Publish some in the admin console first.</p>}
      {problem && !['host_pass_required', 'game_night_required', 'billing_off', 'no_items'].includes(problem) && (
        <p role="alert" className="text-lg">Could not start. Check your connection and try again.</p>
      )}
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
        <h1 className="font-display text-4xl font-extrabold">This game is not yours to host.</h1>
        <Link to="/host" className="text-ai underline">Start a new one</Link>
      </main>
    )
  }
  if (!state) return <main id="main" data-theme="ink" aria-busy="true" className="min-h-dvh bg-bg" />

  const joinUrl = `${location.host}/join`
  const nextLabel = state.phase === 'lobby' ? 'Start' : state.phase === 'question' ? 'Reveal' : state.position + 1 >= state.total ? 'See the results' : 'Next item'
  const title = MODES.find((m) => m.mode === state.mode)!.name
  const hide = async (playerId: string) => { await liveApi.hide(state.id, playerId).catch(() => {}); refresh() }

  return (
    <main id="main" tabIndex={-1} data-theme="ink" className="flex min-h-dvh flex-col gap-6 bg-bg px-8 py-6 text-text outline-none lg:px-14">
      <header className="flex items-center justify-between gap-6 text-lg text-muted">
        <Wordmark />
        {state.phase !== 'lobby' && state.phase !== 'done' && (
          <span>
            Item {state.position + 1} of {state.total}
            {state.mode === 'elimination' && state.standing?.alive != null && <> · <strong className="text-text">{state.standing.alive} still standing</strong></>}
          </span>
        )}
        <span>Join at <strong className="text-text">{joinUrl}</strong> · code <strong className="tracking-[0.15em] text-text">{state.code}</strong></span>
      </header>

      {state.phase === 'lobby' && (
        <section className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
          <p className="caps !text-xl">{title}</p>
          <h1 className="font-display text-5xl font-extrabold tracking-[-1px]">Join on your phone</h1>
          <p className="text-3xl">Go to <strong>{joinUrl}</strong> and enter</p>
          <p aria-label={`Code ${state.code.split('').join(' ')}`} className="font-display text-[8rem] leading-none font-extrabold tracking-[0.12em] text-ai">{state.code}</p>
          <p role="status" className="text-2xl text-muted">{state.players === 1 ? '1 person has joined' : `${state.players} people have joined`}</p>
          {state.mode !== 'classic' && !!state.roster?.length && (
            <ul aria-label="Players" className="flex max-w-5xl flex-wrap justify-center gap-2">
              {state.roster.map((p) => (
                <li key={p.player_id} className="flex items-center gap-1 rounded-full bg-surface py-1 pr-1 pl-3 text-lg">
                  {p.team && <span className="size-3 rounded-full" style={{ background: TEAM_COLOR[p.team - 1] }} aria-hidden />}
                  {p.name}
                  {!p.hidden && (
                    <button type="button" aria-label={`Remove the name ${p.name}`} onClick={() => hide(p.player_id)}
                      className="flex size-8 items-center justify-center rounded-full text-muted hover:bg-surface-2">×</button>
                  )}
                </li>
              ))}
            </ul>
          )}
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

      {state.phase === 'done' && <Results state={state} />}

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
  const out = state.standing?.out_now ?? []
  return (
    <>
      <h1 className="anim-verdict font-display text-7xl leading-none font-extrabold tracking-[-2px]">It was <span className={word.color}>{word.text}</span>.</h1>
      {votes > 0
        ? <CrowdBar leftLabel={`Said ${ANSWER_LABEL[left]}`} rightLabel={`Said ${ANSWER_LABEL[right]}`} leftPct={((r.split[left] ?? 0) / votes) * 100} />
        : <p className="text-2xl text-muted">Nobody answered this one.</p>}
      {state.mode === 'elimination' && (
        <p role="status" className="text-2xl">
          {out.length ? <>Out this round: <strong>{out.join(', ')}</strong></> : 'Nobody went out this round.'}
        </p>
      )}
      {state.mode === 'teams' && state.standing?.teams && <TeamBars teams={state.standing.teams} />}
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

function TeamBars({ teams }: { teams: NonNullable<NonNullable<LiveState['standing']>['teams']> }) {
  return (
    <ul aria-label="Team scores" className="flex flex-col gap-2">
      {teams.map((t) => (
        <li key={t.team} className="flex items-center gap-3 text-2xl">
          <span className="w-28 shrink-0 font-semibold">{t.name}</span>
          <span className="h-5 flex-1 overflow-hidden rounded-full bg-surface-2">
            <span className="anim-grow block h-full rounded-full" style={{ width: `${t.pct ?? 0}%`, background: TEAM_COLOR[t.team - 1] }} />
          </span>
          <span className="w-20 text-right tabular-nums">{t.pct == null ? '–' : `${t.pct}%`}</span>
        </li>
      ))}
    </ul>
  )
}

function Results({ state }: { state: LiveState }) {
  const teams = state.standing?.teams
  const best = teams?.length ? Math.max(...teams.map((t) => t.pct ?? -1)) : null
  const winners = teams?.filter((t) => (t.pct ?? -1) === best && best !== -1) ?? []
  const survivors = state.standing?.alive_names ?? []
  return (
    <section className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
      {state.mode === 'elimination' && survivors.length > 0 && (
        <>
          <p className="caps !text-xl">{survivors.length === 1 ? 'The last one standing' : 'Still standing at the end'}</p>
          <h1 className="font-display text-7xl font-extrabold tracking-[-2px] text-ai">{survivors.join(', ')}</h1>
        </>
      )}
      {state.mode === 'teams' && winners.length > 0 && (
        <>
          <h1 className="font-display text-7xl font-extrabold tracking-[-2px]">
            {winners.length === 1 ? <><span style={{ color: TEAM_COLOR[winners[0].team - 1] }}>{winners[0].name}</span> wins.</> : 'It is a tie.'}
          </h1>
          {teams && <div className="w-full max-w-3xl"><TeamBars teams={teams} /></div>}
        </>
      )}
      {/* Classic has no winner, so the room's score is the headline. */}
      {(() => {
        const line = state.room?.correct_pct == null ? 'Thanks for playing.' : <>The room got <span className="text-ai">{state.room.correct_pct}%</span> right.</>
        return state.mode === 'classic'
          ? <h1 className="font-display text-6xl font-extrabold tracking-[-2px]">{line}</h1>
          : <p className="text-3xl">{line}</p>
      })()}
      <ol className="flex max-w-3xl flex-col gap-3 text-left text-2xl">
        <li><strong>1. Slow down.</strong> Scams rush you. A real bank or relative can wait ten minutes.</li>
        <li><strong>2. Call back on a number you already know.</strong> Never the number in the message.</li>
        <li><strong>3. Gift cards, wire transfers and crypto are a red flag.</strong> Real organisations do not ask for them.</li>
      </ol>
      <p className="text-xl text-muted">Keep practising: two minutes a day at {location.host}</p>
      <Link to="/kit/card" className="text-lg text-ai underline">Print the fridge card</Link>
    </section>
  )
}

