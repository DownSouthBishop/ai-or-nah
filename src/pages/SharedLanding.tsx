import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Wordmark } from '../components/brand'
import { ChevronRight } from '../components/icons'
import { Screen } from '../components/layout'
import { track } from '../lib/analytics'
import { api, ApiError, type SharedRound } from '../lib/api'

// /s/:token: works signed out, in any browser. Nobody is signed in until they tap Play now.
export default function SharedLanding() {
  const { token } = useParams()
  const [share, setShare] = useState<SharedRound | null>(null)
  const [problem, setProblem] = useState<'missing' | 'failed' | null>(null)

  const load = useCallback(() => {
    if (!token) return
    setProblem(null)
    api.getShare(token).then(setShare).catch((e) => setProblem(e instanceof ApiError && e.code === 'share_not_found' ? 'missing' : 'failed'))
  }, [token])

  useEffect(() => {
    if (token) track('share_link_open', { token })
    load()
  }, [token, load])

  if (problem === 'failed') {
    return (
      <Screen className="justify-center gap-5">
        <Wordmark />
        <h1 className="font-display text-[2.5rem] leading-none font-extrabold tracking-[-1.5px]">Couldn't load this.</h1>
        <p className="text-muted">Check your connection and try again.</p>
        <button type="button" onClick={load} className="flex h-[68px] items-center justify-center rounded-[20px] bg-ai font-display text-2xl font-extrabold text-bg">Try again</button>
      </Screen>
    )
  }

  if (problem === 'missing') {
    return (
      <Screen className="justify-center gap-5">
        <Wordmark />
        <h1 className="font-display text-[2.5rem] leading-none font-extrabold tracking-[-1.5px]">That link has expired.</h1>
        <p className="text-muted">Ask your friend for a new one, or play today's ten yourself.</p>
        <Link to="/" className="flex h-[68px] items-center justify-center rounded-[20px] bg-ai font-display text-2xl font-extrabold text-bg">Play now</Link>
      </Screen>
    )
  }

  const who = share?.sharer_name ?? ''
  const isFriend = who === 'A friend'

  return (
    <Screen className="gap-5">
      <div className="flex flex-col gap-1">
        <Wordmark />
        <p className="text-[0.8125rem] text-muted">Get harder to scam, two minutes a day.</p>
      </div>

      <div className="flex flex-1 flex-col justify-center gap-5">
        <p className="caps">A friend sent you a round</p>
        {share ? (
          <h1 className="font-display text-[3.5rem] leading-[0.98] font-extrabold tracking-[-2px]">
            {who} got <span className="text-ai">{share.score}/{share.total}</span>. Can you beat it?
          </h1>
        ) : (
          <div className="h-[170px] animate-pulse rounded-[20px] bg-surface" aria-busy="true" />
        )}
        <div className="flex gap-1" role="img" aria-label={`${isFriend ? 'Their' : `${who}'s`} answers, hidden`}>
          {Array.from({ length: share?.total ?? 10 }, (_, i) => <span key={i} className="h-8 flex-1 rounded-lg bg-surface-2" />)}
        </div>
        {share && (
          <p className="text-base leading-[1.45] text-muted">
            {share.total === 10 ? 'Ten' : share.total === 3 ? 'Three' : share.total} photos, voices and messages.
            Same {share.total} {isFriend ? 'they' : who} played. About {share.total > 5 ? 'two minutes' : 'a minute'}.
          </p>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <Link to={`/play/friend/${token}`} aria-disabled={!share}
          className={`flex h-[68px] items-center justify-center gap-2 rounded-[20px] bg-ai font-display text-2xl font-extrabold text-bg ${share ? '' : 'pointer-events-none opacity-50'}`}>
          Play now <ChevronRight />
        </Link>
        <p className="text-center text-sm font-medium">Free. In your browser. No sign-up.</p>
        <p className="text-center text-[0.8125rem] text-muted">Prefer the app? Get it after your first round.</p>
      </div>
    </Screen>
  )
}
