import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/api'
import { btnPrimary, input } from './AdminLayout'

type Lead = { id: string; name: string; org: string | null; email: string; audience: string; message: string | null; created_at: string }

// Sales: Scam Night kit enquiries, and granting a host pass or Plus once someone has paid.
export default function Sales() {
  const [leads, setLeads] = useState<Lead[]>([])
  const [g, setG] = useState({ email: '', kind: 'host', days: '365' })
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const { data } = await supabase.from('leads').select('*').order('created_at', { ascending: false }).limit(500)
    setLeads(data ?? [])
  }, [])
  useEffect(() => { load() }, [load])

  const grant = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setMsg('')
    const { data, error } = await supabase.rpc('admin_grant', { p_email: g.email.trim(), p_kind: g.kind, p_days: Number(g.days) })
    setBusy(false)
    setMsg(error ? error.message : g.kind === 'party' ? `Added ${g.days} game night(s) for ${g.email.trim()}.`
      : `${g.kind === 'host' ? 'Host pass' : 'Plus'} for ${g.email.trim()} now runs until ${new Date(data as string).toLocaleDateString()}.`)
  }

  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <h1 className="font-display text-2xl font-extrabold">Sales</h1>

      <section className="flex flex-col gap-3 rounded-2xl bg-surface p-4">
        <h2 className="font-bold">Grant a pass after payment</h2>
        <p className="text-muted">The person needs an account first: they sign in once at the app (or the admin page) with this email.</p>
        <form onSubmit={grant} className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs text-muted">Email
            <input required type="email" className={`${input} w-72`} value={g.email} onChange={(e) => setG({ ...g, email: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">What
            <select className={input} value={g.kind} onChange={(e) => setG({ ...g, kind: e.target.value })}>
              <option value="host">Host pass (Scam Night kit)</option>
              <option value="plus">Plus</option>
              <option value="party">Party Pack game nights</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">{g.kind === 'party' ? 'Game nights' : 'Days'}
            <input required type="number" min={1} max={3660} className={`${input} w-24`} value={g.days} onChange={(e) => setG({ ...g, days: e.target.value })} />
          </label>
          <button disabled={busy} className={btnPrimary}>Grant</button>
        </form>
        {msg && <p role="status">{msg}</p>}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-bold">Kit enquiries ({leads.length})</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="text-xs text-muted"><tr><th className="p-2">When</th><th className="p-2">Name</th><th className="p-2">Organisation</th><th className="p-2">Email</th><th className="p-2">Who for</th><th className="p-2">Message</th></tr></thead>
            <tbody>
              {leads.map((l) => (
                <tr key={l.id} className="border-t border-surface-2 align-top">
                  <td className="p-2 whitespace-nowrap">{new Date(l.created_at).toLocaleDateString()}</td>
                  <td className="p-2">{l.name}</td>
                  <td className="p-2">{l.org}</td>
                  <td className="p-2 select-all">{l.email}</td>
                  <td className="p-2">{l.audience.replace('_', ' ')}</td>
                  <td className="p-2 max-w-sm">{l.message}</td>
                </tr>
              ))}
              {!leads.length && <tr><td colSpan={6} className="p-2 text-muted">No enquiries yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
