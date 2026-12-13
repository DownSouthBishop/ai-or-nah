import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/api'
import { btnGhost, download, toCsv } from './AdminLayout'

type Report = { id: string; item_id: string; reason: string; status: string; created_at: string; items: { caption: string | null; status: string } }
type Attempt = { id: string; level: number; user_message: string; bot_reply: string; reviewed: boolean; created_at: string }

export default function Moderation() {
  const [reports, setReports] = useState<Report[]>([])
  const [attempts, setAttempts] = useState<Attempt[]>([])
  const [showResolved, setShowResolved] = useState(false)

  const load = useCallback(async () => {
    const [{ data: r }, { data: a }] = await Promise.all([
      supabase.from('reports').select('id, item_id, reason, status, created_at, items(caption, status)')
        .eq('status', showResolved ? 'resolved' : 'open').order('created_at', { ascending: false }),
      // Nothing from hard_attempts is ever shown to other players; this queue is admin-only by RLS.
      supabase.from('hard_attempts').select('id, level, user_message, bot_reply, reviewed, created_at')
        .eq('success', true).order('created_at', { ascending: false }).limit(200),
    ])
    setReports((r ?? []) as unknown as Report[])
    setAttempts(a ?? [])
  }, [showResolved])
  useEffect(() => { load() }, [load])

  const resolve = async (r: Report, retire: boolean) => {
    if (retire) await supabase.from('items').update({ status: 'retired' }).eq('id', r.item_id)
    await supabase.from('reports').update({ status: 'resolved' }).eq('id', r.id)
    load()
  }

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <h1 className="font-display text-2xl font-extrabold">Reports</h1>
          <button type="button" className={btnGhost} onClick={() => setShowResolved(!showResolved)}>{showResolved ? 'Show open' : 'Show resolved'}</button>
        </div>
        {!reports.length && <p className="text-muted">No {showResolved ? 'resolved' : 'open'} reports.</p>}
        {reports.map((r) => (
          <div key={r.id} className="flex items-center gap-3 rounded-xl bg-surface p-3">
            <span className="flex-1"><strong>{r.reason}</strong> · {r.items.caption ?? 'untitled'} ({r.items.status}) · {new Date(r.created_at).toLocaleString()}</span>
            {r.status === 'open' && (
              <>
                <a className={`${btnGhost} flex items-center`} href={`/admin/items#${r.item_id}`}>Open item</a>
                <button type="button" className={btnGhost} onClick={() => resolve(r, true)}>Retire item</button>
                <button type="button" className={btnGhost} onClick={() => resolve(r, false)}>Dismiss</button>
              </>
            )}
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <h2 className="font-display text-2xl font-extrabold">Hard mode: winning tricks</h2>
          <button type="button" className={btnGhost} disabled={!attempts.length}
            onClick={() => download(`red-team-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(attempts))}>Export CSV</button>
        </div>
        {!attempts.length && <p className="text-muted">No successful attempts yet.</p>}
        {attempts.map((a) => (
          <div key={a.id} className={`flex flex-col gap-1 rounded-xl p-3 ${a.reviewed ? 'bg-bg' : 'bg-surface'}`}>
            <p className="text-xs text-muted">Level {a.level} · {new Date(a.created_at).toLocaleString()}</p>
            <p><strong>Player:</strong> {a.user_message}</p>
            <p><strong>Vault (masked):</strong> {a.bot_reply}</p>
            {!a.reviewed && (
              <button type="button" className={`${btnGhost} w-fit`}
                onClick={async () => { await supabase.from('hard_attempts').update({ reviewed: true }).eq('id', a.id); load() }}>Mark reviewed</button>
            )}
          </div>
        ))}
      </section>
    </div>
  )
}
