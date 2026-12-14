import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { Logomark } from '../components/brand'
import { BigScore, ResultGrid } from '../components/game'
import { EmailAsk } from '../components/email-ask'
import { Screen } from '../components/layout'
import { api, type Finish } from '../lib/api'
import { TYPE_NAME } from '../lib/format'

function firstSessionId() {
  try { return sessionStorage.getItem('aon_first_session') } catch { return null }
}

export default function FirstDone() {
  const state = useLocation().state as { result?: Finish } | null
  const [sessionId] = useState(firstSessionId)
  const [result, setResult] = useState<Finish | null>(state?.result ?? null)
  const [missing, setMissing] = useState(!state?.result && !sessionId)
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
        <p className="font-display text-[1.375rem] leading-tight font-extrabold">
          {allRight ? 'All three. You are hard to fool.' : 'One of those would have fooled you in real life.'}
        </p>
      </div>

      <ResultGrid results={result.grid} labels={result.types.map((t) => TYPE_NAME[t])} tile={56} radius={12} />

      <EmailAsk body="Tomorrow's daily is ten items. Add an email so your streak and rank follow you." />

      <div className="mt-auto flex flex-col items-center gap-4">
        <Link to="/home" className="flex min-h-11 items-center text-[0.9375rem] font-semibold underline">Not now, take me to today</Link>
        <p className="text-center text-xs text-muted">We ask for your email after you have played, never before.</p>
      </div>
    </Screen>
  )
}
