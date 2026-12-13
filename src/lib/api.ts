import { createClient } from '@supabase/supabase-js'
import type { Answer } from '../components/game'

export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)

// Every visitor plays as an anonymous user until they choose to add an email.
let signingIn: Promise<void> | null = null
export function ensureSession(): Promise<void> {
  signingIn ??= (async () => {
    const { data } = await supabase.auth.getSession()
    if (data.session) return
    const { error } = await supabase.auth.signInAnonymously()
    if (error) throw error
  })().finally(() => { signingIn = null })
  return signingIn
}

export class ApiError extends Error {
  code: string
  status: number
  extra: Record<string, unknown>
  constructor(code: string, status: number, extra: Record<string, unknown> = {}) {
    super(code)
    this.code = code
    this.status = status
    this.extra = extra
  }
}

async function call<T>(fn: string, body: object): Promise<T> {
  await ensureSession()
  const { data, error } = await supabase.functions.invoke(fn, { body })
  if (error) {
    const res = (error as { context?: Response }).context
    const payload = res ? await res.json().catch(() => ({})) : {}
    throw new ApiError(payload.error ?? 'network_error', res?.status ?? 0, payload)
  }
  return data as T
}

// ── Contracts (docs/BACKEND.md) ──────────────────────────────────────────
export type ItemType = 'photo' | 'voice' | 'text'
export type Question = 'ai_or_real' | 'scam_or_legit'
export type RoundKind = 'first' | 'daily' | 'practice' | 'friend'

export interface RoundItem {
  id: string
  type: ItemType
  question: Question
  position: number
  media_url: string | null
  text_body: string | null
  caption: string | null
  duration_ms: number | null
}

export interface Round {
  session_id: string
  kind: RoundKind
  daily_number: number | null
  total: number
  answered: string[]
  items: RoundItem[]
}

export interface Reveal {
  correct: boolean
  your_answer: Answer
  correct_answer: Answer
  tell: {
    name: string
    explanation: string
    action_text: string
    annotation: { x_pct?: number; y_pct?: number; t_ms?: number; phrases?: string[] } | null
  } | null
  transcript: string | null
  crowd: { votes: number; pct: Partial<Record<Answer, number>> } | null
  learned_new_tell: boolean
  running_score: number
}

export interface RankInfo {
  name: string
  next_name: string | null
  progress_pct: number
  answers_needed: number | null
}

export interface Finish {
  kind: RoundKind | 'revisit' | 'parents'
  daily_number: number | null
  score: number
  total: number
  grid: boolean[]
  types: ItemType[]
  rank: RankInfo
  streak: number
  best_streak: number
  calibration: { band: string; n: number; hit_rate: number | null }
  weakest_type: ItemType | null
  tomorrow_teaser: { blur_url: string } | null
}

// One in-flight get_round per kind, so a double-mounted effect never starts two sessions.
const inflight = new Map<string, Promise<Round>>()

export const api = {
  getRound: (kind: RoundKind, opts: { token?: string; resume_session_id?: string } = {}) => {
    const key = `${kind}:${opts.token ?? ''}`
    let p = inflight.get(key)
    if (!p) {
      p = call<Round>('get_round', { kind, ...opts }).finally(() => inflight.delete(key))
      inflight.set(key, p)
    }
    return p
  },
  submitSwipe: (b: { session_id: string; item_id: string; answer: Answer; confidence: number; latency_ms: number }) =>
    call<Reveal>('submit_swipe', b),
  finishSession: (session_id: string) => call<Finish>('finish_session', { session_id }),
  createShare: (session_id: string) => call<Share>('create_share', { session_id }),
  getHome: async () => {
    await ensureSession()
    const { data, error } = await supabase.rpc('get_home')
    if (error) throw error
    return data as Home
  },
}

export interface Share {
  token: string
  url: string
  fooled: { item_id: string; fooled_pct: number; blur_url: string | null } | null
}

export interface Home {
  handle: string
  streak: number
  freezes_left: number
  today: string
  daily: { id: string; number: number; photo: number; voice: number; text: number } | null
  today_session: { id: string; finished: boolean } | null
  played_days: string[]
  group: { id: string; name: string; played: number; rank: number | null } | null
}

// The first time a player shows up, store their device time zone so "today" is their today.
// Later changes need the player to confirm (stage 7), so this only replaces the UTC default.
export async function syncTimezone() {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  const { data } = await supabase.auth.getUser()
  if (!data.user || !tz) return
  await supabase.from('players').update({ tz }).eq('id', data.user.id).eq('tz', 'UTC')
}

// Attach an email to the anonymous account; progress stays because it is the same user.
export async function linkEmail(email: string) {
  await ensureSession()
  const { error } = await supabase.auth.updateUser({ email }, { emailRedirectTo: `${location.origin}/home` })
  if (error) throw error
}

export async function sendReport(item_id: string, reason: 'broken' | 'unfair' | 'unsafe' | 'other') {
  await ensureSession()
  const { data } = await supabase.auth.getUser()
  const { error } = await supabase.from('reports').insert({ item_id, reason, player_id: data.user!.id })
  if (error) throw error
}
