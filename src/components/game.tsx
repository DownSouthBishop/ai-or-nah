import { useEffect, useState } from 'react'
import { reduceMotion } from '../lib/feedback'
import { ChevronLeft, ChevronRight } from './icons'

// Counts up from 0 over 600ms (instant when motion is reduced).
function useCountUp(target: number, ms = 600): number {
  const [n, setN] = useState(() => (reduceMotion() ? target : 0))
  useEffect(() => {
    if (reduceMotion()) return
    let raf = 0
    const start = performance.now()
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / ms)
      setN(Math.round(target * (1 - (1 - p) ** 3)))
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return n
}

export type Answer = 'ai' | 'real' | 'scam' | 'legit'

// Answers differ by label, position and outline vs fill, never hue alone.
const VARIANTS = {
  'ai-nah': [
    { answer: 'real', label: 'Nah', cls: 'border-2 border-nah text-nah' },
    { answer: 'ai', label: 'AI', cls: 'bg-ai text-bg' },
  ],
  'scam-legit': [
    { answer: 'legit', label: 'Legit', cls: 'border-2 border-text text-text' },
    { answer: 'scam', label: 'Scam', cls: 'bg-text text-bg' },
  ],
  parents: [
    { answer: 'scam', label: 'Looks like a scam', cls: 'bg-accent text-on-accent' },
    { answer: 'legit', label: 'Looks fine', cls: 'border-[3px] border-text text-text' },
  ],
} as const satisfies Record<string, readonly { answer: Answer; label: string; cls: string }[]>

export function AnswerButtons({
  variant,
  onAnswer,
  disabled,
}: {
  variant: keyof typeof VARIANTS
  onAnswer: (a: Answer) => void
  disabled?: boolean
}) {
  const parents = variant === 'parents'
  return (
    <div className={parents ? 'flex flex-col gap-3' : 'grid grid-cols-2 gap-3'}>
      {VARIANTS[variant].map((b, i) => (
        <button
          key={b.answer}
          type="button"
          disabled={disabled}
          onClick={() => onAnswer(b.answer)}
          className={`flex items-center justify-center gap-2 font-display font-extrabold disabled:opacity-50 ${
            parents ? 'h-[72px] rounded-[22px] text-2xl' : 'h-[68px] rounded-[20px] text-[1.375rem]'
          } ${b.cls}`}
        >
          {!parents && i === 0 && <ChevronLeft />}
          {b.label}
          {!parents && i === 1 && <ChevronRight />}
        </button>
      ))}
    </div>
  )
}

// current is 0-based. stretch = the 10-segment daily bar (flex 1, gap 5px).
export function ProgressDots({ total, current, stretch = false }: { total: number; current: number; stretch?: boolean }) {
  return (
    <div
      className={`flex ${stretch ? 'gap-[5px]' : 'gap-1'}`}
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={total}
      aria-valuenow={current + 1}
      aria-label={`Item ${current + 1} of ${total}`}
    >
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={`h-1.5 rounded-[3px] ${stretch ? 'flex-1' : 'w-5'} ${
            i < current ? 'bg-text' : i === current ? 'bg-ai' : 'bg-surface-2'
          }`}
        />
      ))}
    </div>
  )
}

// Only render with real crowd data; the caller shows the "among the first" line otherwise.
export function CrowdBar({ leftLabel, rightLabel, leftPct }: { leftLabel: string; rightLabel: string; leftPct: number }) {
  const left = Math.round(leftPct)
  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-between text-[0.9375rem] text-muted">
        <span>{leftLabel}: {left}%</span>
        <span>{rightLabel}: {100 - left}%</span>
      </div>
      <div className="flex h-3.5 gap-[3px]" aria-hidden="true">
        <span className="anim-grow rounded-[7px] bg-nah" style={{ flexBasis: `${left}%`, animationDelay: "350ms" }} />
        <span className="anim-grow flex-1 rounded-[7px] bg-ai" style={{ animationDelay: "350ms" }} />
      </div>
    </div>
  )
}

export function BigScore({ score, total, size = 96 }: { score: number; total: number; size?: number }) {
  const shown = useCountUp(score)
  return (
    <p className="font-display leading-[0.95] font-extrabold tracking-[-4px]" style={{ fontSize: `${size / 16}rem` }}
      aria-label={`${score} out of ${total}`}>
      {shown}<span className="text-muted">/{total}</span>
    </p>
  )
}

// Right = filled text color; wrong = 2px dashed orange outline, no fill.
// Tiles fill in answer order, 40ms apart.
export function ResultGrid({ results, labels, tile = 36, radius = 8 }: { results: boolean[]; labels?: string[]; tile?: number; radius?: number }) {
  const right = results.filter(Boolean).length
  const aria = labels
    ? results.map((r, i) => `${labels[i]} ${r ? 'right' : 'wrong'}`).join(', ')
    : `${right} right, ${results.length - right} wrong`
  return (
    <div className="flex gap-1" role="img" aria-label={aria}>
      {results.map((r, i) => (
        <span
          key={i}
          style={{ height: tile, borderRadius: radius, animationDelay: `${200 + i * 40}ms` }}
          className={`anim-tile flex flex-1 items-center justify-center text-[0.8125rem] font-semibold ${
            r ? 'bg-text text-bg' : 'border-2 border-dashed border-nah text-nah'
          }`}
        >
          {labels?.[i]}
        </span>
      ))}
    </div>
  )
}
