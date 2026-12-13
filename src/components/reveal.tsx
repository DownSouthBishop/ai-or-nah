import { useEffect, useRef, useState, type ReactNode } from 'react'
import { track } from '../lib/analytics'
import { playResult } from '../lib/feedback'
import { sendReport, type Reveal as RevealData, type RoundItem } from '../lib/api'
import { CrowdBar, type Answer } from './game'
import { ChevronRight, FlagIcon } from './icons'
import { Waveform } from './items'

const WORD: Record<Answer, { text: string; color: string }> = {
  ai: { text: 'AI', color: 'text-ai' },
  real: { text: 'real', color: 'text-nah' },
  scam: { text: 'a scam', color: 'text-text' },
  legit: { text: 'legit', color: 'text-text' },
}

// Short, wry, never preachy.
const OPENER: Record<'right' | 'wrong', Record<Answer, string>> = {
  right: { ai: 'Called it.', real: 'Nice catch.', scam: 'Sharp.', legit: 'Nice catch.' },
  wrong: { ai: 'Fooled.', real: 'Got you.', scam: 'Fooled.', legit: 'Got you.' },
}

const SAID: Record<Answer, { label: string; color: string }> = {
  real: { label: 'Nah', color: 'text-nah' },
  ai: { label: 'AI', color: 'text-ai' },
  scam: { label: 'Scam', color: 'text-text' },
  legit: { label: 'Legit', color: 'text-text' },
}

const BANDS = ['guessing', 'pretty sure', 'certain']
const bandOf = (c: number) => BANDS[c < 35 ? 0 : c < 75 ? 1 : 2]
const TYPE_LABEL = { photo: 'Photo', voice: 'Voice', text: 'Text' }

function Highlighted({ text, phrases }: { text: string; phrases: string[] }) {
  if (!phrases.length) return <>{text}</>
  const re = new RegExp(`(${phrases.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi')
  return (
    <>
      {text.split(re).map((part, i) =>
        phrases.some((p) => p.toLowerCase() === part.toLowerCase())
          ? <mark key={i} className="anim-highlight border-b-2 border-ai bg-transparent px-[3px] py-px text-text" style={{ animationDelay: `${200 + (i >> 1) * 120}ms` }}>{part}</mark>
          : part,
      )}
    </>
  )
}

function Evidence({ item, data }: { item: RoundItem; data: RevealData }) {
  const a = data.tell?.annotation
  if (item.type === 'photo') {
    return (
      <div className="relative h-[210px] overflow-hidden rounded-[20px] bg-surface-2">
        {item.media_url
          ? <img src={item.media_url} alt={data.alt_text ?? 'The photo you just answered'} className="size-full object-cover" />
          : <span className="flex size-full items-center justify-center text-muted">Same photo</span>}
        {a?.x_pct !== undefined && a.y_pct !== undefined && (
          <span className="absolute size-14 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-ai"
            style={{ left: `${a.x_pct}%`, top: `${a.y_pct}%` }}>
            <span className="absolute -top-3 -right-3 flex size-7 items-center justify-center rounded-full bg-ai font-display text-[15px] font-extrabold text-bg">1</span>
          </span>
        )}
      </div>
    )
  }
  if (item.type === 'voice') {
    const marker = a?.t_ms && item.duration_ms ? a.t_ms / item.duration_ms : undefined
    return (
      <div className="flex flex-col gap-3 rounded-[20px] bg-surface px-4 py-4">
        <Waveform id={item.id} peaks={item.peaks} marker={marker} />
        {data.transcript && <p className="text-[15px] leading-[1.45]">"{data.transcript}"</p>}
      </div>
    )
  }
  return (
    <div className="rounded-[20px] bg-surface px-4 py-4">
      <p className="rounded-[20px_20px_20px_8px] bg-surface-2 px-[18px] py-4 text-lg leading-[1.45]">
        <Highlighted text={item.text_body ?? ''} phrases={a?.phrases ?? []} />
      </p>
    </div>
  )
}

const REASONS = [
  ['broken', 'Broken or unclear'],
  ['unfair', 'Looks wrong or unfair'],
  ['unsafe', 'Offensive or unsafe'],
  ['other', 'Other'],
] as const

function ReportSheet({ itemId, onSent }: { itemId: string; onSent: (msg: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [reason, setReason] = useState<(typeof REASONS)[number][0]>('broken')
  const [sending, setSending] = useState(false)
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()}
        className="flex h-11 items-center gap-2 rounded-full border border-line-soft px-4 text-[13px] font-medium text-muted">
        <FlagIcon size={16} /> Report
      </button>
      {/* Native dialog: Escape closes it, focus returns to the button. */}
      <dialog ref={dialog} aria-labelledby="report-title"
        className="mx-auto mt-auto mb-0 w-full max-w-[430px] rounded-t-[28px] bg-surface p-5 text-text backdrop:bg-black/60">
        <form method="dialog" className="flex flex-col gap-4" onSubmit={async (e) => {
          e.preventDefault()
          setSending(true)
          try {
            await sendReport(itemId, reason)
            track('report_sent', { item_id: itemId, reason })
            onSent('Thanks, we will look at it.')
          } catch {
            onSent('That did not send. Try again in a moment.')
          } finally {
            setSending(false)
            dialog.current?.close()
          }
        }}>
          <h2 id="report-title" className="font-display text-[22px] font-extrabold">Report this item</h2>
          {REASONS.map(([value, label]) => (
            <label key={value} className="flex min-h-11 items-center gap-3 text-base">
              <input type="radio" name="reason" value={value} checked={reason === value}
                onChange={() => setReason(value)} className="size-5 accent-[var(--ai)]" />
              {label}
            </label>
          ))}
          <button type="submit" disabled={sending}
            className="h-14 rounded-[20px] bg-ai font-display text-xl font-extrabold text-bg disabled:opacity-50">Send</button>
        </form>
      </dialog>
    </>
  )
}

export function RevealView({
  item, data, confidence, index, total, isLast, busy, onNext, onToast,
}: {
  item: RoundItem
  data: RevealData
  confidence: number
  index: number
  total: number
  isLast: boolean
  busy: boolean
  onNext: () => void
  onToast: (msg: string) => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [skip, setSkip] = useState(false)
  useEffect(() => {
    heading.current?.focus()
    // Sure and wrong gets the 'fooled' sting; a plain miss gets the softer wrong sound.
    playResult(data.correct ? 'right' : confidence >= 35 ? 'fooled' : 'wrong')
    track('reveal_seen', { item_id: item.id, correct: data.correct })
    if (data.learned_new_tell && data.tell) track('tell_learned', { tell: data.tell.name })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- once per reveal

  const word = WORD[data.correct_answer]
  const said = SAID[data.your_answer]
  const scamQ = item.question === 'scam_or_legit'
  const [left, right]: Answer[] = scamQ ? ['legit', 'scam'] : ['real', 'ai']
  const crowd: ReactNode = data.crowd
    ? <CrowdBar leftLabel={`Said ${SAID[left].label}`} rightLabel={`Said ${SAID[right].label}`} leftPct={data.crowd.pct[left] ?? 0} />
    : <p className="text-[13px] text-muted">You are among the first to answer this one.</p>

  return (
    // Tap anywhere to jump to the final state of the reveal animation.
    <div className={`flex flex-1 flex-col gap-4 ${skip ? 'anim-skip' : ''}`} onClick={() => setSkip(true)}>
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-medium text-muted">Item {index + 1} of {total} · {TYPE_LABEL[item.type]}</span>
        <ReportSheet itemId={item.id} onSent={onToast} />
      </div>

      <div aria-live="polite" className="flex flex-col gap-2">
        <p className={`caps ${scamQ ? 'text-text' : said.color}`}>You said {said.label}, {bandOf(confidence)}</p>
        <h1 ref={heading} tabIndex={-1} className="anim-verdict font-display text-[46px] leading-none font-extrabold tracking-[-1.5px] outline-none">
          {OPENER[data.correct ? 'right' : 'wrong'][data.correct_answer]} It was <span className={word.color}>{word.text}</span>.
        </h1>
      </div>

      <Evidence item={item} data={data} />

      {data.tell && (
        <div aria-live="polite" className="flex flex-col gap-3">
          {data.learned_new_tell && (
            <span className="w-fit rounded-full bg-ai px-3 py-1.5 text-xs font-semibold text-bg">New tell learned: {data.tell.name}</span>
          )}
          <div className="flex flex-col gap-1.5">
            <p className="caps">The tell · {data.tell.name}</p>
            <p className="text-lg leading-[1.3] font-semibold">{data.tell.explanation}</p>
          </div>
          <div className="rounded-[20px] bg-surface px-4 py-3.5">
            <p className="caps !text-ai">Do this</p>
            <p className="text-[15px] leading-[1.4]">{data.tell.action_text}</p>
          </div>
        </div>
      )}

      <div className="mt-auto flex flex-col gap-4">
        {crowd}
        <button type="button" onClick={onNext} disabled={busy}
          className="flex h-[60px] items-center justify-center gap-2 rounded-[20px] bg-text font-display text-[22px] font-extrabold text-bg disabled:opacity-50">
          {isLast ? 'See my score' : 'Next'} <ChevronRight />
        </button>
      </div>
    </div>
  )
}
