import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { Logomark } from '../components/brand'
import { CloseIcon } from '../components/icons'
import { Screen, Toast, useToast } from '../components/layout'
import { api, type Finish, type Share as ShareData } from '../lib/api'
import { track } from '../lib/analytics'
import { shareOut } from '../lib/share'

export default function Share() {
  const { sessionId } = useParams()
  const navigate = useNavigate()
  const state = useLocation().state as { result?: Finish } | null
  const seed = useRef(state?.result) // result handed over from /result, if any
  const [result, setResult] = useState<Finish | null>(state?.result ?? null)
  const [share, setShare] = useState<ShareData | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useToast()
  const frame = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!sessionId) return
    track('share_open')
    Promise.all([seed.current ?? api.finishSession(sessionId), api.createShare(sessionId)])
      .then(([r, s]) => {
        setResult(r)
        setShare(s)
      })
      .catch(() => setFailed(true))
  }, [sessionId])

  if (failed) {
    return (
      <Screen className="justify-center">
        <h1 className="font-display text-[2.125rem] leading-none font-extrabold">Nothing to share yet.</h1>
        <Link to="/home" className="flex h-14 items-center justify-center rounded-[20px] bg-ai font-display text-xl font-extrabold text-bg">Back to home</Link>
      </Screen>
    )
  }

  const text = result
    ? `AI or Nah?${result.daily_number ? ` Daily ${result.daily_number}.` : ''} ${result.score}/${result.total}. Beat me, then see if your mom would catch them.`
    : ''

  const send = async (withImage: boolean) => {
    if (!share) return
    setBusy(true)
    try {
      const outcome = await shareOut({ text, url: share.url, node: withImage ? frame.current : null })
      if (outcome !== 'cancelled') track('share_sent', { channel: outcome === 'copied' ? 'copy' : 'image' })
      if (outcome === 'copied') setToast('Link copied.')
    } catch {
      setToast('Sharing did not work here. Try Copy link.')
    } finally {
      setBusy(false)
    }
  }

  const copy = async () => {
    if (!share) return
    await navigator.clipboard.writeText(share.url)
    track('share_sent', { channel: 'copy' })
    setToast('Link copied.')
  }

  const fooled = share?.fooled

  return (
    <Screen>
      <header className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-extrabold">Share</h1>
        <button type="button" aria-label="Close" onClick={() => navigate(`/result/${sessionId}`)}
          className="flex size-11 items-center justify-center rounded-full bg-surface"><CloseIcon /></button>
      </header>

      {/* 4:5 export frame: rendered to a 1080x1350 PNG for Messages and Stories. */}
      <div ref={frame} className="mx-auto flex aspect-[4/5] w-full max-w-[360px] items-center justify-center bg-bg">
        {result && share ? (
          <div className="flex w-[320px] flex-col gap-3.5 rounded-[28px] bg-[#F5F3EE] p-5 text-[#0F0F13]">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-display text-lg font-extrabold">
                <Logomark size={24} mono /> AI or Nah?
              </span>
              {result.daily_number && <span className="text-[0.8125rem] font-semibold text-[#4A4A58]">Daily {result.daily_number}</span>}
            </div>
            {fooled ? (
              <>
                <p className="font-display text-4xl leading-[1.02] font-extrabold tracking-[-1.5px]">This fooled {fooled.fooled_pct}% of players.</p>
                {/* Only the server's blurred derivative is ever shown here. */}
                {fooled.blur_url
                  ? <img src={fooled.blur_url} alt="" crossOrigin="anonymous" className="h-[120px] w-full rounded-2xl object-cover" />
                  : <div className="h-[120px] rounded-2xl bg-[#D5CFC3]" aria-hidden />}
                <p className="font-display text-2xl font-extrabold">Did it fool you?</p>
              </>
            ) : (
              <p className="font-display text-[3.5rem] leading-none font-extrabold tracking-[-3px]">
                {result.score}<span className="text-[#4A4A58]">/{result.total}</span>
              </p>
            )}
            <div className="flex items-center justify-between border-t-2 border-[#0F0F13] pt-3">
              <span className="text-sm font-semibold">{result.score}/{result.total} · {result.rank.name}</span>
              <span className="font-display text-[0.9375rem] font-bold tracking-[1px]" aria-label={`${result.score} right, ${result.total - result.score} wrong`}>
                {result.grid.map((r) => (r ? '■' : '□')).join('')}
              </span>
            </div>
          </div>
        ) : (
          <div className="h-[380px] w-[320px] animate-pulse rounded-[28px] bg-surface" aria-busy="true" />
        )}
      </div>

      <p className="text-center text-[0.8125rem] text-muted">The answer stays hidden. A friend who taps the link plays in the browser, no install.</p>

      <div className="mt-auto grid grid-cols-3 gap-2.5">
        <button type="button" disabled={!share || busy} onClick={() => send(true)}
          className="h-14 rounded-[18px] bg-ai text-sm font-bold text-bg disabled:opacity-50">Messages</button>
        <button type="button" disabled={!share || busy} onClick={() => send(true)}
          className="h-14 rounded-[18px] bg-surface text-sm font-bold disabled:opacity-50">Stories</button>
        <button type="button" disabled={!share} onClick={copy}
          className="h-14 rounded-[18px] bg-surface text-sm font-bold disabled:opacity-50">Copy link</button>
      </div>
      <Link to="/home" className="flex h-11 items-center justify-center text-[0.9375rem] text-muted underline">Done</Link>
      <Toast message={toast} />
    </Screen>
  )
}
