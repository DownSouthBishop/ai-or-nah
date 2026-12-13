import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/api'
import { btnGhost, btnPrimary, input } from './AdminLayout'

type Slot = { position: number; item_id: string; items: { caption: string | null; type: string; retire_after_votes: number; item_stats: { votes: number } | null } }
type Day = { id: string; day: string; number: number; locked: boolean; daily_set_items: Slot[] }
type Live = { id: string; caption: string | null; type: string }

export default function Daily() {
  const [days, setDays] = useState<Day[]>([])
  const [live, setLive] = useState<Live[]>([])
  const [msg, setMsg] = useState('')

  const load = useCallback(async () => {
    const from = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10)
    const [{ data }, { data: l }] = await Promise.all([
      supabase.from('daily_sets').select('id, day, number, locked, daily_set_items(position, item_id, items(caption, type, retire_after_votes, item_stats(votes)))')
        .gte('day', from).order('day').limit(14),
      supabase.from('items').select('id, caption, type').eq('status', 'live').order('caption'),
    ])
    setDays(((data ?? []) as unknown as Day[]).map((d) => ({ ...d, daily_set_items: [...d.daily_set_items].sort((a, b) => a.position - b.position) })))
    setLive(l ?? [])
  }, [])
  useEffect(() => { load() }, [load])

  const run = async (p: PromiseLike<{ error: { message: string } | null }>, ok: string) => {
    const { error } = await p
    setMsg(error ? error.message : ok)
    load()
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-extrabold">Daily sets (next 14 days)</h1>
        <button type="button" className={btnPrimary} onClick={() => run(supabase.rpc('admin_rebuild_daily', { p_days: 14 }), 'Rebuilt unlocked days with no plays.')}>Rebuild</button>
      </div>
      {msg && <p role="status" className="text-muted">{msg}</p>}
      {!days.length && <p className="text-muted">No sets yet. Rebuild needs at least 10 live items (4 photo, 3 voice, 3 text) not used in the last 60 days.</p>}
      {days.map((d) => (
        <section key={d.id} className="rounded-2xl bg-surface p-4">
          <div className="mb-2 flex items-center gap-3">
            <h2 className="font-bold">{d.day} · Daily {d.number}</h2>
            <button type="button" className={btnGhost} onClick={() => run(supabase.from('daily_sets').update({ locked: !d.locked }).eq('id', d.id), d.locked ? 'Unlocked.' : 'Locked.')}>
              {d.locked ? 'Unlock' : 'Lock'}
            </button>
          </div>
          <ol className="grid grid-cols-2 gap-1">
            {d.daily_set_items.map((s) => {
              const votes = s.items.item_stats?.votes ?? 0
              const nearRetire = votes >= s.items.retire_after_votes * 0.9
              return (
                <li key={s.position} className="flex items-center gap-2">
                  <span className="w-5 text-muted">{s.position}</span>
                  <span className="flex-1 truncate">{s.items.caption ?? 'untitled'} · {s.items.type}
                    {nearRetire && <span className="ml-1 text-nah">near retirement ({votes} votes)</span>}</span>
                  {!d.locked && (
                    <select aria-label={`Swap position ${s.position}`} className={`${input} w-40`} value=""
                      onChange={(e) => run(supabase.rpc('admin_swap_daily_item', { p_daily_id: d.id, p_position: s.position, p_item_id: e.target.value }), 'Swapped.')}>
                      <option value="">Swap for…</option>
                      {live.filter((i) => i.type === s.items.type).map((i) => <option key={i.id} value={i.id}>{i.caption ?? i.id.slice(0, 8)}</option>)}
                    </select>
                  )}
                </li>
              )
            })}
          </ol>
        </section>
      ))}
    </div>
  )
}
