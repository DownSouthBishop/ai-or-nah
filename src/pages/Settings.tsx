import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { ChevronLeft } from '../components/icons'
import { SignInButton } from '../components/sign-in'
import { Screen, Toast, useToast } from '../components/layout'
import { track } from '../lib/analytics'
import { api, supabase, type Settings as SettingsData } from '../lib/api'
import { setPrefs } from '../lib/feedback'
import { enablePush } from '../lib/push'
import { getAppearance, setAppearance, type Appearance } from '../lib/theme'

type Key = 'sound_on' | 'haptics_on' | 'reduce_motion' | 'reminder_on' | 'share_data_opt_in'

const APPEARANCES: [Appearance, string][] = [['system', 'System'], ['dark', 'Dark'], ['light', 'Light']]

const TOGGLES: [Key, string][] = [
  ['sound_on', 'Sound'],
  ['haptics_on', 'Haptics'],
  ['reduce_motion', 'Reduce motion'],
  ['reminder_on', 'One daily reminder'],
]

export default function Settings() {
  const navigate = useNavigate()
  const [s, setS] = useState<SettingsData | null>(null)
  const [toast, setToast] = useToast()
  const [deleting, setDeleting] = useState(false)
  const [appearance, setAppearanceState] = useState<Appearance>(getAppearance)
  const confirm = useRef<HTMLDialogElement>(null)

  useEffect(() => { api.getSettings().then(setS).catch(() => setToast('Could not load settings.')) }, [setToast])
  // undefined while loading, null for an anonymous player (progress lives on this device only).
  const [email, setEmail] = useState<string | null | undefined>(undefined)
  useEffect(() => { supabase.auth.getUser().then(({ data }) => setEmail(data.user && !data.user.is_anonymous ? data.user.email ?? null : null)) }, [])
  const signOut = async () => {
    await supabase.auth.signOut()
    location.assign('/home') // continues as a fresh anonymous player; sign in again any time
  }

  // Saved immediately; reverted if the save fails.
  const toggle = async (key: Key) => {
    if (!s) return
    const value = !s[key]
    setS({ ...s, [key]: value })
    // Turning the reminder on also subscribes this device. Asked first: Safari only prompts straight from a tap.
    if (key === 'reminder_on' && value && 'Notification' in window && Notification.permission !== 'denied') {
      enablePush().then((ok) => { if (!ok) setToast('Allow notifications to get the reminder.') }, () => {})
    }
    try {
      await api.updateSettings({ [key]: value })
      setPrefs({ [key]: value }) // sound, haptics and motion apply immediately
      track('settings_changed', { key })
    } catch {
      setS((cur) => (cur ? { ...cur, [key]: !value } : cur))
      setToast('Could not save. Try again.')
    }
  }

  const download = async () => {
    const data = await api.exportData()
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: 'ai-or-nah-my-data.json' })
    a.click()
    URL.revokeObjectURL(url)
  }

  const remove = async () => {
    setDeleting(true)
    try {
      await api.account('delete')
      await supabase.auth.signOut()
      try { localStorage.clear(); sessionStorage.clear() } catch { /* storage blocked */ }
      navigate('/', { replace: true })
    } catch {
      setDeleting(false)
      confirm.current?.close()
      setToast('Could not delete. Try again.')
    }
  }

  const row = (key: Key, label: string, extra = '') => (
    <label key={key} className={`flex min-h-12 items-center justify-between gap-4 ${extra}`}>
      <span className="text-base font-medium">{label}</span>
      <input type="checkbox" checked={!!s?.[key]} disabled={!s} onChange={() => toggle(key)} className="size-6 shrink-0 accent-[var(--ai)]" />
    </label>
  )

  return (
    <Screen>
      <header className="flex items-center gap-3">
        <button type="button" aria-label="Back" onClick={() => navigate(-1)}
          className="flex size-11 items-center justify-center rounded-full bg-surface"><ChevronLeft /></button>
        <h1 className="font-display text-[1.875rem] font-extrabold tracking-[-1px]">Settings</h1>
      </header>

      {email !== undefined && (
        <section aria-label="Account" className="flex items-center justify-between gap-3 rounded-[20px] bg-surface p-4">
          {email ? (
            <>
              <p className="min-w-0 text-[0.9375rem]">Signed in as <strong className="break-all">{email}</strong></p>
              <button type="button" onClick={signOut} className="h-11 shrink-0 rounded-2xl border border-line px-4 text-sm font-semibold">Sign out</button>
            </>
          ) : (
            <>
              <p className="text-[0.9375rem] text-muted">Not signed in. Your progress is saved on this device only.</p>
              <SignInButton className="h-11 shrink-0 rounded-2xl bg-ai px-4 text-sm font-semibold text-on-accent" />
            </>
          )}
        </section>
      )}

      <fieldset className="flex flex-col gap-2 rounded-[20px] bg-surface p-4">
        <legend className="sr-only">Appearance</legend>
        <span className="text-base font-medium" aria-hidden>Appearance</span>
        <div className="grid grid-cols-3 gap-1 rounded-2xl bg-surface-2 p-1">
          {APPEARANCES.map(([value, label]) => (
            <label key={value}
              className={`flex h-11 cursor-pointer items-center justify-center rounded-xl text-sm font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ai ${appearance === value ? 'bg-text text-bg' : 'text-muted'}`}>
              <input type="radio" name="appearance" value={value} checked={appearance === value} className="sr-only"
                onChange={() => { setAppearance(value); setAppearanceState(value); track('settings_changed', { key: 'appearance' }) }} />
              {label}
            </label>
          ))}
        </div>
        <p className="text-xs text-muted">Saved on this device. System follows your phone's light or dark setting.</p>
      </fieldset>

      <div className="flex flex-col divide-y divide-surface-2 rounded-[20px] bg-surface px-4 py-1">
        {TOGGLES.map(([k, l]) => row(k, l))}
      </div>

      <section className="flex flex-col gap-2 rounded-[20px] bg-surface p-4">
        <h2 className="font-display text-lg font-bold">What your swipes do</h2>
        <p className="text-sm leading-[1.45] text-muted">
          Each answer, and how sure you were, is saved under a private player code, not your name. It scores your rank.
          With other players' answers it can help test fake-detection tools.
        </p>
        {row('share_data_opt_in', 'Let my answers help improve detectors')}
        <p className="text-xs leading-[1.4] text-muted">Off keeps your rank and streak. It only stops your answers joining the shared data.</p>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={download} className="h-[52px] rounded-2xl border border-line text-sm font-semibold">Download my data</button>
        <button type="button" onClick={() => confirm.current?.showModal()} className="h-[52px] rounded-2xl border border-line text-sm font-semibold text-nah">Delete my account</button>
      </div>

      <p className="mt-auto text-center text-xs leading-[1.4] text-muted"><strong className="text-text">18 and over.</strong> The game shows realistic scams and fakes.</p>

      <dialog ref={confirm} aria-labelledby="del-title"
        className="m-auto w-[calc(100%-40px)] max-w-[390px] rounded-[28px] bg-surface p-5 text-text backdrop:bg-black/60">
        <div className="flex flex-col gap-4">
          <h2 id="del-title" className="font-display text-[1.375rem] font-extrabold">Delete your account?</h2>
          <p className="text-[0.9375rem] text-muted">This deletes your account, streak and answers. This cannot be undone.</p>
          <button type="button" onClick={remove} disabled={deleting}
            className="h-14 rounded-[20px] bg-nah font-display text-lg font-extrabold text-bg disabled:opacity-50">
            {deleting ? 'Deleting' : 'Delete everything'}
          </button>
          <form method="dialog"><button className="h-12 w-full rounded-2xl border border-line font-semibold">Keep my account</button></form>
        </div>
      </dialog>
      <Toast message={toast} />
    </Screen>
  )
}
