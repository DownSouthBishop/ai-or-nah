import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/api'
import { btnGhost, btnPrimary, input } from './AdminLayout'

type Evidence = { test_set_size?: number; accuracy_with_tell?: number; accuracy_without_tell?: number; date?: string }
type Tell = {
  id?: string; slug: string; name: string; explanation: string; action_text: string; verified: boolean
  evidence: Evidence | null; items?: { id: string; caption: string | null; status: string }[]
}

const blank: Tell = { slug: '', name: '', explanation: '', action_text: '', verified: false, evidence: null }

export default function Tells() {
  const [tells, setTells] = useState<Tell[]>([])
  const [edit, setEdit] = useState<Tell | null>(null)
  const [minGap, setMinGap] = useState(10)
  const [msg, setMsg] = useState('')

  const load = useCallback(async () => {
    const [{ data }, { data: cfg }] = await Promise.all([
      supabase.from('tells').select('*, items(id, caption, status)').order('name'),
      supabase.from('app_config').select('value').eq('key', 'tell_min_gap_pts').maybeSingle(),
    ])
    setTells((data ?? []) as Tell[])
    if (cfg) setMinGap(Number(cfg.value))
  }, [])
  useEffect(() => { load() }, [load])

  const save = async () => {
    if (!edit) return
    setMsg('')
    const { items: _items, ...row } = edit
    void _items
    const { error } = await supabase.from('tells').upsert({ ...row, slug: row.slug || row.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') })
    if (error) return setMsg(error.message) // the database explains a failed verification
    setEdit(null)
    load()
  }

  if (edit) {
    const ev = edit.evidence ?? {}
    const gap = ev.accuracy_with_tell !== undefined && ev.accuracy_without_tell !== undefined ? ev.accuracy_with_tell - ev.accuracy_without_tell : null
    const setEv = (k: keyof Evidence, v: string) => setEdit({ ...edit, evidence: { ...ev, [k]: k === 'date' ? v : v === '' ? undefined : Number(v) } })
    const field = (label: string, el: React.ReactNode) => <label className="flex flex-col gap-1 text-xs text-muted">{label}{el}</label>
    return (
      <div className="flex max-w-2xl flex-col gap-4">
        <div className="flex items-center gap-3">
          <button type="button" className={btnGhost} onClick={() => setEdit(null)}>Back</button>
          <h1 className="font-display text-2xl font-extrabold">{edit.id ? 'Edit tell' : 'New tell'}</h1>
        </div>
        {field('Name (shown on chips)', <input className={input} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />)}
        {field('Slug', <input className={input} value={edit.slug} onChange={(e) => setEdit({ ...edit, slug: e.target.value })} />)}
        {field('Explanation (the reveal)', <textarea className={`${input} h-20 py-2`} value={edit.explanation} onChange={(e) => setEdit({ ...edit, explanation: e.target.value })} />)}
        {field('Do this (action)', <textarea className={`${input} h-16 py-2`} value={edit.action_text} onChange={(e) => setEdit({ ...edit, action_text: e.target.value })} />)}
        <section className="grid grid-cols-2 gap-3 rounded-2xl bg-surface p-4">
          <h2 className="col-span-2 font-bold">Evidence (needed to verify)</h2>
          {field('Test set size', <input type="number" className={input} value={ev.test_set_size ?? ''} onChange={(e) => setEv('test_set_size', e.target.value)} />)}
          {field('Date tested', <input type="date" className={input} value={ev.date ?? ''} onChange={(e) => setEv('date', e.target.value)} />)}
          {field('Accuracy with the tell (%)', <input type="number" className={input} value={ev.accuracy_with_tell ?? ''} onChange={(e) => setEv('accuracy_with_tell', e.target.value)} />)}
          {field('Accuracy without it (%)', <input type="number" className={input} value={ev.accuracy_without_tell ?? ''} onChange={(e) => setEv('accuracy_without_tell', e.target.value)} />)}
          <p className="col-span-2 text-xs text-muted">Gap: {gap === null ? '–' : `${gap} points`} · minimum {minGap}. Items cannot go live with an unverified tell.</p>
          <label className="col-span-2 flex items-center gap-2"><input type="checkbox" checked={edit.verified} onChange={(e) => setEdit({ ...edit, verified: e.target.checked })} /> Verified</label>
        </section>
        {msg && <p role="alert" className="text-nah">{msg}</p>}
        <button type="button" className={`${btnPrimary} w-fit`} onClick={save}>Save tell</button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-extrabold">Tells</h1>
        <button type="button" className={btnPrimary} onClick={() => setEdit({ ...blank })}>New tell</button>
      </div>
      <table className="w-full border-collapse text-left">
        <thead className="text-xs text-muted uppercase">
          <tr>{['Name', 'Verified', 'Gap', 'Items using it'].map((h) => <th key={h} className="border-b border-surface-2 p-2">{h}</th>)}</tr>
        </thead>
        <tbody>
          {tells.map((t) => (
            <tr key={t.id} onClick={() => setEdit(t)} className="cursor-pointer hover:bg-surface">
              <td className="p-2 font-semibold">{t.name}</td>
              <td className="p-2">{t.verified ? 'Yes' : <span className="text-nah">No</span>}</td>
              <td className="p-2">{t.evidence?.accuracy_with_tell !== undefined && t.evidence?.accuracy_without_tell !== undefined ? `${t.evidence.accuracy_with_tell - t.evidence.accuracy_without_tell} pts` : '–'}</td>
              <td className="p-2 text-muted">{t.items?.map((i) => `${i.caption ?? 'untitled'} (${i.status})`).join(', ') || 'none'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
