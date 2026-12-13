import type { SVGProps } from 'react'

// Inline stroke icons: 2.2-2.6px, round caps and joins (spec, Prompt 0).
function Icon({ size = 22, children, ...rest }: SVGProps<SVGSVGElement> & { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  )
}

type P = SVGProps<SVGSVGElement> & { size?: number }

export const ChevronLeft = (p: P) => <Icon {...p}><path d="M15 6l-6 6 6 6" /></Icon>
export const ChevronRight = (p: P) => <Icon {...p}><path d="M9 6l6 6-6 6" /></Icon>
export const PlayIcon = (p: P) => <Icon {...p}><path d="M7 5l12 7-12 7z" /></Icon>
export const PauseIcon = (p: P) => <Icon {...p}><path d="M8 5v14M16 5v14" /></Icon>
export const FlagIcon = (p: P) => <Icon {...p}><path d="M6 21V4h11l-2 4 2 4H6" /></Icon>
export const GroupsIcon = (p: P) => (
  <Icon {...p}>
    <circle cx="9" cy="8" r="3" />
    <circle cx="16.5" cy="8.5" r="2.5" />
    <path d="M3.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5M14.5 14.2c3 0 5.5 1.8 5.5 4.8" />
  </Icon>
)
export const LearnIcon = (p: P) => (
  <Icon {...p}>
    <path d="M3 9l9-4 9 4-9 4z" />
    <path d="M7 11v4c0 1.7 2.2 3 5 3s5-1.3 5-3v-4" />
  </Icon>
)
export const YouIcon = (p: P) => (
  <Icon {...p}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 20c0-4 3.6-6 8-6s8 2 8 6" />
  </Icon>
)
