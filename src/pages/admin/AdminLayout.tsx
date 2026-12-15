import { useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import { supabase } from '../../lib/api'

const NAV = [
  ['/admin/items', 'Items'],
  ['/admin/tells', 'Tells'],
  ['/admin/daily', 'Daily'],
  ['/admin/moderation', 'Moderation'],
  ['/admin/stats', 'Stats'],
  ['/admin/sales', 'Sales'],
] as const

// Gate for /admin/*. This only hides the UI; every read and write is enforced by RLS + has_role.
export default function AdminLayout() {
  const [state, setState] = useState<'checking' | 'signed-out' | 'denied' | 'ok'>('checking')
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)

  useEffect(() => {
    document.body.classList.add('admin')
    const check = async () => {
      const { data } = await supabase.auth.getUser()
      if (!data.user || data.user.is_anonymous) return setState('signed-out')
      const { data: ok } = await supabase.rpc('am_admin')
      setState(ok ? 'ok' : 'denied')
    }
    check()
    const { data: sub } = supabase.auth.onAuthStateChange(() => { check() })
    return () => {
      document.body.classList.remove('admin')
      sub.subscription.unsubscribe()
    }
  }, [])

  if (state !== 'ok') {
    return (
      <main data-theme="ink" className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 p-6 text-sm text-text">
        <h1 className="font-display text-3xl font-extrabold">Admin</h1>
        {state === 'checking' && <p className="text-muted">Checking access.</p>}
        {state === 'denied' && <p>This account is not an admin.</p>}
        {state === 'signed-out' && (sent ? <p>Check your email for a sign-in link.</p> : (
          <form className="flex flex-col gap-3" onSubmit={async (e) => {
            e.preventDefault()
            const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: `${location.origin}/admin/items` } })
            if (!error) setSent(true)
          }}>
            <label className="flex flex-col gap-1">Admin email
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="h-11 rounded-xl border border-line bg-surface px-3" />
            </label>
            <button className="h-11 rounded-xl bg-ai font-bold text-bg">Send sign-in link</button>
          </form>
        ))}
      </main>
    )
  }

  return (
    <div data-theme="ink" className="flex min-h-dvh text-sm text-text">
      <nav aria-label="Admin" className="flex w-48 shrink-0 flex-col gap-1 border-r border-surface-2 p-4">
        <p className="mb-3 font-display text-lg font-extrabold">AI or Nah? admin</p>
        {NAV.map(([to, label]) => (
          <NavLink key={to} to={to} className={({ isActive }) => `rounded-lg px-3 py-2 font-semibold ${isActive ? 'bg-text text-bg' : 'text-muted hover:bg-surface'}`}>{label}</NavLink>
        ))}
        <button type="button" onClick={() => supabase.auth.signOut()} className="mt-auto rounded-lg px-3 py-2 text-left text-muted hover:bg-surface">Sign out</button>
      </nav>
      <main className="min-w-0 flex-1 overflow-x-auto p-6"><Outlet /></main>
    </div>
  )
}

// Shared bits for the admin pages.
export const input = 'h-9 rounded-lg border border-line bg-bg px-2.5 text-sm text-text'
export const btn = 'h-9 rounded-lg px-3 text-sm font-semibold disabled:opacity-40'
export const btnPrimary = `${btn} bg-ai text-bg`
export const btnGhost = `${btn} border border-line`

export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return ''
  const cols = Object.keys(rows[0])
  const cell = (v: unknown) => {
    const s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\n')
}

export function download(name: string, text: string, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type }))
  Object.assign(document.createElement('a'), { href: url, download: name }).click()
  URL.revokeObjectURL(url)
}
