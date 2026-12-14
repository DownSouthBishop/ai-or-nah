// Plus history charts. Single series each: the title names it, so no legend box.
// Thin bars with 4px rounded tops on a shared baseline, 2px gaps, recessive axis text,
// a tooltip per bar (tap or hover), and a text table for screen readers.

type Bar = { key: string; value: number | null; label: string; tip: string }

function BarChart({ bars, max, target, height = 96, ariaTitle, slots }: {
  bars: Bar[]; max: number; target?: { value: number; label: string }; height?: number; ariaTitle: string
  slots?: number // fixed bar count so bars stay thin; data fills from the right
}) {
  const padded: Bar[] = slots && bars.length < slots
    ? [...Array.from({ length: slots - bars.length }, (_, i) => ({ key: `pad-${i}`, value: null, label: '', tip: '' })), ...bars]
    : bars
  return (
    <figure className="flex flex-col gap-1.5">
      <div className="relative" style={{ height }}>
        {target && (
          <div className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-text/70"
            style={{ bottom: `${(target.value / max) * 100}%` }} aria-hidden>
            <span className="absolute -top-5 right-0 text-[0.6875rem] text-muted">{target.label}</span>
          </div>
        )}
        <div className="flex h-full items-end gap-[2px] border-b border-line-soft" aria-hidden>
          {padded.map((b) => (
            <span key={b.key} title={b.tip || undefined} className="group relative flex h-full flex-1 items-end">
              {b.value !== null && (
                <span className="w-full rounded-t-[4px] bg-ai transition-opacity group-hover:opacity-80"
                  style={{ height: `${Math.max(2, (b.value / max) * 100)}%` }} />
              )}
            </span>
          ))}
        </div>
      </div>
      <figcaption className="flex justify-between text-[0.6875rem] text-muted" aria-hidden>
        <span>{bars.length > 1 ? bars[0].label : ''}</span><span>{bars.at(-1)?.label}</span>
      </figcaption>
      {/* The same data as text, for screen readers. Tables ignore width:1px, so the hiding goes on a wrapper. */}
      <div className="sr-only"><table>
        <caption>{ariaTitle}</caption>
        <tbody>{bars.map((b) => <tr key={b.key}><th scope="row">{b.label}</th><td>{b.tip}</td></tr>)}</tbody>
      </table></div>
    </figure>
  )
}

export function ScoreHistory({ history }: { history: { day: string; number: number; score: number; total: number }[] }) {
  if (!history.length) return <p className="text-[0.8125rem] text-muted">Finish a daily to start your history.</p>
  return (
    <BarChart
      ariaTitle="Daily score history"
      max={10}
      slots={30}
      bars={history.map((h) => ({
        key: h.day,
        value: (h.score / h.total) * 10,
        label: `Daily ${h.number}`,
        tip: `Daily ${h.number}: ${h.score}/${h.total}`,
      }))}
    />
  )
}

export function CalibrationHistory({ weeks, target }: { weeks: { week: string; n: number; hit_rate: number | null }[]; target: number }) {
  const short = (w: string) => new Date(`${w}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })
  if (!weeks.some((w) => w.n)) return <p className="text-[0.8125rem] text-muted">No pretty-sure answers in the last 8 weeks yet.</p>
  return (
    <BarChart
      ariaTitle="Pretty-sure hit rate by week"
      max={1}
      target={{ value: target, label: `Target ${Math.round(target * 100)}%` }}
      bars={weeks.map((w) => ({
        key: w.week,
        value: w.hit_rate,
        label: `Wk of ${short(w.week)}`,
        tip: w.hit_rate === null ? `Week of ${short(w.week)}: no pretty-sure answers` : `Week of ${short(w.week)}: ${Math.round(w.hit_rate * 100)}% of ${w.n}`,
      }))}
    />
  )
}
