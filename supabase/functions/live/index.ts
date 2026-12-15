// live: host mode ("Scam Night") and the Party Pack modes. One host screen shows the items;
// phones in the room vote. Each caller gets only their own view: the host sees the item and the
// names, phones see the question and their own status. Correct answers, tells and standings are
// computed from revealed items only, so nothing ahead of the reveal ever leaves the server.
import { admin, HttpError, must, playerId, serve, signedUrls, z } from '../_shared/http.ts'
import { cleanName, eliminate, TEAM_NAMES, type Vote } from '../_shared/party.ts'

const MIX = { text: 3, voice: 3, photo: 2 } as const // scams first, like the daily
const VALID: Record<string, readonly string[]> = { ai_or_real: ['ai', 'real'], scam_or_legit: ['scam', 'legit'] }
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no 0/O or 1/I: read off a TV across a room
const MAX_AGE_MS = 12 * 3600_000 // a session can be joined or played for 12 hours
const Id = z.string().uuid()
const Input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('create'), mode: z.enum(['classic', 'elimination', 'teams']).default('classic'), teams: z.number().int().min(2).max(4).default(2) }),
  z.object({ action: z.literal('join'), code: z.string().regex(/^[A-Za-z0-9]{6}$/), nickname: z.string().max(40).optional() }),
  z.object({ action: z.literal('state'), id: Id }),
  z.object({ action: z.literal('vote'), id: Id, answer: z.enum(['ai', 'real', 'scam', 'legit']) }),
  // phase+position the host saw, so a double press or two remotes never skip an item
  z.object({ action: z.literal('advance'), id: Id, phase: z.enum(['lobby', 'question', 'reveal']), position: z.number().int().min(0) }),
  z.object({ action: z.literal('hide'), id: Id, player_id: Id }),
])

type Session = { id: string; code: string; host_id: string; item_ids: string[]; position: number; phase: string; created_at: string; mode: string; teams: number | null }
type Member = { player_id: string; nickname: string | null; team: number | null; hidden: boolean; joined_at: string }

function shuffle<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]]
  }
  return a
}


async function load(id: string): Promise<Session> {
  const s = must(await admin.from('live_sessions').select('*').eq('id', id).maybeSingle())
  if (!s) throw new HttpError(404, 'session_not_found')
  return s as Session
}

const expired = (s: Session) => Date.now() - Date.parse(s.created_at) > MAX_AGE_MS
const displayName = (m: Member, i: number) => (!m.hidden && m.nickname) || `Player ${i + 1}`

serve(Input, async (input, req) => {
  const uid = await playerId(req)

  if (input.action === 'create') {
    const p = must(await admin.from('players').select('plus_until, host_until').eq('id', uid).single())
    const now = Date.now()
    const admin_ = !!must(await admin.from('user_roles').select('role').eq('user_id', uid).eq('role', 'admin').maybeSingle())
    const pass = admin_ || (!!p.host_until && Date.parse(p.host_until) > now) // the kit includes every mode
    const plus = !!p.plus_until && Date.parse(p.plus_until) > now // Plus hosts classic Scam Night
    if (!(pass || (plus && input.mode === 'classic'))) {
      // Otherwise it costs one game night (Party Pack).
      const { data: used, error } = await admin.rpc('use_party_credit', { p_player: uid })
      if (error) throw error
      if (!used) throw new HttpError(403, input.mode === 'classic' ? 'host_pass_required' : 'game_night_required')
    }
    const picked: string[] = []
    for (const [type, n] of Object.entries(MIX)) {
      const rows = must(await admin.from('items').select('id').eq('status', 'live').eq('type', type))
      picked.push(...shuffle(rows.map((r) => r.id)).slice(0, n))
    }
    if (!picked.length) throw new HttpError(409, 'no_items')
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => CODE_CHARS[b % CODE_CHARS.length]).join('')
      const ins = await admin.from('live_sessions').insert({
        code, host_id: uid, item_ids: shuffle(picked), mode: input.mode, teams: input.mode === 'teams' ? input.teams : null,
      }).select('id, code').single()
      if (!ins.error) return ins.data
      if (ins.error.code !== '23505') throw ins.error // 23505: code taken, try another
    }
    throw new HttpError(500, 'no_code')
  }

  if (input.action === 'join') {
    const s = must(await admin.from('live_sessions').select('*').eq('code', input.code.toUpperCase()).maybeSingle()) as Session | null
    if (!s || expired(s) || s.phase === 'done') throw new HttpError(404, 'session_not_found')
    if (s.host_id !== uid) {
      const existing = must(await admin.from('live_players').select('player_id').eq('session_id', s.id).eq('player_id', uid).maybeSingle())
      if (!existing) {
        // Teams fill in turn (1, 2, 1, 2...) so they stay even as people arrive.
        const count = (await admin.from('live_players').select('player_id', { count: 'exact', head: true }).eq('session_id', s.id)).count ?? 0
        const ins = await admin.from('live_players').insert({
          session_id: s.id, player_id: uid, nickname: cleanName(input.nickname), team: s.teams ? (count % s.teams) + 1 : null,
        })
        if (ins.error && ins.error.code !== '23505') throw ins.error
      }
    }
    return { id: s.id }
  }

  const s = await load(input.id)
  const members = must(await admin.from('live_players').select('player_id, nickname, team, hidden, joined_at')
    .eq('session_id', s.id).order('joined_at')) as Member[]
  const role = s.host_id === uid ? 'host' : members.some((m) => m.player_id === uid) ? 'player' : null
  if (!role) throw new HttpError(403, 'not_in_session')
  const itemId = s.item_ids[s.position]

  if (input.action === 'vote') {
    if (role !== 'player') throw new HttpError(403, 'host_does_not_vote')
    if (s.phase !== 'question' || expired(s)) throw new HttpError(409, 'not_open')
    const item = must(await admin.from('items').select('question').eq('id', itemId).single())
    if (!VALID[item.question].includes(input.answer)) throw new HttpError(400, 'answer_does_not_fit_question')
    const ins = await admin.from('live_votes').insert({ session_id: s.id, player_id: uid, position: s.position, answer: input.answer })
    if (ins.error && ins.error.code !== '23505') throw ins.error // 23505: already voted, first answer stands
    return { ok: true }
  }

  if (input.action === 'hide') {
    if (role !== 'host') throw new HttpError(403, 'host_only')
    must(await admin.from('live_players').update({ hidden: true }).eq('session_id', s.id).eq('player_id', input.player_id))
    return { ok: true }
  }

  if (input.action === 'advance') {
    if (role !== 'host') throw new HttpError(403, 'host_only')
    if (input.phase === s.phase && input.position === s.position) {
      const last = s.position >= s.item_ids.length - 1
      const next = s.phase === 'lobby' ? { phase: 'question', position: 0 }
        : s.phase === 'question' ? { phase: 'reveal', position: s.position }
        : last ? { phase: 'done', position: s.position } : { phase: 'question', position: s.position + 1 }
      // Conditional update: a second press for the same step changes nothing.
      must(await admin.from('live_sessions').update(next).eq('id', s.id).eq('phase', s.phase).eq('position', s.position))
    }
    return { ok: true }
  }

  // ── state ──
  const out: Record<string, unknown> = {
    id: s.id, code: s.code, phase: s.phase, position: s.position, total: s.item_ids.length, players: members.length,
    role, mode: s.mode, teams: s.teams,
  }
  const names = new Map(members.map((m, i) => [m.player_id, displayName(m, i)]))
  if (role === 'host') {
    out.roster = members.map((m, i) => ({ player_id: m.player_id, name: displayName(m, i), team: m.team, hidden: m.hidden }))
  } else {
    const me = members.find((m) => m.player_id === uid)!
    out.me = { name: names.get(uid), team: me.team }
  }

  // Items revealed so far: their answers are the only ones used for scores and standings.
  const revealed = s.phase === 'done' ? s.item_ids.length : s.phase === 'reveal' ? s.position + 1 : s.phase === 'question' ? s.position : 0
  const votes = must(await admin.from('live_votes').select('player_id, position, answer').eq('session_id', s.id)) as Vote[]
  const revealedIds = s.item_ids.slice(0, revealed)
  const answers = revealedIds.length
    ? must(await admin.from('item_answers').select('item_id, correct_answer').in('item_id', revealedIds)) : []
  const byItem = new Map(answers.map((a) => [a.item_id, a.correct_answer as string]))
  const correct = revealedIds.map((iid) => byItem.get(iid))

  if (s.phase === 'question' || s.phase === 'reveal') {
    const item = must(await admin.from('items')
      .select('id, type, question, caption, text_body, media_path, peaks, duration_ms, transcript, alt_text, tells(name, explanation, action_text)')
      .eq('id', itemId).single())
    const here = votes.filter((v) => v.position === s.position)
    out.question = { type: item.type, question: item.question }
    out.answered = here.length
    if (role === 'host') {
      const urls = await signedUrls([item.media_path])
      out.item = {
        id: item.id, type: item.type, question: item.question, position: s.position + 1, caption: item.caption,
        text_body: item.text_body, media_url: item.media_path ? urls.get(item.media_path) ?? null : null,
        peaks: item.peaks, duration_ms: item.duration_ms,
      }
    } else {
      out.my_answer = here.find((v) => v.player_id === uid)?.answer ?? null
    }
    if (s.phase === 'reveal') {
      const split: Record<string, number> = {}
      for (const v of here) split[v.answer] = (split[v.answer] ?? 0) + 1
      out.reveal = {
        correct_answer: correct[s.position], split, transcript: item.transcript, alt_text: item.alt_text,
        tell: item.tells as unknown as { name: string; explanation: string; action_text: string } | null,
      }
    }
  }

  if (s.mode === 'elimination') {
    const { alive, outAt } = eliminate(members.map((m) => m.player_id), votes, correct, revealed)
    const lastPos = revealed - 1
    out.standing = {
      alive: alive.size,
      out_now: s.phase === 'reveal' ? members.filter((m) => outAt.get(m.player_id) === lastPos).map((m) => names.get(m.player_id)) : [],
      // Names of those still in: shown on the big screen at the end, and while there are few left.
      alive_names: s.phase === 'done' || alive.size <= 12 ? members.filter((m) => alive.has(m.player_id)).map((m) => names.get(m.player_id)) : null,
    }
    if (role === 'player') (out.me as Record<string, unknown>).alive = alive.has(uid)
  }

  if (s.mode === 'teams' && s.teams) {
    out.standing = {
      teams: Array.from({ length: s.teams }, (_, i) => {
        const team = members.filter((m) => m.team === i + 1).map((m) => m.player_id)
        const theirs = votes.filter((v) => v.position < revealed && team.includes(v.player_id))
        const right = theirs.filter((v) => v.answer === correct[v.position]).length
        return { team: i + 1, name: TEAM_NAMES[i], members: team.length, right, pct: theirs.length ? Math.round((right / theirs.length) * 100) : null }
      }),
    }
  }

  if (s.phase === 'done') {
    const right = votes.filter((v) => correct[v.position] === v.answer)
    out.room = { votes: votes.length, correct_pct: votes.length ? Math.round((right.length / votes.length) * 100) : null }
    if (role === 'player') out.mine = { right: right.filter((v) => v.player_id === uid).length, total: s.item_ids.length }
  }
  return out
})
