import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { Logomark } from '../components/brand'
import { BigScore, ResultGrid } from '../components/game'
import { Card, Screen } from '../components/layout'
import { track } from '../lib/analytics'
import { api, linkEmail, type Finish } from '../lib/api'
import { TYPE_NAME } from '../lib/format'

function firstSessionId() {
  try { return sessionStorage.getItem('aon_first_session') } catch { return null }
}

export default function FirstDone() {
  const state = useLocation().state as { result?: Finish } | null
  const [sessionId] = useState(firstSessionId)
  const [result, setResult] = useState<Finish | null>(state?.result ?? null)
  const [missing, setMissing] = useState(!state?.result && !sessionId)
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')

  useEffect(() => { track('email_prompt_shown') }, [])

  // After a refresh the router state is gone; finish_session is idempotent, so ask again.
  useEffect(() => {
    if (result || !sessionId) return
    api.finishSession(sessionId).then(setResult).catch(() => setMissing(true))
  }, [result, sessionId])

  if (missing) return <Navigate to="/home" replace />
  if (!result) return <Screen aria-busy="true"><div className="h-40 animate-pulse rounded-[28px] bg-surface" /></Screen>

  const allRight = result.score === result.total

  return (
    <Screen className="gap-5">
      <Logomark size={32} />
      <div className="flex flex-col gap-2">
        <p className="caps">Your first three</p>
        <BigScore score={result.score} total={result.total} />
        <p className="font-display text-[22px] leading-tight font-extrabold">
          {allRight ? 'All three. You are hard to fool.' : 'One of those would have fooled you in real life.'}
        </p>
      </div>

      <ResultGrid results={result.grid} labels={result.types.map((t) => TYPE_NAME[t])} tile={56} radius={12} />

      <Card hero className="flex flex-col gap-3 p-5">
        <h2 className="font-display text-[22px] font-extrabold">Save your streak</h2>
        <p className="text-[15px] leading-[1.4] text-muted">
          Tomorrow's daily is ten items. Add an email so your streak and rank follow you.
        </p>
        {status === 'sent' ? (
          <p role="status" className="text-[15px] font-semibold">Check your email. The link saves your streak to it.</p>
        ) : (
          <form className="flex flex-col gap-3" onSubmit={async (e) => {
            e.preventDefault()
            setStatus('sending')
            try {
              await linkEmail(email.trim())
              track('email_saved')
              setStatus('sent')
            } catch {
              setStatus('error')
            }
          }}>
            <label htmlFor="email" className="caps">Email</label>
            <input id="email" type="email" required autoComplete="email" inputMode="email" value={email}
              onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com"
              className="h-[52px] rounded-2xl border border-line bg-bg px-4 text-base text-text placeholder:text-muted" />
            {status === 'error' && <p role="alert" className="text-[13px] text-nah">That did not work. Check the address and try again.</p>}
            <button type="submit" disabled={status === 'sending'}
              className="h-14 rounded-[20px] bg-ai font-display text-xl font-extrabold text-bg disabled:opacity-50">
              Save my streak
            </button>
          </form>
        )}
      </Card>

      <div className="mt-auto flex flex-col items-center gap-4">
        <Link to="/home" className="flex min-h-11 items-center text-[15px] font-semibold underline">Not now, take me to today</Link>
        <p className="text-center text-xs text-muted">We ask for your email after you have played, never before.</p>
      </div>
    </Screen>
  )
}
