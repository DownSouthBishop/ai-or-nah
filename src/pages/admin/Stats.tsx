import { useEffect, useState, type ReactNode } from 'react'
import { supabase } from '../../lib/api'
import { btnGhost, download, toCsv } from './AdminLayout'

type Stats = {
  players_per_day: { day: string; players: number }[]
  first_completion: { started: number; finished: number }
  next_day_return: { cohort: number; returned: number }
  share_rate: { finished_dailies: number; shared: number }
  invites: { links_made: number; friend_rounds_started: number; friend_rounds_finished: number }
  items: Record<'live' | 'review' | 'draft' | 'retired' | 'burned', number>
  open_reports: number
  flagged_players: number
  alerts: { id: string; kind: string; message: string; created_at: string }[]
}
type Funnels = Record<'first_session' | 'daily_to_share' | 'link_to_round' | 'day1_return', Record<string, number>>
type Cvd = { n: number; detector: number | null; crowd: number | null; combined: number | null; verdict: string | null }

const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : '–')

// Every card states how its number is computed.
function Card({ title, value, how, children }: { title: string; value?: ReactNode; how: string; children?: ReactNode }) {
  return (
    <section className="flex flex-col gap-1 rounded-2xl bg-surface p-4">
      <h2 className="text-xs font-semibold tracking-wide text-muted uppercase">{title}</h2>
      {value !== undefined && <p className="font-display text-3xl font-extrabold">{value}</p>}
      {children}
      <p className="text-xs text-muted">{how}</p>
    </section>
  )
}

export default function Stats() {
  const [s, setS] = useState<Stats | null>(null)
  const [cvd, setCvd] = useState<Cvd | null>(null)
  const [funnels, setFunnels] = useState<Funnels | null>(null)
  const [msg, setMsg] = useState('')

  const load = () => {
    supabase.rpc('admin_stats').then(({ data }) => setS(data as Stats))
    supabase.rpc('crowd_vs_detector').then(({ data }) => setCvd(data as Cvd))
    supabase.rpc('admin_funnels').then(({ data }) => setFunnels(data as Funnels))
  }
  useEffect(load, [])

  const uploadDetector = async (file: File) => {
    // CSV: item_id,detector_score (0..1, 1 = the detector says AI or scam).
    const rows = (await file.text()).trim().split(/\r?\n/).slice(1).map((l) => l.split(','))
      .filter(([id, score]) => /^[0-9a-f-]{36}$/i.test(id?.trim()) && !Number.isNaN(Number(score)))
      .map(([id, score]) => ({ item_id: id.trim(), detector_score: Math.min(1, Math.max(0, Number(score))) }))
    const { data, error } = await supabase.rpc('set_detector_scores', { p_rows: rows })
    setMsg(error ? error.message : `Stored ${data} detector scores.`)
    load()
  }

  const exportDataset = async () => {
    const { data, error } = await supabase.rpc('dataset_export')
    if (error) return setMsg(error.message)
    const date = new Date().toISOString().slice(0, 10)
    download(`ai-or-nah-dataset-${date}.csv`, toCsv(data ?? []))
    download(`ai-or-nah-data-card-${date}.md`, [
      `# AI or Nah? crowd dataset (${date})`,
      '',
      'One row per item: how a weighted crowd of players judged it, next to the ground truth and, where uploaded, an AI-detector score.',
      '',
      '## Columns',
      '- `correct_answer`: ground truth, set by the item\'s verified provenance.',
      '- `generator`: the model or tool that made the item, or "authentic capture".',
      '- `weighted_ai_share`: weighted share of votes for "ai" (or "scam" on scam-or-legit items).',
      '- `n_eff`: effective number of votes, (sum of weights)^2 / sum of squared weights.',
      '- `hard_case`: the weighted crowd put under 65% on the correct answer with n_eff >= 30, or the detector got it wrong.',
      '- `detector_score`: 0 to 1, 1 meaning the detector says AI (or scam).',
      '',
      '## How votes are weighted',
      'Weight = clamp((player accuracy on that item type - 0.5) x 2, 0.1, 1) x confidence factor (Guessing 0.5, Pretty sure 1.0, Certain 1.2). Accuracy uses first-session, daily and revisit answers only.',
      '',
      '## Who is included',
      'Only votes from players who left "Let my answers help improve detectors" on (share_data_opt_in = true). Players flagged for bot-like speed, copied answers or account farming are excluded. No names, emails or device data are in this file.',
      '',
      `Rows: ${(data ?? []).length}. Generated ${new Date().toISOString()}.`,
    ].join('\n'), 'text/markdown')
  }

  if (!s) return <p className="text-muted">Loading.</p>

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <h1 className="font-display text-2xl font-extrabold">Stats</h1>
        <button type="button" className={btnGhost} onClick={exportDataset}>Export dataset + data card</button>
        <label className={`${btnGhost} flex cursor-pointer items-center`}>Upload detector CSV
          <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => e.target.files?.[0] && uploadDetector(e.target.files[0])} />
        </label>
      </div>
      {msg && <p role="status" className="text-muted">{msg}</p>}

      <div className="grid grid-cols-3 gap-3">
        <Card title="First session completion" value={pct(s.first_completion.finished, s.first_completion.started)}
          how={`${s.first_completion.finished} finished of ${s.first_completion.started} first sessions started.`} />
        <Card title="Next-day return" value={pct(s.next_day_return.returned, s.next_day_return.cohort)}
          how={`${s.next_day_return.returned} of ${s.next_day_return.cohort} players (first session over a day ago) started a session the next calendar day.`} />
        <Card title="Share rate" value={pct(s.share_rate.shared, s.share_rate.finished_dailies)}
          how={`${s.share_rate.shared} of ${s.share_rate.finished_dailies} finished dailies created a share link.`} />
        <Card title="Invites" value={`${s.invites.links_made} → ${s.invites.friend_rounds_started} → ${s.invites.friend_rounds_finished}`}
          how="Share links made → friend rounds started → friend rounds finished." />
        <Card title="Items" value={`${s.items.live} live`}
          how={`${s.items.review} in review, ${s.items.draft} drafts, ${s.items.retired} retired (${s.items.burned} burned). Counted from items.status.`} />
        <Card title="Moderation" value={`${s.open_reports} open`} how={`Open player reports. ${s.flagged_players} players flagged (their votes carry no weight).`} />
      </div>

      {funnels && (
        <div className="grid grid-cols-4 gap-3">
          <Card title="Funnel: first session" value={pct(funnels.first_session.completed, funnels.first_session.started)}
            how={`${funnels.first_session.completed} of ${funnels.first_session.started} players with first_session_start sent first_session_complete.`} />
          <Card title="Funnel: daily to share" value={pct(funnels.daily_to_share.shared, funnels.daily_to_share.completed)}
            how={`share_sent events (${funnels.daily_to_share.shared}) per daily_complete event (${funnels.daily_to_share.completed}).`} />
          <Card title="Funnel: link to round" value={pct(funnels.link_to_round.finished, funnels.link_to_round.opened)}
            how={`friend_round_complete (${funnels.link_to_round.finished}) per share_link_open (${funnels.link_to_round.opened}).`} />
          <Card title="Day-1 return (events)" value={pct(funnels.day1_return.returned, funnels.day1_return.cohort)}
            how={`Players with app_open on a day and again the next day: ${funnels.day1_return.returned} of ${funnels.day1_return.cohort}.`} />
        </div>
      )}

      <Card title="Players per day (14 days)" how="Distinct players who started any session that day (UTC).">
        <div className="flex h-28 items-end gap-1" role="img" aria-label={s.players_per_day.map((d) => `${d.day}: ${d.players}`).join(', ')}>
          {s.players_per_day.map((d) => {
            const max = Math.max(...s.players_per_day.map((x) => x.players), 1)
            return <span key={d.day} title={`${d.day}: ${d.players}`} className="flex-1 rounded-t bg-ai" style={{ height: `${(d.players / max) * 100}%` }} />
          })}
        </div>
      </Card>

      <Card title="Crowd versus detector" how={`Hardest 20% of items by detector confidence (n = ${cvd?.n ?? 0}). Combined = average of detector probability and weighted crowd share. No verdict below 50 hard items.`}>
        {cvd && cvd.n > 0 ? (
          <div className="flex gap-6">
            <p>Detector <strong>{pct((cvd.detector ?? 0) * 100, 100)}</strong></p>
            <p>Crowd <strong>{pct((cvd.crowd ?? 0) * 100, 100)}</strong></p>
            <p>Combined <strong>{pct((cvd.combined ?? 0) * 100, 100)}</strong></p>
            <p className="font-bold">{cvd.verdict ?? 'Not enough hard items for a verdict yet.'}</p>
          </div>
        ) : <p className="text-muted">Upload detector scores to compare.</p>}
      </Card>

      {s.alerts.length > 0 && (
        <Card title="Alerts" how="Raised by the nightly scoring job.">
          {s.alerts.map((a) => <p key={a.id}><strong>{a.kind}</strong> · {a.message} · {new Date(a.created_at).toLocaleDateString()}</p>)}
        </Card>
      )}
    </div>
  )
}
