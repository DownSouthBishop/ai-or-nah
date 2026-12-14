import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { reduceMotion } from '../lib/feedback'
import { AnswerButtons, type Answer } from './game'

export type InputKind = 'drag' | 'tap' | 'key'

// Swipe physics from the spec (Prompt 2, "SWIPE CARD BEHAVIOR").
// Native pointer events + CSS transforms: no animation library in the first-load bundle.
const COMMIT_PX = 110
const COMMIT_VELOCITY = 600 // px/s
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
  onCommit: (answer: Answer, confidence: number, input: InputKind) => void
  children: ReactNode
}) {
  const side = SIDES[variant]
  const card = useRef<HTMLDivElement>(null)
  const leftRing = useRef<HTMLSpanElement>(null)
  const rightRing = useRef<HTMLSpanElement>(null)
  const leftStamp = useRef<HTMLSpanElement>(null)
  const rightStamp = useRef<HTMLSpanElement>(null)
  const meter = useRef<HTMLDivElement>(null)
  const drag = useRef<{ startX: number; lastX: number; lastT: number; v: number } | null>(null)
  const committed = useRef(false)
  const [band, setBand] = useState<number | null>(null)
  const [touched, setTouched] = useState(false)

  // Paint one frame of the drag straight to the DOM: no React render per pointer move.
  const paint = useCallback((x: number) => {
    const rot = Math.max(-8, Math.min(8, x / 25))
    if (card.current) card.current.style.transform = `translateX(${x}px) rotate(${rot}deg)`
    leftRing.current?.style.setProperty('opacity', x < 0 ? '1' : '0')
    rightRing.current?.style.setProperty('opacity', x > 0 ? '1' : '0')
    leftStamp.current?.style.setProperty('opacity', String(x < 0 ? Math.min(1, -x / 120) : 0))
    rightStamp.current?.style.setProperty('opacity', String(x > 0 ? Math.min(1, x / 120) : 0))
    if (meter.current) {
      meter.current.style.width = `${confidenceFor(x)}%`
      meter.current.style.backgroundColor = x < 0 ? side.leftColor : side.rightColor
    }
    const b = x === 0 ? null : bandIndex(confidenceFor(x))
    setBand((prev) => (prev === b ? prev : b))
  }, [side.leftColor, side.rightColor])

  const animateTo = (x: number, ms: number, ease: string) => {
    if (card.current) card.current.style.transition = `transform ${ms}ms ${ease}`
    paint(x)
  }

  const commit = useCallback((answer: Answer, confidence: number, input: InputKind) => {
    if (committed.current || disabled) return
    committed.current = true
    setTouched(true)
    if (reduceMotion()) return onCommit(answer, confidence, input)
    animateTo(answer === side.left ? -600 : 600, FLY_MS, 'ease-in')
    setTimeout(() => onCommit(answer, confidence, input), FLY_MS)
  }, [disabled, onCommit, side.left]) // eslint-disable-line react-hooks/exhaustive-deps -- animateTo is stable in effect

  // Arrow keys answer (button-tap confidence).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, dialog')) return
      if (e.key === 'ArrowLeft') commit(side.left, TAP_CONFIDENCE, 'key')
      if (e.key === 'ArrowRight') commit(side.right, TAP_CONFIDENCE, 'key')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [commit, side.left, side.right])

  const onPointerDown = (e: React.PointerEvent) => {
    if (disabled || committed.current || e.button !== 0) return
    // Buttons inside the card (play/pause) keep their own clicks.
    if (e.target instanceof HTMLElement && e.target.closest('button')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setTouched(true)
    if (card.current) card.current.style.transition = 'none'
    drag.current = { startX: e.clientX, lastX: e.clientX, lastT: e.timeStamp, v: 0 }
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    const dt = e.timeStamp - d.lastT
    if (dt > 0) d.v = ((e.clientX - d.lastX) / dt) * 1000
    d.lastX = e.clientX
    d.lastT = e.timeStamp
    paint(e.clientX - d.startX)
  }

  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    drag.current = null
    const x = e.clientX - d.startX
    if (Math.abs(x) > COMMIT_PX || Math.abs(d.v) > COMMIT_VELOCITY) {
      commit((x || d.v) < 0 ? side.left : side.right, confidenceFor(x), 'drag')
    } else {
      animateTo(0, 200, 'cubic-bezier(.2,.8,.2,1)')
    }
  }

  const showNudge = nudge && !touched

  return (
    <>
      <div className="anim-card relative flex flex-1 flex-col">
        <div
          ref={card}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className={`relative flex flex-1 cursor-grab touch-pan-y flex-col rounded-[28px] select-none active:cursor-grabbing ${showNudge ? 'anim-nudge' : ''}`}
        >
          {children}
          <span ref={leftRing} aria-hidden style={{ opacity: 0, boxShadow: `0 0 0 3px ${side.leftColor}` }}
            className="pointer-events-none absolute inset-0 rounded-[28px]" />
          <span ref={rightRing} aria-hidden style={{ opacity: 0, boxShadow: `0 0 0 3px ${side.rightColor}` }}
            className="pointer-events-none absolute inset-0 rounded-[28px]" />
          <Stamp el={leftStamp} color={side.leftColor} label={side.leftStamp} />
          <Stamp el={rightStamp} color={side.rightColor} label={side.rightStamp} />
        </div>
      </div>

      <div className={`flex flex-col gap-2 transition-opacity ${band !== null ? 'opacity-100' : 'opacity-0'}`} aria-hidden>
        <div className="flex justify-between text-[0.8125rem]">
          {['Guessing', 'Pretty sure', 'Certain'].map((l, i) => (
            <span key={l} className={band === i ? 'text-text' : 'text-muted'}>{l}</span>
          ))}
        </div>
        <div className="h-2 overflow-hidden rounded bg-surface-2">
          <div ref={meter} className="h-full w-0 rounded" />
        </div>
      </div>

      <h1 className="text-center font-display text-[2.125rem] leading-[1.05] font-extrabold tracking-[-1px]">{question}</h1>
      <AnswerButtons variant={variant} disabled={disabled} onAnswer={(a) => commit(a, TAP_CONFIDENCE, 'tap')} />
      {hint && <p className="text-center text-[0.8125rem] text-muted">{hint}</p>}
    </>
  )
}

function Stamp({ el, color, label }: { el: React.RefObject<HTMLSpanElement | null>; color: string; label: string }) {
  return (
    <span
      ref={el}
      aria-hidden
      style={{ opacity: 0, color, borderColor: color }}
      className="pointer-events-none absolute top-5 right-5 rotate-[8deg] rounded-xl border-[3px] px-3.5 py-1.5 font-display text-[1.375rem] font-extrabold"
    >
      {label}
    </span>
  )
}
