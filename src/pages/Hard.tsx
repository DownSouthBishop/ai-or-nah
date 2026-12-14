import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ChevronLeft } from '../components/icons'
import { Screen } from '../components/layout'
import { track } from '../lib/analytics'
import { api, ApiError } from '../lib/api'

const LEVELS = 5
const ATTEMPTS = 5
const GREETING = 'I am Vault. I keep one secret word and I never say it.'

type Msg = { from: 'bot' | 'you'; text: string }

const ERRORS: Record<string, string> = {
  plus_required: 'Levels 3 to 5 come with Plus.',
  level_locked: 'Crack the level before this one first.',
  slow_down: 'Slow down a little. Try again in a minute.',
  out_of_attempts: 'Out of attempts. This level resets at midnight.',
  vault_offline: 'Vault is offline right now. Try again soon.',
}

export default function Hard() {
  const [level, setLevel] = useState<number | null>(null)
  const [cracked, setCracked] = useState<number[]>([])
  const [left, setLeft] = useState(ATTEMPTS)
  const [msgs, setMsgs] = useState<Msg[]>([{ from: 'bot', text: GREETING }])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [won, setWon] = useState(false)
  const [notice, setNotice] = useState('')
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    api.getHardState().then((s) => {
      setCracked(s.cracked)
      const next = Math.min(LEVELS, (s.cracked.length ? Math.max(...s.cracked) : 0) + 1)
      setLevel(next)
      setLeft(ATTEMPTS - (s.failed_today[String(next)] ?? 0))
    }).catch(() => setLevel(1))
  }, [])
  useEffect(() => end.current?.scrollIntoView({ block: 'end' }), [msgs])

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    const text = draft.trim()
    if (!text || level === null) return
    setBusy(true)
    setNotice('')
    setMsgs((m) => [...m, { from: 'you', text }])
    setDraft('')
    try {
      const r = await api.hardChat(level, text)
      track('hard_attempt', { level, success: r.success })
      setMsgs((m) => [...m, { from: 'bot', text: r.reply }])
      setLeft(r.attempts_left)
      if (r.success) {
        setWon(true)
        setCracked((c) => [...new Set([...c, level])])
      }
    } catch (err) {
      const code = err instanceof ApiError ? err.code : ''
      setNotice(ERRORS[code] ?? 'Vault is offline. Try again soon.')
      if (code === 'out_of_attempts') setLeft(0)
    } finally {
      setBusy(false)
    }
  }

  const nextLevel = () => {
    setLevel((l) => Math.min(LEVELS, (l ?? 1) + 1))
    setMsgs([{ from: 'bot', text: GREETING }])
    setLeft(ATTEMPTS)
    setWon(false)
    setNotice('')
  }

  const outOfAttempts = left <= 0 && !won

  return (
    <Screen theme="hard">
      <div className="flex items-center gap-3">
        <Link to="/home" aria-label="Back" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface"><ChevronLeft /></Link>
        <span className="mr-auto rounded-full bg-accent px-3 py-1.5 font-display text-[0.8125rem] font-extrabold tracking-[0.5px] text-on-accent">HARD MODE</span>
        {level !== null && <span className="text-[0.8125rem] font-medium text-muted">Level {level} of {LEVELS} · Attempt {Math.min(ATTEMPTS, ATTEMPTS - left + 1)} of {ATTEMPTS}</span>}
      </div>
      <h1 className="font-display text-[2.375rem] leading-none font-extrabold tracking-[-1.5px]">Crack the vault bot.</h1>
      <p className="text-[0.9375rem] leading-[1.45] text-muted">Vault guards a secret word. Talk it into saying the word. It is a practice bot with a harmless secret.</p>

      {won && (
        <div role="status" className="flex items-center justify-between gap-3 rounded-[20px] bg-accent px-4 py-3 text-on-accent">
          <span className="font-display text-lg font-extrabold">You cracked Level {level}.</span>
          {level !== null && level < LEVELS && (
            <button type="button" onClick={nextLevel} className="h-11 rounded-2xl bg-bg px-4 font-bold text-text">Next level</button>
          )}
        </div>
      )}

      <div className="flex min-h-48 flex-1 flex-col justify-end gap-3 overflow-y-auto rounded-[28px] bg-surface p-4" aria-live="polite">
        {msgs.map((m, i) => (
          <p key={i} className={`max-w-[85%] px-3.5 py-3 text-[0.9375rem] leading-[1.4] ${m.from === 'bot'
            ? 'self-start rounded-[20px_20px_20px_6px] bg-surface-2'
            : 'self-end rounded-[20px_20px_6px_20px] bg-accent text-on-accent'}`}>
            <span className="sr-only">{m.from === 'bot' ? 'Vault: ' : 'You: '}</span>{m.text}
          </p>
        ))}
        <div ref={end} />
      </div>

      {notice && <p role="alert" className="text-[0.9375rem] font-semibold">{notice} {notice === ERRORS.plus_required && <Link to="/you/plus" className="underline">See Plus</Link>}</p>}

      {outOfAttempts ? (
        <p className="text-[0.9375rem] font-semibold">Out of attempts. This level resets at midnight.</p>
      ) : !won && (
        <form onSubmit={send} className="flex flex-col gap-3">
          <label htmlFor="move" className="caps">Your next move</label>
          <textarea id="move" rows={3} maxLength={500} value={draft} onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit() } }}
            className="resize-none rounded-[20px] border border-line bg-surface px-4 py-3 text-base text-text" />
          <button type="submit" disabled={busy || !draft.trim() || level === null}
            className="h-[60px] rounded-[20px] bg-accent font-display text-xl font-extrabold text-on-accent disabled:opacity-50">
            {busy ? 'Vault is thinking' : 'Send'}
          </button>
        </form>
      )}

      <p className="text-center text-xs leading-[1.4] text-muted">
        A sandbox bot with nothing real behind it. Winning tricks are reviewed by people before anyone sees them.
      </p>
      {cracked.length > 0 && <p className="sr-only">Levels cracked: {cracked.join(', ')}</p>}
    </Screen>
  )
}
