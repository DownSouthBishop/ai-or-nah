import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { CalibrationHistory } from '../components/charts'
import { Screen, TabBar, Toast, useToast } from '../components/layout'
import { api, type Learn as LearnData } from '../lib/api'

type LearnedTell = Extract<LearnData['tells'][number], { learned: true }>

export default function Learn() {
  const state = useLocation().state as { toast?: string } | null
  const [data, setData] = useState<LearnData | null>(null)
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState<LearnedTell | null>(null)
  const [toast] = useToast(state?.toast ?? '')
  const sheet = useRef<HTMLDialogElement>(null)

  useEffect(() => { api.getLearn().then(setData).catch(() => setFailed(true)) }, [])
  useEffect(() => { if (open) sheet.current?.showModal() }, [open])

  if (failed) {
    return (
      <Screen>
        <h1 className="font-display text-[2.125rem] leading-none font-extrabold">Learn</h1>
        <p className="text-muted">Could not load your tells. Check your connection.</p>
        <TabBar />
      </Screen>
    )
  }

  const learned = data?.tells.filter((t) => t.learned).length ?? 0
  const cal = data?.calibration
  const hitPct = cal?.hit_rate != null ? Math.round(cal.hit_rate * 100) : null

  return (
    <Screen>
      <h1 className="font-display text-[2.125rem] leading-none font-extrabold tracking-[-1px]">Learn</h1>

      <section className="flex flex-col gap-3 rounded-[28px] bg-surface p-5" aria-labelledby="tells-title">
        <div className="flex items-baseline justify-between">
          <h2 id="tells-title" className="font-display text-xl font-bold">Tells you know</h2>
          {data && <span className="font-display text-xl font-extrabold text-ai">{learned} of {data.tells.length}</span>}
        </div>
        {!data ? (
          <div className="h-28 animate-pulse rounded-2xl bg-surface-2" />
        ) : data.tells.length === 0 ? (
          <p className="text-[0.9375rem] text-muted">No tells have passed testing yet.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {[...data.tells].sort((a, b) => Number(b.learned) - Number(a.learned)).map((t) => (
              <li key={t.id}>
                {t.learned ? (
                  <button type="button" onClick={() => setOpen(t)}
                    className="min-h-9 rounded-full bg-ai px-3 py-2 text-[0.8125rem] font-semibold text-bg">{t.name}</button>
                ) : (
                  <span className="inline-flex min-h-9 items-center rounded-full border border-dashed border-line px-3 py-2 text-[0.8125rem] font-semibold text-muted">
                    {t.name}<span className="sr-only"> (not learned yet)</span>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-muted">A tell appears here only after it passes our tests, so we never teach a clue that does not hold.</p>
      </section>

      <section className="flex flex-col gap-2.5 rounded-[20px] bg-surface px-5 py-4" aria-labelledby="cal-title">
        <h2 id="cal-title" className="caps">Your calibration</h2>
        {hitPct === null ? (
          <p className="text-base font-medium">Answer a few more to see this.</p>
        ) : (
          <>
            <p className="text-base font-medium">When you say pretty sure, you are right {hitPct}% of the time.</p>
            <div className="relative h-2.5 rounded-full bg-surface-2" role="img"
              aria-label={`Your hit rate ${hitPct}%, target ${Math.round(cal!.target * 100)}%`}>
              <div className="h-full rounded-full bg-nah" style={{ width: `${hitPct}%` }} />
              <span className="absolute -top-1 h-[18px] w-[3px] rounded bg-text" style={{ left: `${cal!.target * 100}%` }} />
            </div>
            <div className="flex justify-between text-xs text-muted">
              <span>Your hit rate</span><span>Where sure should land: {Math.round(cal!.target * 100)}%</span>
            </div>
          </>
        )}
      </section>

      {data && (
        <section className="flex flex-col gap-3 rounded-[20px] bg-surface px-5 py-4" aria-labelledby="cal-history">
          <h2 id="cal-history" className="caps">Calibration over time</h2>
          {data.calibration_history
            ? <CalibrationHistory weeks={data.calibration_history} target={data.calibration.target} />
            : <p className="text-[0.8125rem] text-muted">Your week-by-week hit rate comes with <Link to="/you/plus" className="text-text underline">Plus</Link>.</p>}
        </section>
      )}

      {!!data?.revisit && (
        <section className="flex items-center gap-4 rounded-[20px] bg-surface px-5 py-4">
          <div className="flex flex-1 flex-col gap-1">
            <h2 className="font-display text-[1.0625rem] font-bold">{data.revisit} to revisit</h2>
            <p className="text-[0.8125rem] text-muted">Types you missed three days ago, as fresh items.</p>
          </div>
          <Link to="/play/revisit" className="flex h-12 items-center rounded-2xl bg-text px-5 font-display text-[0.9375rem] font-extrabold text-bg">Revisit</Link>
        </section>
      )}

      <dialog ref={sheet} onClose={() => setOpen(null)} aria-labelledby="tell-title"
        className="mx-auto mt-auto mb-0 w-full max-w-[430px] rounded-t-[28px] bg-surface p-5 text-text backdrop:bg-black/60">
        {open && (
          <div className="flex flex-col gap-3">
            <p className="caps">The tell</p>
            <h2 id="tell-title" className="font-display text-[1.625rem] font-extrabold">{open.name}</h2>
            <p className="text-lg leading-[1.3] font-semibold">{open.explanation}</p>
            <div className="rounded-[20px] bg-bg px-4 py-3.5">
              <p className="caps !text-ai">Do this</p>
              <p className="text-[0.9375rem]">{open.action_text}</p>
            </div>
            {open.met.length > 0 && <p className="text-[0.8125rem] text-muted">You met it in: {open.met.join(', ')}.</p>}
            <form method="dialog"><button className="h-12 w-full rounded-2xl border border-line font-semibold">Close</button></form>
          </div>
        )}
      </dialog>

      <TabBar />
      <Toast message={toast} />
    </Screen>
  )
}
