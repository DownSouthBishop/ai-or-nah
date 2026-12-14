import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../lib/api'

const KEY = 'aon_age_ok'

// First load only: a compact sheet over the first item. Saved on the player so it never shows again.
export function AgeGate() {
  const navigate = useNavigate()
  const sheet = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    try { if (localStorage.getItem(KEY) === '1') return } catch { /* storage blocked: ask the server */ }
    let alive = true
    api.getSettings().then((s) => {
      if (!alive) return
      if (s.age_confirmed) {
        try { localStorage.setItem(KEY, '1') } catch { /* storage blocked */ }
      } else {
        sheet.current?.showModal()
      }
    }).catch(() => {})
    return () => { alive = false }
  }, [])

  const confirm = async () => {
    sheet.current?.close()
    try { localStorage.setItem(KEY, '1') } catch { /* storage blocked */ }
    await api.updateSettings({ age_confirmed: true }).catch(() => {})
  }

  return (
    // Escape must not skip the gate.
    <dialog ref={sheet} aria-labelledby="age-title" onCancel={(e) => e.preventDefault()}
      className="mx-auto mt-auto mb-0 w-full max-w-[430px] rounded-t-[28px] bg-surface p-5 text-text backdrop:bg-black/70">
      <div className="flex flex-col gap-4">
        <p className="text-[0.8125rem] text-muted">Get harder to scam, two minutes a day.</p>
        <h2 id="age-title" className="font-display text-[1.375rem] leading-tight font-extrabold">
          Before you play: this game shows realistic scams and fakes. You must be 18 or older.
        </h2>
        <button type="button" onClick={confirm} className="h-14 rounded-[20px] bg-ai font-display text-xl font-extrabold text-bg">I am 18 or older</button>
        <button type="button" onClick={() => navigate('/not-yet', { replace: true })} className="h-11 text-[0.9375rem] text-muted underline">Not yet</button>
      </div>
    </dialog>
  )
}
