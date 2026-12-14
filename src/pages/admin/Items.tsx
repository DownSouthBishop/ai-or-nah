import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Answer } from '../../components/game'
import { ItemBody, questionFor } from '../../components/items'
import { RevealView } from '../../components/reveal'
import { SwipeDeck } from '../../components/swipe'
import { supabase, type RoundItem } from '../../lib/api'
import { btnGhost, btnPrimary, input } from './AdminLayout'
import { blurDerivative, cleanAudio, cleanPhoto, MAX_PHOTO_BYTES, MAX_VOICE_SECONDS, PHOTO_TYPES, VOICE_TYPES } from './media'

const PROV = ['source', 'generator', 'verified_by', 'license', 'consent', 'created_on'] as const
const SAFETY = [
  'No real private person\'s face or voice without their consent',
  'No graphic, hateful or self-harm content',
  'No real brands, phone numbers, or likeness of a public figure',
]
const STATUSES = ['draft', 'review', 'live', 'retired'] as const

type Row = {
  id: string; type: 'photo' | 'voice' | 'text'; question: 'ai_or_real' | 'scam_or_legit'; caption: string | null
  status: (typeof STATUSES)[number]; difficulty: number; is_gold: boolean; burned: boolean; tell_id: string | null
  created_at: string; item_stats: { votes: number; fooled_pct: number; avg_confidence: number } | null
  tells: { name: string } | null
}
type Tell = { id: string; name: string; verified: boolean; explanation: string; action_text: string }

type Draft = {
  id: string; isNew: boolean; type: Row['type']; question: Row['question']; caption: string; text_body: string
  transcript: string; alt_text: string; tell_id: string; difficulty: number; is_gold: boolean
  annotation: { x_pct?: number; y_pct?: number; t_ms?: number; phrases?: string[] } | null
  provenance: Record<(typeof PROV)[number], string>; safety: boolean[]; correct_answer: string
  media_path: string | null; media_blur_path: string | null; peaks: number[] | null; duration_ms: number | null
  status: Row['status']; created_by: string | null; reviewed_by: string | null
}

const blank = (): Draft => ({
  id: crypto.randomUUID(), isNew: true, type: 'photo', question: 'ai_or_real', caption: '', text_body: '', transcript: '',
  alt_text: '', tell_id: '', difficulty: 2, is_gold: false, annotation: null,
  provenance: Object.fromEntries(PROV.map((k) => [k, ''])) as Draft['provenance'], safety: [false, false, false],
  correct_answer: '', media_path: null, media_blur_path: null, peaks: null, duration_ms: null, status: 'draft',
  created_by: null, reviewed_by: null,
})

export default function Items() {
  const [rows, setRows] = useState<Row[]>([])
  const [tells, setTells] = useState<Tell[]>([])
  const [filter, setFilter] = useState({ type: '', status: '', tell: '', gold: '', difficulty: '' })
  const [draft, setDraft] = useState<Draft | null>(null)
  const [me, setMe] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [{ data: items }, { data: t }, { data: u }] = await Promise.all([
      supabase.from('items').select('id, type, question, caption, status, difficulty, is_gold, burned, tell_id, created_at, item_stats(votes, fooled_pct, avg_confidence), tells(name)').order('created_at', { ascending: false }),
      supabase.from('tells').select('id, name, verified, explanation, action_text').order('name'),
      supabase.auth.getUser(),
    ])
    setRows((items ?? []) as unknown as Row[])
    setTells(t ?? [])
    setMe(u.user?.id ?? null)
  }, [])
  useEffect(() => { load() }, [load])

  const shown = useMemo(() => rows.filter((r) =>
    (!filter.type || r.type === filter.type) && (!filter.status || r.status === filter.status) &&
    (!filter.tell || r.tell_id === filter.tell) && (!filter.gold || String(r.is_gold) === filter.gold) &&
    (!filter.difficulty || String(r.difficulty) === filter.difficulty)), [rows, filter])

  const open = async (id: string) => {
    const [{ data: i }, { data: a }] = await Promise.all([
      supabase.from('items').select('*').eq('id', id).single(),
      supabase.from('item_answers').select('correct_answer').eq('item_id', id).maybeSingle(),
    ])
    if (!i) return
    setDraft({
      id: i.id, isNew: false, type: i.type, question: i.question, caption: i.caption ?? '', text_body: i.text_body ?? '',
      transcript: i.transcript ?? '', alt_text: i.alt_text ?? '', tell_id: i.tell_id ?? '', difficulty: i.difficulty,
      is_gold: i.is_gold, annotation: i.tell_annotation, provenance: { ...blank().provenance, ...i.provenance },
      safety: [i.safety_checked, i.safety_checked, i.safety_checked], correct_answer: a?.correct_answer ?? '',
      media_path: i.media_path, media_blur_path: i.media_blur_path, peaks: i.peaks, duration_ms: i.duration_ms,
      status: i.status, created_by: i.created_by, reviewed_by: i.reviewed_by,
    })
  }

  // /admin/items#<id> (from Moderation) opens that item directly.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { const id = location.hash.slice(1); if (/^[0-9a-f-]{36}$/.test(id)) open(id) }, [])

  if (draft) return <Editor draft={draft} setDraft={setDraft} tells={tells} me={me} onDone={() => { setDraft(null); load() }} />

  const sel = (key: keyof typeof filter, opts: [string, string][]) => (
    <select aria-label={key} value={filter[key]} onChange={(e) => setFilter({ ...filter, [key]: e.target.value })} className={input}>
      <option value="">All {key}</option>
      {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-extrabold">Items</h1>
        <button type="button" className={btnPrimary} onClick={() => setDraft(blank())}>New item</button>
      </div>
      <div className="flex flex-wrap gap-2">
        {sel('type', [['photo', 'Photo'], ['voice', 'Voice'], ['text', 'Text']])}
        {sel('status', STATUSES.map((s) => [s, s]))}
        {sel('tell', tells.map((t) => [t.id, t.name]))}
        {sel('gold', [['true', 'Gold'], ['false', 'Not gold']])}
        {sel('difficulty', ['1', '2', '3', '4', '5'].map((d) => [d, `Difficulty ${d}`]))}
      </div>
      <table className="w-full border-collapse text-left">
        <thead className="text-xs text-muted uppercase">
          <tr>{['Caption', 'Type', 'Tell', 'Diff', 'Gold', 'Votes', 'Fooled', 'Avg conf', 'Status'].map((h) => <th key={h} className="border-b border-surface-2 p-2">{h}</th>)}</tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.id} onClick={() => open(r.id)} className="cursor-pointer hover:bg-surface">
              <td className="p-2">{r.caption ?? <em className="text-muted">untitled</em>}</td>
              <td className="p-2">{r.type}{r.question === 'scam_or_legit' ? ' · scam?' : ''}</td>
              <td className="p-2">{r.tells?.name ?? '–'}</td>
              <td className="p-2">{r.difficulty}</td>
              <td className="p-2">{r.is_gold ? 'Yes' : ''}</td>
              <td className="p-2">{r.item_stats?.votes ?? 0}</td>
              <td className="p-2">{r.item_stats ? `${Math.round(r.item_stats.fooled_pct)}%` : '–'}</td>
              <td className="p-2">{r.item_stats ? Math.round(r.item_stats.avg_confidence) : '–'}</td>
              <td className="p-2">{r.status}{r.burned ? ' (burned)' : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!shown.length && <p className="text-muted">No items match.</p>}
    </div>
  )
}

function Editor({ draft: d, setDraft, tells, me, onDone }: {
  draft: Draft; setDraft: (d: Draft) => void; tells: Tell[]; me: string | null; onDone: () => void
}) {
  const [preview, setPreview] = useState<string | null>(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const set = (patch: Partial<Draft>) => setDraft({ ...d, ...patch })
  const answers = d.question === 'ai_or_real' ? ['ai', 'real'] : ['scam', 'legit']

  useEffect(() => {
    if (!d.media_path) return
    supabase.storage.from('media').createSignedUrl(d.media_path, 3600).then(({ data }) => setPreview(data?.signedUrl ?? null))
  }, [d.media_path])

  const tell = tells.find((t) => t.id === d.tell_id)
  // Every reason Publish is blocked, listed instead of a silent disabled button.
  const missing = [
    ...PROV.filter((k) => !d.provenance[k].trim()).map((k) => `provenance: ${k}`),
    ...(d.safety.every(Boolean) ? [] : ['safety checklist']),
    ...(!tell ? ['a tell'] : !tell.verified ? ['a verified tell'] : []),
    ...(!d.correct_answer ? ['the correct answer'] : []),
    ...(d.type !== 'text' && !d.media_path ? ['media'] : []),
    ...(d.type === 'voice' && !d.transcript.trim() ? ['transcript'] : []),
    ...(d.type === 'text' && !d.text_body.trim() ? ['message text'] : []),
    ...(d.created_by && d.created_by === me ? ['a second admin (you created this item)'] : []),
  ]

  const upload = async (file: File) => {
    setMsg('')
    if (d.type === 'photo') {
      if (!PHOTO_TYPES.includes(file.type)) return setMsg('Photos must be JPG, PNG or WebP.')
      if (file.size > MAX_PHOTO_BYTES) return setMsg('Photos must be 5 MB or less.')
    } else if (d.type === 'voice') {
      if (!VOICE_TYPES.includes(file.type)) return setMsg('Voice must be MP3 or WAV.')
    }
    setBusy(true)
    try {
      // Only re-encoded, metadata-free media is uploaded: the original file never leaves the browser.
      const store = async (path: string, blob: Blob) => {
        const { error } = await supabase.storage.from('media').upload(path, blob, { upsert: true, contentType: blob.type })
        if (error) throw error
      }
      const patch: Partial<Draft> = {}
      if (d.type === 'photo') {
        patch.media_path = `items/${d.id}/media.webp`
        patch.media_blur_path = `items/${d.id}/blur.webp`
        await store(patch.media_path, await cleanPhoto(file))
        await store(patch.media_blur_path, await blurDerivative(file))
      } else {
        const { blob, peaks, durationMs } = await cleanAudio(file)
        if (durationMs > MAX_VOICE_SECONDS * 1000) throw new Error('Voice clips must be 60 seconds or less.')
        patch.media_path = `items/${d.id}/media.wav`
        await store(patch.media_path, blob)
        Object.assign(patch, { peaks, duration_ms: durationMs })
      }
      set(patch)
      setPreview(URL.createObjectURL(file))
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Upload failed.')
    } finally {
      setBusy(false)
    }
  }

  const save = async (status: Draft['status']) => {
    setBusy(true)
    setMsg('')
    const row = {
      id: d.id, type: d.type, question: d.question, caption: d.caption || null, text_body: d.text_body || null,
      transcript: d.transcript || null, alt_text: d.alt_text || null, tell_id: d.tell_id || null, difficulty: d.difficulty,
      is_gold: d.is_gold, tell_annotation: d.annotation, provenance: d.provenance, safety_checked: d.safety.every(Boolean),
      media_path: d.media_path, media_blur_path: d.media_blur_path, peaks: d.peaks, duration_ms: d.duration_ms, status,
      ...(d.isNew ? { created_by: me } : {}),
    }
    // Order matters: save content without going live, then the answer, then the status change,
    // so the database's publish checks see the finished item.
    const firstStatus = d.isNew ? 'draft' : status === 'live' ? d.status : status
    let { error } = await supabase.from('items').upsert({ ...row, status: firstStatus })
    if (!error && d.correct_answer) ({ error } = await supabase.from('item_answers').upsert({ item_id: d.id, correct_answer: d.correct_answer }))
    if (!error) ({ error } = await supabase.from('items').update({ status, ...(status === 'live' ? { reviewed_by: me } : {}) }).eq('id', d.id))
    setBusy(false)
    if (error) return setMsg(error.message)
    onDone()
  }

  const field = (label: string, el: React.ReactNode) => <label className="flex flex-col gap-1 text-xs text-muted">{label}{el}</label>

  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <div className="flex items-center gap-3">
        <button type="button" className={btnGhost} onClick={onDone}>Back</button>
        <h1 className="font-display text-2xl font-extrabold">{d.isNew ? 'New item' : 'Edit item'}</h1>
        <span className="rounded-full bg-surface px-3 py-1 text-xs">{d.status}</span>
      </div>

      <section className="grid grid-cols-3 gap-3">
        {field('Type', <select className={input} value={d.type} disabled={!d.isNew} onChange={(e) => set({ type: e.target.value as Draft['type'], media_path: null })}>
          <option value="photo">Photo</option><option value="voice">Voice</option><option value="text">Text</option></select>)}
        {field('Question', <select className={input} value={d.question} onChange={(e) => set({ question: e.target.value as Draft['question'], correct_answer: '' })}>
          <option value="ai_or_real">AI or real</option><option value="scam_or_legit">Scam or legit</option></select>)}
        {field('Correct answer (stored apart, never sent before a swipe)', <select className={input} value={d.correct_answer} onChange={(e) => set({ correct_answer: e.target.value })}>
          <option value="">Choose</option>{answers.map((a) => <option key={a} value={a}>{a}</option>)}</select>)}
        {field('Caption', <input className={input} value={d.caption} onChange={(e) => set({ caption: e.target.value })} />)}
        {field('Difficulty', <select className={input} value={d.difficulty} onChange={(e) => set({ difficulty: Number(e.target.value) })}>
          {[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select>)}
        {field('Tell', <select className={input} value={d.tell_id} onChange={(e) => set({ tell_id: e.target.value })}>
          <option value="">Choose</option>{tells.map((t) => <option key={t.id} value={t.id}>{t.name}{t.verified ? '' : ' (unverified)'}</option>)}</select>)}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={d.is_gold} onChange={(e) => set({ is_gold: e.target.checked })} /> Gold item (answer beyond doubt)</label>
      </section>

      <section className="flex flex-col gap-3 rounded-2xl bg-surface p-4">
        <h2 className="font-bold">Content</h2>
        {d.type !== 'text' && (
          <input type="file" accept={d.type === 'photo' ? PHOTO_TYPES.join(',') : VOICE_TYPES.join(',')} disabled={busy}
            onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        )}
        {d.type === 'photo' && preview && (
          <div className="relative w-fit">
            {/* Click to place the tell marker. */}
            <img src={preview} alt="Item preview" className="max-h-80 cursor-crosshair rounded-xl" onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              set({ annotation: { x_pct: Math.round(((e.clientX - r.left) / r.width) * 100), y_pct: Math.round(((e.clientY - r.top) / r.height) * 100) } })
            }} />
            {d.annotation?.x_pct !== undefined && (
              <span className="pointer-events-none absolute size-10 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-ai"
                style={{ left: `${d.annotation.x_pct}%`, top: `${d.annotation.y_pct}%` }} />
            )}
          </div>
        )}
        {d.type === 'photo' && field('Alt text (shown only after the answer)', <input className={input} value={d.alt_text} onChange={(e) => set({ alt_text: e.target.value })} />)}
        {d.type === 'voice' && (
          <>
            {preview && <audio controls src={preview} />}
            {d.duration_ms && <p className="text-xs text-muted">{(d.duration_ms / 1000).toFixed(1)}s · {d.peaks?.length ?? 0} peaks stored</p>}
            {field('Transcript (required, shown after answering)', <textarea className={`${input} h-20 py-2`} value={d.transcript} onChange={(e) => set({ transcript: e.target.value })} />)}
            {field('Tell timestamp (ms)', <input type="number" className={input} value={d.annotation?.t_ms ?? ''} onChange={(e) => set({ annotation: { t_ms: Number(e.target.value) } })} />)}
          </>
        )}
        {d.type === 'text' && (
          <>
            {field('Message', <textarea className={`${input} h-24 py-2`} value={d.text_body} onChange={(e) => set({ text_body: e.target.value })} />)}
            {field('Tell phrases to highlight (comma separated, exact text)', <input className={input} value={d.annotation?.phrases?.join(', ') ?? ''}
              onChange={(e) => set({ annotation: { phrases: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) } })} />)}
          </>
        )}
      </section>

      <section className="grid grid-cols-3 gap-3 rounded-2xl bg-surface p-4">
        <h2 className="col-span-3 font-bold">Provenance (all six required to publish)</h2>
        {PROV.map((k) => field(k === 'generator' ? 'generator (model/tool, or "authentic capture")' : k,
          <input key={k} className={input} value={d.provenance[k]} onChange={(e) => set({ provenance: { ...d.provenance, [k]: e.target.value } })} />))}
      </section>

      <section className="flex flex-col gap-2 rounded-2xl bg-surface p-4">
        <h2 className="font-bold">Safety checklist</h2>
        {SAFETY.map((s, i) => (
          <label key={s} className="flex items-center gap-2">
            <input type="checkbox" checked={d.safety[i]} onChange={(e) => set({ safety: d.safety.map((v, j) => (j === i ? e.target.checked : v)) })} /> {s}
          </label>
        ))}
      </section>

      {msg && <p role="alert" className="text-nah">{msg}</p>}
      {missing.length > 0 && <p className="text-xs text-muted">Publish needs: {missing.join(', ')}.</p>}
      <div className="flex gap-2">
        <button type="button" className={btnGhost} disabled={busy} onClick={() => save('draft')}>Save draft</button>
        <button type="button" className={btnGhost} disabled={busy} onClick={() => save('review')}>Send to review</button>
        <button type="button" className={btnPrimary} disabled={busy || missing.length > 0} onClick={() => save('live')}>Publish</button>
        {!d.isNew && d.status === 'live' && <button type="button" className={btnGhost} disabled={busy} onClick={() => save('retired')}>Retire</button>}
        <button type="button" className={btnGhost} onClick={() => setPreviewing((p) => !p)} aria-expanded={previewing}>Preview as player</button>
      </div>
      {previewing && <PlayerPreview d={d} mediaUrl={preview} tell={tell} />}
    </div>
  )
}

// The item exactly as players get it: the real round card and reveal, fed from the editor's
// unsaved values. Nothing is written: no session, no swipe, no analytics.
function PlayerPreview({ d, mediaUrl, tell }: { d: Draft; mediaUrl: string | null; tell: Tell | undefined }) {
  const [said, setSaid] = useState<{ answer: Answer; confidence: number } | null>(null)
  const item: RoundItem = {
    id: d.id, type: d.type, question: d.question, position: 1, media_url: mediaUrl, text_body: d.text_body || null,
    caption: d.caption || null, duration_ms: d.duration_ms, peaks: d.peaks,
  }
  const correct = (d.correct_answer || (d.question === 'ai_or_real' ? 'ai' : 'scam')) as Answer
  return (
    <section aria-label="Player preview" className="flex flex-col gap-3">
      <div className="flex gap-2" role="group" aria-label="Preview phase">
        <button type="button" className={btnGhost} aria-pressed={!said} onClick={() => setSaid(null)}>Answer</button>
        <button type="button" className={btnGhost} aria-pressed={!!said} onClick={() => setSaid({ answer: correct, confidence: 80 })}>Reveal</button>
        {!d.correct_answer && <p className="self-center text-xs text-muted">No correct answer set: the reveal assumes {correct}.</p>}
      </div>
      <div data-theme="ink" className="flex h-[760px] w-[390px] flex-col gap-4 overflow-y-auto rounded-[32px] border border-line bg-bg p-5 text-text">
        {said ? (
          <RevealView preview item={item} index={0} total={10} isLast={false} busy={false} confidence={said.confidence}
            onNext={() => setSaid(null)} onToast={() => {}}
            data={{
              correct: said.answer === correct, your_answer: said.answer, correct_answer: correct,
              tell: tell ? { name: tell.name, explanation: tell.explanation, action_text: tell.action_text, annotation: d.annotation } : null,
              transcript: d.transcript || null, alt_text: d.alt_text || null, crowd: null, learned_new_tell: false, running_score: 0,
            }} />
        ) : (
          <SwipeDeck key={d.id} variant={d.question === 'scam_or_legit' ? 'scam-legit' : 'ai-nah'} question={questionFor(item)}
            onCommit={(answer, confidence) => setSaid({ answer, confidence })}>
            <ItemBody item={item} />
          </SwipeDeck>
        )}
      </div>
    </section>
  )
}
