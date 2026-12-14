import { useId } from 'react'

export const RANKS = ['Easy Mark', 'Skeptic', 'Spotter', 'Sharp Eye', 'Human Lie Detector'] as const
export type Rank = (typeof RANKS)[number]

// A card split diagonally. mono: rect takes currentColor (ink on the share card, #1B1B1F in paper).
export function Logomark({ size = 28, mono = false }: { size?: number; mono?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <rect x="3" y="2" width="22" height="24" rx="6" fill={mono ? 'currentColor' : 'var(--ai)'} />
      <path d="M25 9V20A6 6 0 0 1 19 26H8Z" fill="var(--nah)" />
    </svg>
  )
}

export function Wordmark({ size = 32 }: { size?: number }) {
  return (
    <span className="flex items-center gap-2.5">
      <Logomark size={size} />
      <span className="font-display text-[1.375rem] font-extrabold tracking-[-0.5px]">AI or Nah?</span>
    </span>
  )
}

const SHIELD = 'M36 4l28 10v20c0 18-12 30-28 36C20 64 8 52 8 34V14z'

// Badge style per rank (spec, screen 12).
// Plus members get the Plus badge: a cream outline and an orange spark on the same shield.
export function RankBadge({ rank, size = 72, plus = false }: { rank: Rank; size?: number; plus?: boolean }) {
  const fill = {
    'Easy Mark': 'var(--surface-2)',
    Skeptic: 'var(--line)',
    Spotter: 'var(--text)',
    'Sharp Eye': 'var(--ai)',
    'Human Lie Detector': 'var(--ai)',
  }[rank]
  const easy = rank === 'Easy Mark'
  const clipId = useId()
  return (
    <svg width={size} height={size} viewBox="0 0 72 72" role="img" aria-label={`${rank} badge${plus ? ', Plus' : ''}`}>
      <path d={SHIELD} fill={fill} {...(plus && { stroke: 'var(--text)', strokeWidth: 3, strokeLinejoin: 'round' as const })} />
      {rank === 'Human Lie Detector' && (
        <>
          <clipPath id={clipId}>
            <path d="M64 14V72H8z" />
          </clipPath>
          <path d={SHIELD} fill="var(--nah)" clipPath={`url(#${clipId})`} />
        </>
      )}
      <circle cx="36" cy="34" r="13" fill="none" stroke={easy ? 'var(--muted)' : 'var(--bg)'} strokeWidth="5" />
      {!easy && <circle cx="36" cy="34" r="5" fill="var(--bg)" />}
      {plus && <path d="M60 4l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="var(--nah)" stroke="var(--bg)" strokeWidth="1.5" />}
    </svg>
  )
}
