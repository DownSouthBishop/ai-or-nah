import { animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform } from 'framer-motion'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AnswerButtons, type Answer } from './game'

// Swipe physics from the spec (Prompt 2, "SWIPE CARD BEHAVIOR").
const COMMIT_PX = 110
const COMMIT_VELOCITY = 600
const FULL_CONFIDENCE_PX = 160
const TAP_CONFIDENCE = 60
const FLY_MS = 220

type Variant = 'ai-nah' | 'scam-legit'

const SIDES: Record<Variant, { left: Answer; right: Answer; leftStamp: string; rightStamp: string; leftColor: string; rightColor: string }> = {
  'ai-nah': { left: 'real', right: 'ai', leftStamp: 'NAH', rightStamp: 'AI', leftColor: 'var(--nah)', rightColor: 'var(--ai)' },
  'scam-legit': { left: 'legit', right: 'scam', leftStamp: 'LEGIT', rightStamp: 'SCAM', leftColor: 'var(--text)', rightColor: 'var(--text)' },
}

const confidenceFor = (x: number) => Math.round(Math.min(100, (Math.abs(x) / FULL_CONFIDENCE_PX) * 100))
const bandIndex = (c: number) => (c < 35 ? 0 : c < 75 ? 1 : 2)

export function SwipeDeck({
  variant,
  question,
  hint,
  nudge,
  disabled,
  onCommit,
  children,
}: {
  variant: Variant
  question: string
  hint?: string
  nudge?: boolean
  disabled?: boolean
  onCommit: (answer: Answer, confidence: number) => void
  children: ReactNode
}) {
  const side = SIDES[variant]
  const reduce = useReducedMotion()
  const x = useMotionValue(0)
  const rotate = useTransform(x, (v) => Math.max(-8, Math.min(8, v / 25)))
  const leftOn = useTransform(x, (v) => (v < 0 ? 1 : 0))
  const rightOn = useTransform(x, (v) => (v > 0 ? 1 : 0))
  const leftStamp = useTransform(x, (v) => (v < 0 ? Math.min(1, -v / 120) : 0))
  const rightStamp = useTransform(x, (v) => (v > 0 ? Math.min(1, v / 120) : 0))
  const meterWidth = useTransform(x, (v) => `${confidenceFor(v)}%`)
  const meterColor = useTransform(x, (v) => (v < 0 ? side.leftColor : side.rightColor))

  const [band, setBand] = useState<number | null>(null)
  const [dragging, setDragging] = useState(false)
  const [touched, setTouched] = useState(false)
  const committed = useRef(false)

  useMotionValueEvent(x, 'change', (v) => {
    const b = v === 0 ? null : bandIndex(confidenceFor(v))
    setBand((prev) => (prev === b ? prev : b))
  })

  const commit = useCallback(
    (answer: Answer, confidence: number) => {
      if (committed.current || disabled) return
      committed.current = true
      const target = answer === side.left ? -600 : 600
      if (reduce) {
        onCommit(answer, confidence)
        return
      }
      animate(x, target, { duration: FLY_MS / 1000, ease: 'easeIn' }).then(() => onCommit(answer, confidence))
    },
    [disabled, onCommit, reduce, side.left, x],
  )

  // Arrow keys answer (button-tap confidence).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, dialog')) return
      if (e.key === 'ArrowLeft') commit(side.left, TAP_CONFIDENCE)
      if (e.key === 'ArrowRight') commit(side.right, TAP_CONFIDENCE)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [commit, side.left, side.right])

  // First-card hint: nudge 24px left and right every 1.4s until the first drag.
  useEffect(() => {
    if (!nudge || touched || reduce) return
    const controls = animate(x, [0, -24, 24, 0], { duration: 1.4, repeat: Infinity, ease: 'easeInOut' })
    return () => {
      controls.stop()
      x.set(0)
    }
  }, [nudge, touched, reduce, x])

  return (
    <>
      <div className="relative flex flex-1 flex-col">
        <motion.div
          drag={disabled ? false : 'x'}
          dragSnapToOrigin={false}
          style={{ x, rotate }}
          onDragStart={() => {
            setTouched(true)
            setDragging(true)
          }}
          onDragEnd={(_, info) => {
            setDragging(false)
            const v = x.get()
            if (Math.abs(info.offset.x) > COMMIT_PX || Math.abs(info.velocity.x) > COMMIT_VELOCITY) {
              commit(v < 0 ? side.left : side.right, confidenceFor(v))
            } else {
              animate(x, 0, { type: 'spring', stiffness: 400, damping: 30 })
            }
          }}
          className="relative flex flex-1 cursor-grab touch-pan-y flex-col rounded-[28px] active:cursor-grabbing"
        >
          {children}
          <motion.span aria-hidden style={{ opacity: leftOn, boxShadow: `0 0 0 3px ${side.leftColor}` }}
            className="pointer-events-none absolute inset-0 rounded-[28px]" />
          <motion.span aria-hidden style={{ opacity: rightOn, boxShadow: `0 0 0 3px ${side.rightColor}` }}
            className="pointer-events-none absolute inset-0 rounded-[28px]" />
          <Stamp opacity={leftStamp} color={side.leftColor} label={side.leftStamp} />
          <Stamp opacity={rightStamp} color={side.rightColor} label={side.rightStamp} />
        </motion.div>
      </div>

      <div className={`flex flex-col gap-2 transition-opacity ${dragging || band !== null ? 'opacity-100' : 'opacity-0'}`} aria-hidden>
        <div className="flex justify-between text-[13px]">
          {['Guessing', 'Pretty sure', 'Certain'].map((l, i) => (
            <span key={l} className={band === i ? 'text-text' : 'text-muted'}>{l}</span>
          ))}
        </div>
        <div className="h-2 overflow-hidden rounded bg-surface-2">
          <motion.div className="h-full rounded" style={{ width: meterWidth, backgroundColor: meterColor }} />
        </div>
      </div>

      <h1 className="text-center font-display text-[34px] leading-[1.05] font-extrabold tracking-[-1px]">{question}</h1>
      <AnswerButtons variant={variant} disabled={disabled} onAnswer={(a) => commit(a, TAP_CONFIDENCE)} />
      {hint && <p className="text-center text-[13px] text-muted">{hint}</p>}
    </>
  )
}

function Stamp({ opacity, color, label }: { opacity: ReturnType<typeof useTransform<number, number>>; color: string; label: string }) {
  return (
    <motion.span
      aria-hidden
      style={{ opacity, color, borderColor: color }}
      className="pointer-events-none absolute top-5 right-5 rotate-[8deg] rounded-xl border-[3px] px-3.5 py-1.5 font-display text-[22px] font-extrabold"
    >
      {label}
    </motion.span>
  )
}
