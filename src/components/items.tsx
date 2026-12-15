import { useEffect, useRef, useState } from 'react'
import type { RoundItem } from '../lib/api'
import { PauseIcon, PlayIcon } from './icons'

// ponytail: fallback bars derived from the item id, for items uploaded without peaks.
function barsFor(id: string, n = 24): number[] {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return Array.from({ length: n }, (_, i) => {
    h = (h * 1103515245 + 12345) >>> 0
    const edge = Math.min(i, n - 1 - i) < 2 ? 0.25 : 1
    return (0.2 + ((h >>> 8) % 100) / 125) * edge
  })
}

// Real peaks from the item (stored at upload) when present; decorative bars otherwise.
export function Waveform({ id, peaks, progress = 0, marker }: { id: string; peaks?: number[] | null; progress?: number; marker?: number }) {
  const bars = peaks?.length ? peaks.filter((_, i) => i % Math.ceil(peaks.length / 32) === 0) : barsFor(id)
  return (
    <svg viewBox={`0 0 ${bars.length * 14} 80`} className="h-20 w-full" aria-hidden="true">
      {bars.map((b, i) => {
        const h = Math.max(4, b * 70)
        return (
          <line key={i} x1={i * 14 + 7} x2={i * 14 + 7} y1={40 - h / 2} y2={40 + h / 2}
            stroke="var(--ai)" strokeWidth={5} strokeLinecap="round"
            opacity={progress > 0 && i / bars.length > progress ? 0.45 : 1} />
        )
      })}
      {marker !== undefined && (
        <line x1={marker * bars.length * 14} x2={marker * bars.length * 14} y1={0} y2={80} stroke="var(--text)" strokeWidth={3} />
      )}
    </svg>
  )
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

function VoicePlayer({ item }: { item: RoundItem }) {
  const audio = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [t, setT] = useState(0)
  const [dur, setDur] = useState((item.duration_ms ?? 0) / 1000)

  // Space plays or pauses (spec, Prompt 7 keyboard map).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ' || !audio.current || (e.target instanceof HTMLElement && e.target.closest('button, input, textarea'))) return
      e.preventDefault()
      if (audio.current.paused) audio.current.play()
      else audio.current.pause()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      <Waveform id={item.id} peaks={item.peaks} progress={dur ? t / dur : 0} />
      <div className="flex items-center gap-4">
        <button
          type="button"
          aria-label={playing ? 'Pause voicemail' : 'Play voicemail'}
          disabled={!item.media_url}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => (audio.current?.paused ? audio.current.play() : audio.current?.pause())}
          className="flex size-14 shrink-0 items-center justify-center rounded-full bg-text text-bg disabled:opacity-40"
        >
          {playing ? <PauseIcon /> : <PlayIcon />}
        </button>
        <span className="text-[0.9375rem] font-medium">{fmt(t)}</span>
        <span data-solo-hint className="ml-auto w-20 text-right text-[0.8125rem] text-muted">Headphones help</span>
      </div>
      {item.media_url && (
        <audio
          ref={audio}
          src={item.media_url}
          preload="metadata"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onTimeUpdate={(e) => setT(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => setDur(e.currentTarget.duration)}
        />
      )}
    </>
  )
}

const QUESTION: Record<string, string> = {
  'photo:ai_or_real': 'Real photo, or AI?',
  'voice:ai_or_real': 'Real voice, or AI clone?',
  'text:ai_or_real': 'Real person, or AI?',
}
export const questionFor = (i: RoundItem) => (i.question === 'scam_or_legit' ? 'Scam, or legit?' : QUESTION[`${i.type}:ai_or_real`])

// The card body for each item type. Photo alt text never hints at the answer.
export function ItemBody({ item }: { item: RoundItem }) {
  if (item.type === 'photo') {
    return (
      <div className="relative flex flex-1 items-center justify-center overflow-hidden rounded-[28px] bg-surface-2">
        {item.media_url
          ? <img src={item.media_url} alt="Photo item" draggable={false} className="absolute inset-0 size-full object-cover" fetchPriority="high" />
          : <span className="text-muted">Photo item</span>}
        <span className="absolute top-4 left-4 rounded-full bg-bg px-3 py-1.5 text-xs font-semibold tracking-[1px] uppercase">Photo</span>
        {item.caption && (
          <span className="absolute bottom-4 left-4 rounded-full bg-bg px-3.5 py-2 text-sm font-medium">{item.caption}</span>
        )}
      </div>
    )
  }
  if (item.type === 'voice') {
    return (
      <div className="flex flex-1 flex-col justify-center gap-[18px] rounded-[28px] bg-surface px-5 py-6">
        <span className="caps">{item.caption ?? 'Voice clip'}</span>
        <VoicePlayer item={item} />
        <p data-solo-hint className="text-[0.8125rem] text-muted">The transcript appears after you answer.</p>
      </div>
    )
  }
  return (
    <div className="flex flex-1 flex-col justify-center gap-4 rounded-[28px] bg-surface px-5 py-6">
      <span className="caps">{item.caption ?? 'A message'}</span>
      <p className="rounded-[20px_20px_20px_8px] bg-surface-2 px-[18px] py-4 text-lg leading-[1.45]">{item.text_body}</p>
    </div>
  )
}
