import { useEffect, useState, type HTMLAttributes, type ReactNode } from 'react'
import { NavLink } from 'react-router'
import { GroupsIcon, LearnIcon, PlayIcon, YouIcon } from './icons'

export type Theme = 'ink' | 'hard' | 'paper'

// Every screen root: flex column, gap 16, padding 28/20/24, themed via data-theme.
export function Screen({ theme = 'ink', className = '', children, ...rest }: { theme?: Theme; className?: string; children: ReactNode } & HTMLAttributes<HTMLElement>) {
  return (
    <main id="main" tabIndex={-1} data-theme={theme} {...rest} className={`anim-page flex flex-1 flex-col gap-4 bg-bg px-5 pt-7 pb-6 text-text outline-none ${className}`}>
      {children}
    </main>
  )
}

export function useToast(initial = ''): [string, (msg: string) => void] {
  const [toast, setToast] = useState(initial)
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 3500)
    return () => clearTimeout(t)
  }, [toast])
  return [toast, setToast]
}

export function Toast({ message }: { message: string }) {
  return (
    <div role="status" aria-live="polite"
      className={`fixed bottom-28 left-1/2 z-10 -translate-x-1/2 rounded-full bg-text px-4 py-2.5 text-sm font-semibold text-bg transition-opacity ${message ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
      {message}
    </div>
  )
}

export function Pill({ className = '', children }: { className?: string; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full text-[0.8125rem] font-semibold ${className}`}>{children}</span>
}

export function Card({ hero = false, className = '', children }: { hero?: boolean; className?: string; children: ReactNode }) {
  return <div className={`bg-surface ${hero ? 'rounded-[28px]' : 'rounded-[20px]'} ${className}`}>{children}</div>
}

const TABS = [
  { to: '/home', label: 'Play', Icon: PlayIcon },
  { to: '/groups', label: 'Groups', Icon: GroupsIcon },
  { to: '/learn', label: 'Learn', Icon: LearnIcon },
  { to: '/you', label: 'You', Icon: YouIcon },
]

export function TabBar() {
  return (
    <nav aria-label="Main" className="mt-auto grid grid-cols-4 gap-1 rounded-[28px] bg-surface p-2">
      {TABS.map(({ to, label, Icon }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            `flex h-14 flex-col items-center justify-center gap-0.5 rounded-[20px] text-[0.6875rem] font-semibold ${
              isActive ? 'bg-text text-bg' : 'text-muted'
            }`
          }
        >
          <Icon />
          {label}
        </NavLink>
      ))}
    </nav>
  )
}
