// Game rules from the build spec (Prompt 1, "RULES TO IMPLEMENT EXACTLY").
// Pure functions: no Deno or network APIs, so Vitest can test them directly.

export type Band = 'Guessing' | 'Pretty sure' | 'Certain'

export function band(confidence: number): Band {
  if (confidence < 35) return 'Guessing'
  if (confidence < 75) return 'Pretty sure'
  return 'Certain'
}

export const RANKS = ['Easy Mark', 'Skeptic', 'Spotter', 'Sharp Eye', 'Human Lie Detector'] as const
export type Rank = (typeof RANKS)[number]
const FLOORS = [0, 50, 60, 70, 85] // accuracy % where each rank starts
const WINDOW = 40
const MIN_ANSWERS = 20

// `recent` = counted answers, oldest first; only the last 40 are used.
function rankIndex(recent: boolean[]): number {
  const w = recent.slice(-WINDOW)
  if (w.length < MIN_ANSWERS) return 0
  const acc = (100 * w.filter(Boolean).length) / w.length
  let r = 0
  FLOORS.forEach((f, i) => { if (acc >= f) r = i })
  return r
}

export interface RankInfo {
  name: Rank
  next_name: Rank | null
  progress_pct: number
  answers_needed: number | null
}

export function rankFor(recent: boolean[]): RankInfo {
  const w = recent.slice(-WINDOW)
  const r = rankIndex(w)
  if (r === RANKS.length - 1) {
    return { name: RANKS[r], next_name: null, progress_pct: 100, answers_needed: null }
  }
  const acc = w.length ? (100 * w.filter(Boolean).length) / w.length : 0
  const lo = FLOORS[r]
  const hi = FLOORS[r + 1]
  // Below 20 answers, progress tracks answer count toward the minimum instead.
  const progress = w.length < MIN_ANSWERS
    ? (100 * w.length) / MIN_ANSWERS
    : (100 * (acc - lo)) / (hi - lo)

  // Simulate appending correct answers to the 40-answer window until the rank rises.
  let sim = [...w]
  let needed = 0
  while (rankIndex(sim) <= r && needed < 99) {
    sim = [...sim, true].slice(-WINDOW)
    needed++
  }
  return {
    name: RANKS[r],
    next_name: RANKS[r + 1],
    progress_pct: Math.max(0, Math.min(100, Math.round(progress))),
    answers_needed: needed,
  }
}

// Dates are local YYYY-MM-DD strings in the player's time zone.
export function localDate(tz: string, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(now)
  } catch {
    return now.toISOString().slice(0, 10)
  }
}

function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000)
}

export function addDays(day: string, n: number): string {
  const d = new Date(Date.parse(day) + n * 86_400_000)
  return d.toISOString().slice(0, 10)
}

export interface StreakState {
  streak: number
  best_streak: number
  freezes_left: number
  last_daily_on: string | null
}

// Finishing a daily on `today`.
export function nextStreak(s: StreakState, today: string): StreakState & { used_freeze: boolean } {
  const gap = s.last_daily_on ? dayDiff(s.last_daily_on, today) : null
  let streak = 1
  let freezes = s.freezes_left
  let used = false
  if (gap === 0) streak = s.streak
  else if (gap === 1) streak = s.streak + 1
  else if (gap === 2 && freezes > 0) {
    streak = s.streak + 1
    freezes--
    used = true
  }
  return {
    streak,
    best_streak: Math.max(s.best_streak, streak),
    freezes_left: freezes,
    last_daily_on: today,
    used_freeze: used,
  }
}

// Free: 1 freeze a week, reset Mondays. Plus: 3 a month, reset on the 1st.
// Returns null when no reset is due.
export function freezeReset(resetOn: string | null, today: string, plus: boolean) {
  if (resetOn && today < resetOn) return null
  if (plus) {
    const [y, m] = today.split('-').map(Number)
    const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10)
    return { freezes_left: 3, freeze_reset_on: next }
  }
  const dow = new Date(Date.parse(today)).getUTCDay() // 0 = Sunday
  const untilMonday = ((8 - dow) % 7) || 7
  return { freezes_left: 1, freeze_reset_on: addDays(today, untilMonday) }
}

export const COUNTED: readonly string[] = ['first', 'daily', 'revisit']
export const BUTTON_TAP_CONFIDENCE = 60
export const CROWD_MIN_VOTES = 30
export const FREE_PRACTICE_PER_DAY = 5
