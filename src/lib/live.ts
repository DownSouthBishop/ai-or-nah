// Host mode ("Scam Night") client: calls to the `live` function and the realtime ping.
import { useCallback, useEffect, useState } from 'react'
import type { Answer } from '../components/game'
import { ApiError, ensureSession, supabase, type ItemType, type Question, type RoundItem } from './api'

export type LivePhase = 'lobby' | 'question' | 'reveal' | 'done'
export type LiveMode = 'classic' | 'elimination' | 'teams'
export type TeamScore = { team: number; name: string; members: number; right: number; pct: number | null }
export interface LiveState {
  id: string
  code: string
  phase: LivePhase
  position: number
  total: number
  players: number
  role: 'host' | 'player'
  mode: LiveMode
  teams: number | null
  roster?: { player_id: string; name: string; team: number | null; hidden: boolean }[] // host only
  me?: { name: string; team: number | null; alive?: boolean } // phones only
  standing?: { alive?: number; out_now?: string[]; alive_names?: string[] | null; teams?: TeamScore[] }
  question?: { type: ItemType; question: Question }
  answered?: number
  item?: RoundItem // host only
  my_answer?: Answer | null // phones only
  reveal?: {
    correct_answer: Answer
    split: Partial<Record<Answer, number>>
    transcript: string | null
    alt_text: string | null
    tell: { name: string; explanation: string; action_text: string } | null
  }
  room?: { votes: number; correct_pct: number | null }
  mine?: { right: number; total: number }
}

async function live<T>(body: object): Promise<T> {
  await ensureSession()
  const { data, error } = await supabase.functions.invoke('live', { body })
  if (error) {
    const res = (error as { context?: Response }).context
    const payload = res ? await res.json().catch(() => ({})) : {}
    throw new ApiError(payload.error ?? 'network_error', res?.status ?? 0, payload)
  }
  return data as T
}

export const liveApi = {
  create: (mode: LiveMode = 'classic', teams = 2) => live<{ id: string; code: string }>({ action: 'create', mode, teams }),
  join: (code: string, nickname?: string) => live<{ id: string }>({ action: 'join', code, nickname }),
  hide: (id: string, player_id: string) => live<{ ok: true }>({ action: 'hide', id, player_id }),
  state: (id: string) => live<LiveState>({ action: 'state', id }),
  vote: (id: string, answer: Answer) => live<{ ok: true }>({ action: 'vote', id, answer }),
  advance: (s: LiveState) => live<{ ok: true }>({ action: 'advance', id: s.id, phase: s.phase, position: s.position }),
}

// Current state of a session, refetched whenever the database pings its private channel.
// A slow poll backs up the channel (a dropped socket on a phone must not freeze the room);
// the host also polls faster during a question to keep the "answered" count moving.
export function useLiveState(id: string | undefined) {
  const [state, setState] = useState<LiveState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const refresh = useCallback(() => {
    if (!id) return
    liveApi.state(id).then((s) => { setState(s); setError(null) }, (e) => setError(e instanceof ApiError ? e.code : 'network_error'))
  }, [id])

  useEffect(() => {
    if (!id) return
    let alive = true
    let channel: ReturnType<typeof supabase.channel> | null = null
    refresh()
    // Private channel: realtime must carry the player's token, so hand it the session first.
    void ensureSession().then(() => supabase.realtime.setAuth()).then(() => {
      if (!alive) return
      channel = supabase.channel(`live:${id}`, { config: { private: true } })
        .on('broadcast', { event: 'changed' }, () => refresh())
        .subscribe()
    })
    const t = setInterval(() => { if (document.visibilityState === 'visible') refresh() }, 5000)
    return () => {
      alive = false
      clearInterval(t)
      if (channel) void supabase.removeChannel(channel)
    }
  }, [id, refresh])

  // Host: refresh the answered count every 2s while a question is open.
  useEffect(() => {
    if (state?.role !== 'host' || state.phase !== 'question') return
    const t = setInterval(refresh, 2000)
    return () => clearInterval(t)
  }, [state?.role, state?.phase, refresh])

  return { state, error, refresh }
}

export const ANSWER_LABEL: Record<Answer, string> = { ai: 'AI', real: 'Real', scam: 'Scam', legit: 'Legit' }
// Team colours on the big screen and phones (Blue, Orange, Green, Purple).
export const TEAM_COLOR = ['#6E9BFF', '#FF9650', '#3FB27F', '#A57CFF']

export const answersFor = (q: Question): [Answer, Answer] => (q === 'scam_or_legit' ? ['scam', 'legit'] : ['ai', 'real'])
