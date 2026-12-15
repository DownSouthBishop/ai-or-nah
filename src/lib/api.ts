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
export type RoundKind = 'first' | 'daily' | 'practice' | 'friend' | 'revisit' | 'parents'

export interface RoundItem {
  id: string
  type: ItemType
  question: Question
  position: number
  media_url: string | null
  text_body: string | null
  caption: string | null
  duration_ms: number | null
  peaks: number[] | null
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
  alt_text: string | null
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
  kind: RoundKind | 'parents'
  opponent: { name: string; score: number; total: number } | null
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
  getHome: () => rpc<Home>('get_home'),
  getProfile: () => call<Profile>('get_profile', {}),
  getLearn: () => call<Learn>('get_learn', {}),
  getGroups: (dailyId: string) => rpc<Group[]>('get_groups', { p_daily_id: dailyId }),
  getBoard: (groupId: string | 'friends', dailyId: string) =>
    groupId === 'friends'
      ? rpc<BoardRow[]>('get_friends_board', { p_daily_id: dailyId })
      : rpc<BoardRow[]>('get_leaderboard', { p_group_id: groupId, p_daily_id: dailyId }),
  joinGroup: (code: string) => rpc<string>('join_group', { p_code: code }),
  createGroup: async (name: string) => (await rpc<{ id: string; code: string }[]>('create_group', { p_name: name }))[0],
  getHardState: () => rpc<{ cracked: number[]; failed_today: Record<string, number> }>('get_hard_state'),
  hardChat: (level: number, message: string) =>
    call<{ reply: string; success: boolean; attempts_left: number }>('hard_mode_chat', { level, message }),
  createCheckout: (kind: 'plus' | 'party' = 'plus') => call<{ url: string }>('create_checkout', { kind }),
  account: <T = { plus_until?: string | null; url?: string; deleted?: boolean }>(action: 'restore' | 'delete' | 'portal') =>
    call<T>('account', { action }),
  getSettings: async () => {
    await ensureSession()
    const { data: u } = await supabase.auth.getUser()
    const { data, error } = await supabase.from('players')
      .select('age_confirmed, share_data_opt_in, reminder_on, sound_on, haptics_on, reduce_motion, plus_until')
      .eq('id', u.user!.id).single()
    if (error) throw error
    return data as Settings
  },
  updateSettings: async (patch: Partial<Omit<Settings, 'plus_until'>>) => {
    await ensureSession()
    const { data: u } = await supabase.auth.getUser()
    const { error } = await supabase.from('players').update(patch).eq('id', u.user!.id)
    if (error) throw error
  },
  // The player's own rows, exactly as RLS lets them read them.
  exportData: async () => {
    await ensureSession()
    const { data: u } = await supabase.auth.getUser()
    const id = u.user!.id
    const [player, sessions, swipes, stats, tells, reports] = await Promise.all([
      supabase.from('players').select('*').eq('id', id).single(),
      supabase.from('sessions').select('*').eq('player_id', id),
      supabase.from('swipes').select('*').eq('player_id', id),
      supabase.from('player_stats').select('*').eq('player_id', id),
      supabase.from('tells_learned').select('*').eq('player_id', id),
      supabase.from('reports').select('*').eq('player_id', id),
    ])
    return { exported_at: new Date().toISOString(), player: player.data, sessions: sessions.data, swipes: swipes.data,
      player_stats: stats.data, tells_learned: tells.data, reports: reports.data }
  },
  // Public: no sign-in, so a link preview or a signed-out friend can read it.
  getShare: async (token: string) => {
    const { data, error } = await supabase.functions.invoke('get_share', { body: { token } })
    if (error) {
      // Only a real 404 (or a malformed token, 400) means the link is gone; anything else is worth a retry.
      const status = (error as { context?: Response }).context?.status ?? 0
      throw status === 404 || status === 400 ? new ApiError('share_not_found', 404) : new ApiError('network', status)
    }
    return data as SharedRound
  },
}

async function rpc<T>(fn: string, args?: object): Promise<T> {
  await ensureSession()
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new ApiError(error.message, 400)
  return data as T
}

export interface Settings {
  age_confirmed: boolean
  share_data_opt_in: boolean
  reminder_on: boolean
  sound_on: boolean
  haptics_on: boolean
  reduce_motion: boolean
  plus_until: string | null
}

export const PLUS_PRICE = import.meta.env.VITE_PLUS_PRICE ?? '$3.99'

export interface SharedRound { sharer_name: string; score: number; total: number; daily_id: string | null; daily_number: number | null }
export interface Group { id: string; name: string; code: string; rank: number | null; of: number | null }
export interface BoardRow { rank: number; handle: string; score: number; is_me: boolean }

export interface Profile {
  handle: string
  display_name: string | null
  streak: number
  best_streak: number
  plus: boolean
  dailies: number
  accuracy: number | null
  by_type: { type: ItemType; answered: number; pct: number | null }[]
  rank: RankInfo
  history: { day: string; number: number; score: number; total: number }[] | null // Plus only
}

export interface Learn {
  tells: ({ id: string; name: string; learned: false } | { id: string; name: string; learned: true; explanation: string; action_text: string; met: string[] })[]
  calibration: { n: number; hit_rate: number | null; target: number }
  calibration_history: { week: string; n: number; hit_rate: number | null }[] | null // Plus only
  revisit: number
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
// After that a different device zone is only offered (returned here), never applied silently,
// so travelling cannot break a streak. Declining is remembered per zone on this device.
export async function syncTimezone(): Promise<string | null> {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  const { data } = await supabase.auth.getUser()
  if (!data.user || !tz) return null
  const { data: p } = await supabase.from('players').select('tz').eq('id', data.user.id).single()
  if (!p || p.tz === tz) return null
  if (p.tz === 'UTC') {
    await supabase.from('players').update({ tz }).eq('id', data.user.id).eq('tz', 'UTC')
    return null
  }
  try { if (localStorage.getItem('aon_tz_declined') === tz) return null } catch { /* storage blocked */ }
  return tz
}

export async function setTimezone(tz: string) {
  const { data } = await supabase.auth.getUser()
  if (!data.user) return
  const { error } = await supabase.from('players').update({ tz }).eq('id', data.user.id)
  if (error) throw error
}

export function declineTimezone(tz: string) {
  try { localStorage.setItem('aon_tz_declined', tz) } catch { /* storage blocked */ }
}

// "Pacific Time" for America/Los_Angeles; falls back to the city name.
export function zoneName(tz: string) {
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longGeneric' }).formatToParts().find((x) => x.type === 'timeZoneName')!.value
  } catch {
    return tz.split('/').pop()!.replace(/_/g, ' ')
  }
}

// Attach an email to the anonymous account; progress stays because it is the same user.
export async function linkEmail(email: string) {
  await ensureSession()
  const { error } = await supabase.auth.updateUser({ email }, { emailRedirectTo: `${location.origin}/home` })
  if (error) throw error
}

// Sign in on another device with the email added earlier. Existing accounts only: shouldCreateUser
// is off, so a typo cannot quietly start a new account. Whatever was played anonymously on this
// device before signing in stays with that anonymous account (accepted: sign in first).
export async function sendSignInCode(email: string) {
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: `${location.origin}/home` } })
  if (error) throw error
}

export async function verifySignInCode(email: string, token: string) {
  const { error } = await supabase.auth.verifyOtp({ email, token, type: 'email' })
  if (error) throw error
}

export async function sendReport(item_id: string, reason: 'broken' | 'unfair' | 'unsafe' | 'other') {
  await ensureSession()
  const { data } = await supabase.auth.getUser()
  const { error } = await supabase.from('reports').insert({ item_id, reason, player_id: data.user!.id })
  if (error) throw error
}
