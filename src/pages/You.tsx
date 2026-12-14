import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { RankBadge, RANKS, type Rank } from '../components/brand'
import { ScoreHistory } from '../components/charts'
import { ChevronRight } from '../components/icons'
import { Screen, TabBar } from '../components/layout'
import { SignInButton } from '../components/sign-in'
import { api, supabase, type Profile } from '../lib/api'
import { TYPE_NAME } from '../lib/format'

const LADDER_LABEL: Record<Rank, string> = { ...Object.fromEntries(RANKS.map((r) => [r, r])) as Record<Rank, string>, 'Human Lie Detector': 'Lie Detector' }

const GearIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" />
  </svg>
)

export default function You() {
  const [p, setP] = useState<Profile | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => { api.getProfile().then(setP).catch(() => setFailed(true)) }, [])
  const [anonymous, setAnonymous] = useState(false)
  useEffect(() => { supabase.auth.getUser().then(({ data }) => setAnonymous(!data.user || !!data.user.is_anonymous)) }, []) // no user yet = a brand-new player

  const rank = (p?.rank.name ?? 'Easy Mark') as Rank
  const current = RANKS.indexOf(rank)

  return (
    <Screen>
      <header className="flex items-center justify-between">
        <h1 className="font-display text-[2.125rem] leading-none font-extrabold tracking-[-1px]">You</h1>
        <div className="flex items-center gap-2">
          {anonymous && <SignInButton className="h-11 rounded-full bg-surface px-4 text-sm font-semibold" />}
          <Link to="/settings" aria-label="Settings" className="flex size-11 items-center justify-center rounded-full bg-surface"><GearIcon /></Link>
        </div>
      </header>

      {failed ? (
        <p className="text-muted">Could not load your profile. Check your connection.</p>
      ) : !p ? (
        <div className="h-[150px] animate-pulse rounded-[28px] bg-surface" aria-busy="true" />
      ) : (
        <>
          <section className="flex items-center gap-4 rounded-[28px] bg-surface p-5">
            <RankBadge rank={rank} plus={p.plus} />
            <div className="flex flex-col gap-0.5">
              <p className="caps">{p.display_name ?? p.handle}</p>
              <p className="font-display text-[1.625rem] leading-tight font-extrabold text-ai">{rank}</p>
              {p.rank.next_name && <p className="text-[0.8125rem] text-muted">Next: {p.rank.next_name}</p>}
            </div>
          </section>

          <div className="flex flex-col gap-2" role="img" aria-label={`Rank ladder: ${RANKS.join(', ')}. You are ${rank}.`}>
            <div className="flex gap-1.5">
              {RANKS.map((r, i) => (
                <span key={r} className={`h-2 flex-1 rounded ${i < current ? 'bg-text' : i === current ? 'bg-ai' : 'bg-surface-2'}`} />
              ))}
            </div>
            <div className="flex justify-between">
              {RANKS.map((r, i) => (
                <span key={r} className={`text-[0.6875rem] ${i === current ? 'text-ai' : 'text-muted'}`}>{LADDER_LABEL[r]}</span>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {[
              [String(p.streak), 'Day streak'],
              [String(p.dailies), 'Dailies'],
              [p.accuracy === null ? '–' : `${p.accuracy}%`, 'Accuracy'],
            ].map(([n, label]) => (
              <div key={label} className="flex flex-col rounded-[20px] bg-surface p-3.5">
                <span className="font-display text-[1.75rem] font-extrabold">{n}</span>
                <span className="text-xs text-muted">{label}</span>
              </div>
            ))}
          </div>

          <section className="flex flex-col gap-3 rounded-[20px] bg-surface px-5 py-4" aria-labelledby="by-type">
            <h2 id="by-type" className="caps">Accuracy by type</h2>
            {p.by_type.map((t) => (
              <div key={t.type} className="flex items-center gap-3">
                <span className="w-[52px] text-sm font-semibold">{TYPE_NAME[t.type]}</span>
                <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                  {t.pct !== null && <span className={`block h-full rounded-full ${t.pct >= 65 ? 'bg-ai' : 'bg-nah'}`} style={{ width: `${t.pct}%` }} />}
                </span>
                {/* The number always shows, so color is never the only signal. */}
                <span className="w-10 text-right text-sm font-bold">{t.pct === null ? '–' : `${t.pct}%`}</span>
              </div>
            ))}
          </section>

          <section className="flex flex-col gap-3 rounded-[20px] bg-surface px-5 py-4" aria-labelledby="history-title">
            <h2 id="history-title" className="caps">Score history</h2>
            {p.history
              ? <ScoreHistory history={p.history} />
              : <p className="text-[0.8125rem] text-muted">Your last 30 dailies as a chart come with <Link to="/you/plus" className="text-text underline">Plus</Link>.</p>}
          </section>

          <Link to="/you/plus" className="flex items-center justify-between rounded-[20px] bg-text px-5 py-3.5 font-display text-[1.0625rem] font-extrabold text-bg">
            {p.plus ? 'Plus is on' : 'AI or Nah Plus'} <ChevronRight />
          </Link>
        </>
      )}

      <TabBar />
    </Screen>
  )
}
