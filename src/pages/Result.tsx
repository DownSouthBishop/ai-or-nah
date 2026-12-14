import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { BigScore, ResultGrid } from '../components/game'
import { EmailAsk } from '../components/email-ask'
import { Screen, Toast, useToast } from '../components/layout'
import { api, supabase, type Finish } from '../lib/api'
import { numberWord, plural, TYPE_NAME } from '../lib/format'
import { track } from '../lib/analytics'
import { canOfferInstall, dismissInstall, offerInstall } from '../lib/install'
import { canAskPush, dismissPush, enablePush } from '../lib/push'
import { shareOut } from '../lib/share'

function calibrationLine(r: Finish): string | null {
  const { n, hit_rate } = r.calibration
  const parts: string[] = []
  if (n > 0 && hit_rate !== null) {
    const right = Math.round(hit_rate * n)
    parts.push(`You said pretty sure ${numberWord(n)} ${n === 1 ? 'time' : 'times'} and were right ${numberWord(right)}.`)
  }
  if (r.weakest_type) parts.push(`${TYPE_NAME[r.weakest_type]} was your weak spot today.`)
  return parts.length ? parts.join(' ') : null
}

export default function Result() {
  const { sessionId } = useParams()
  const state = useLocation().state as { result?: Finish } | null
  const [result, setResult] = useState<Finish | null>(state?.result ?? null)
  const [failed, setFailed] = useState(false)
  const [sending, setSending] = useState(false)
  const [toast, setToast] = useToast()
  const [anonymous, setAnonymous] = useState(false)
  useEffect(() => { supabase.auth.getUser().then(({ data }) => setAnonymous(!!data.user?.is_anonymous)) }, [])
  // Offered once, after a finished daily, only where the browser supports installing.
  const [install, setInstall] = useState(() => canOfferInstall())
  const [push, setPush] = useState(() => canAskPush())
  const turnOnPush = async () => {
    setPush(false)
    try { setToast((await enablePush()) ? 'One reminder a day, at your usual time.' : 'Reminders stay off.') } catch { setToast('Could not turn on reminders.') }
  }

  useEffect(() => {
    if (result || !sessionId) return
    api.finishSession(sessionId).then(setResult).catch(() => setFailed(true))
  }, [result, sessionId])

  if (failed) {
    return (
      <Screen className="justify-center">
        <h1 className="font-display text-[2.125rem] leading-none font-extrabold tracking-[-1px]">No result here.</h1>
        <p className="text-muted">This round is not finished, or it is not yours.</p>
        <Link to="/home" className="flex h-14 items-center justify-center rounded-[20px] bg-ai font-display text-xl font-extrabold text-bg">Back to home</Link>
      </Screen>
    )
  }
  if (!result) return <Screen aria-busy="true"><div className="h-60 animate-pulse rounded-[28px] bg-surface" /></Screen>

  const { rank } = result
  const calibration = calibrationLine(result)
  const daily = result.kind === 'daily'

  const sendRound = async () => {
    setSending(true)
    try {
      const share = await api.createShare(sessionId!)
      const text = `AI or Nah?${result.daily_number ? ` Daily ${result.daily_number}.` : ''} ${result.score}/${result.total}. Beat me.`
      const outcome = await shareOut({ text, url: share.url })
      if (outcome !== 'cancelled') track('share_sent', { channel: outcome === 'copied' ? 'copy' : 'link' })
      if (outcome === 'copied') setToast('Link copied.')
    } catch {
      setToast('Could not make a link. Try again.')
    } finally {
      setSending(false)
    }
  }

  return (
    <Screen>
      <div className="flex justify-between text-[0.8125rem] font-medium text-muted">
        <span>{result.daily_number ? `Daily ${result.daily_number} complete` : 'Round complete'}</span>
        {daily && result.streak > 0 && <span>{result.streak} day streak</span>}
      </div>

      <div className="flex flex-col gap-1.5" aria-live="polite">
        <BigScore score={result.score} total={result.total} size={84} />
        <p className="font-display text-2xl font-extrabold text-ai">{rank.name}</p>
        {rank.next_name && rank.answers_needed !== null && (
          <p className="text-sm text-muted">
            {plural(rank.answers_needed, 'more right answer', 'more right answers')} to reach {rank.next_name}.
          </p>
        )}
      </div>

      {result.opponent && (
        <p className="rounded-[20px] bg-surface px-4 py-3 text-center font-display text-lg font-extrabold">
          You <span className={result.score >= result.opponent.score ? 'text-ai' : ''}>{result.score}/{result.total}</span>
          <span className="text-muted"> · </span>
          {result.opponent.name} <span className={result.opponent.score > result.score ? 'text-ai' : ''}>{result.opponent.score}/{result.opponent.total}</span>
        </p>
      )}

      {rank.next_name && (
        <div className="h-2 overflow-hidden rounded bg-surface-2" role="progressbar" aria-label={`Progress to ${rank.next_name}`}
          aria-valuenow={rank.progress_pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="anim-grow-slow h-full rounded bg-ai" style={{ width: `${rank.progress_pct}%`, animationDelay: '300ms' }} />
        </div>
      )}

      <ResultGrid results={result.grid} tile={36} />

      {calibration && (
        <div className="rounded-[20px] bg-surface px-4 py-3.5">
          <p className="caps">Calibration</p>
          <p className="text-[0.9375rem] font-medium">{calibration}</p>
        </div>
      )}

      {result.tomorrow_teaser && (
        <div className="flex items-center gap-4 rounded-[20px] bg-surface px-4 py-3.5">
          <img src={result.tomorrow_teaser.blur_url} alt="" className="size-14 shrink-0 rounded-xl object-cover" />
          <p className="text-[0.9375rem]"><strong>Tomorrow's hardest</strong> fooled most players yesterday. It is item ten, so you can come back for it.</p>
        </div>
      )}

      {install && daily && (
        <div className="flex items-center gap-3 rounded-[20px] bg-surface px-4 py-3">
          <p className="flex-1 text-[0.9375rem]">Add AI or Nah? to your home screen for tomorrow's ten.</p>
          <button type="button" onClick={() => { void offerInstall(); setInstall(false) }} className="h-11 rounded-2xl bg-text px-4 font-bold text-bg">Add</button>
          <button type="button" aria-label="Not now" onClick={() => { dismissInstall(); setInstall(false) }} className="h-11 px-2 text-muted">Not now</button>
        </div>
      )}

      {push && daily && (
        <div className="flex items-center gap-3 rounded-[20px] bg-surface px-4 py-3">
          <p className="flex-1 text-[0.9375rem]">Get one reminder a day, at the time you usually play?</p>
          <button type="button" onClick={turnOnPush} className="h-11 rounded-2xl bg-text px-4 font-bold text-bg">Turn on</button>
          <button type="button" onClick={() => { dismissPush(); setPush(false) }} className="h-11 px-2 text-muted">Not now</button>
        </div>
      )}

      {result.opponent && anonymous && (
        <EmailAsk body="You just played your first round. Add an email so your streak and rank follow you." />
      )}

      <div className="mt-auto flex flex-col gap-3">
        {result.opponent ? (
          <button type="button" onClick={sendRound} disabled={sending}
            className="flex h-[60px] items-center justify-center rounded-[20px] bg-ai font-display text-[1.375rem] font-extrabold text-bg disabled:opacity-50">
            Send yours back
          </button>
        ) : (
          <Link to={`/share/${sessionId}`} state={{ result }}
            className="flex h-[60px] items-center justify-center rounded-[20px] bg-ai font-display text-[1.375rem] font-extrabold text-bg">
            Share my score
          </Link>
        )}
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={sendRound} disabled={sending}
            className="h-[52px] rounded-[18px] border border-line text-sm font-semibold disabled:opacity-50">Send this round</button>
          <Link to="/parents" className="flex h-[52px] items-center justify-center rounded-[18px] border border-line text-sm font-semibold">
            Protect your parents
          </Link>
        </div>
        <Link to="/home" className="flex h-11 items-center justify-center text-[0.9375rem] text-muted underline">Back to home</Link>
      </div>
      <Toast message={toast} />
    </Screen>
  )
}
