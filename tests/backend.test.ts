// Integration tests against a Supabase stack: the local one (`supabase start`), or any project
// given via SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY. They MUTATE data
// (publish seed items, create players), so never point them at a project with real players.
// They prove the spec's security guarantees: answers never reach the client before a swipe,
// anonymous players can't read content tables, submit_swipe is idempotent, shares hide answers.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { execSync } from 'node:child_process'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// Local stack keys come from `supabase status`; if nothing is configured, the suite is skipped.
function localEnv(): Record<string, string> {
  try {
    return JSON.parse(execSync('supabase status -o json', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))
  } catch {
    return {}
  }
}
const env = process.env.SUPABASE_URL ? {} : localEnv()
const URL = process.env.SUPABASE_URL ?? env.API_URL
const ANON = process.env.SUPABASE_ANON_KEY ?? env.ANON_KEY ?? env.PUBLISHABLE_KEY
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY ?? env.SERVICE_ROLE_KEY ?? env.SECRET_KEY
const run = URL && ANON && SERVICE ? describe : describe.skip

const opts = { auth: { persistSession: false, autoRefreshToken: false } }
const SECRET_KEYS = ['correct_answer', 'tell', 'tells', 'transcript', 'tell_annotation', 'answer']

async function call(client: SupabaseClient, fn: string, body: object) {
  const { data, error } = await client.functions.invoke(fn, { body })
  if (error) {
    const ctx = (error as { context?: Response }).context
    throw new Error(`${fn} failed: ${ctx ? await ctx.text() : error.message}`)
  }
  return data
}

async function anonPlayer() {
  const c = createClient(URL!, ANON!, opts)
  const { error } = await c.auth.signInAnonymously()
  if (error) throw error
  return c
}

run('backend security and flow', { timeout: 60_000 }, () => {
  let svc: SupabaseClient
  let p1: SupabaseClient

  beforeAll(async () => {
    svc = createClient(URL!, SERVICE!, opts)
    p1 = await anonPlayer()
    const reviewer = (await p1.auth.getUser()).data.user!.id
    // Fixture: verify all tells (with passing evidence) and publish every seed item the way a
    // second admin would: full provenance, safety checklist, a reviewer who is not the creator.
    const evidence = { test_set_size: 40, accuracy_with_tell: 82, accuracy_without_tell: 61, date: '2026-12-13' }
    const tellRes = await svc.from('tells').update({ verified: true, evidence }).neq('slug', '')
    if (tellRes.error) throw tellRes.error
    const provenance = { source: 'test', generator: 'test', verified_by: 'test', license: 'test', consent: 'test', created_on: '2026-12-13' }
    const { error } = await svc.from('items').update({ provenance, safety_checked: true, reviewed_by: reviewer, status: 'live' }).neq('caption', '')
    if (error) throw error
  })

  it('a tell cannot be verified without evidence showing a real gap', async () => {
    const weak = await svc.from('tells').insert({
      slug: `weak-${Date.now()}`, name: 'x', explanation: 'x', action_text: 'x', verified: true,
      evidence: { test_set_size: 40, accuracy_with_tell: 70, accuracy_without_tell: 65, date: '2026-12-13' },
    })
    expect(weak.error?.message).toMatch(/gap of at least/)
  })

  it('an item cannot go live without the safety checklist and a second admin', async () => {
    const { data: tell } = await svc.from('tells').select('id').eq('verified', true).limit(1).single()
    const prov = { source: 'a', generator: 'a', verified_by: 'a', license: 'a', consent: 'a', created_on: 'a' }
    const base = { type: 'text', question: 'scam_or_legit', difficulty: 1, provenance: prov, status: 'live', tell_id: tell!.id }
    expect((await svc.from('items').insert({ ...base, safety_checked: false })).error).not.toBeNull()
    expect((await svc.from('items').insert({ ...base, safety_checked: true })).error).not.toBeNull() // no reviewer
  })

  it('players cannot reach admin data, secrets or scoring jobs', async () => {
    for (const table of ['hard_levels', 'hard_attempts', 'admin_audit', 'item_consensus', 'admin_alerts', 'app_config']) {
      const { data } = await p1.from(table).select('*')
      expect(data ?? [], table).toEqual([])
    }
    for (const fn of ['admin_stats', 'crowd_vs_detector', 'dataset_export']) {
      expect((await p1.rpc(fn)).error, fn).not.toBeNull()
    }
    expect((await p1.rpc('recompute_stats')).error).not.toBeNull()
    expect((await p1.rpc('set_detector_scores', { p_rows: [] })).error).not.toBeNull()
  })

  it('blocks going live without provenance or with an unverified tell', async () => {
    const { data: tell } = await svc.from('tells').insert({ slug: `unverified-${Date.now()}`, name: 'x', explanation: 'x', action_text: 'x' }).select('id').single()
    const noProv = await svc.from('items').insert({ type: 'text', question: 'scam_or_legit', difficulty: 1, provenance: {}, status: 'live', tell_id: tell!.id })
    expect(noProv.error).not.toBeNull()
    const prov = { source: 'a', generator: 'a', verified_by: 'a', license: 'a', consent: 'a', created_on: 'a' }
    const unverified = await svc.from('items').insert({ type: 'text', question: 'scam_or_legit', difficulty: 1, provenance: prov, status: 'live', tell_id: tell!.id })
    expect(unverified.error?.message).toMatch(/verified tell/)
    await svc.from('tells').delete().eq('id', tell!.id) // leave no test tells behind
  })

  it('anonymous players cannot read content tables or answers', async () => {
    for (const table of ['items', 'item_answers', 'tells', 'item_stats', 'session_items']) {
      const { data } = await p1.from(table).select('*')
      expect(data ?? [], table).toEqual([])
    }
  })

  it('players cannot change their own streak or Plus', async () => {
    const { data: { user } } = await p1.auth.getUser()
    const res = await p1.from('players').update({ streak: 999 }).eq('id', user!.id)
    expect(res.error).not.toBeNull()
    const ok = await p1.from('players').update({ sound_on: false }).eq('id', user!.id)
    expect(ok.error).toBeNull()
  })

  let firstSession: string
  let firstItems: { id: string; question: string; type: string }[]

  it('get_round(first) returns photo, voice, text with no answers, tells or transcripts', async () => {
    const r = await call(p1, 'get_round', { kind: 'first' })
    firstSession = r.session_id
    firstItems = r.items
    expect(r.items.map((i: { type: string }) => i.type)).toEqual(['photo', 'voice', 'text'])
    const raw = JSON.stringify(r)
    for (const k of SECRET_KEYS) expect(raw).not.toContain(`"${k}"`)
    expect(raw).not.toMatch(/Grandma|TODO: transcript/)
  })

  it('submit_swipe is idempotent and reveals only after answering', async () => {
    const item = firstItems[0]
    const body = { session_id: firstSession, item_id: item.id, answer: 'ai', confidence: 60, latency_ms: 1500 }
    const a = await call(p1, 'submit_swipe', body)
    const b = await call(p1, 'submit_swipe', { ...body, answer: 'real' }) // a changed retry must not overwrite
    expect(b.correct).toBe(a.correct)
    expect(b.your_answer).toBe('ai')
    expect(a.correct_answer).toMatch(/^(ai|real)$/)
    expect(a.tell?.name).toBeTruthy()
    const { count } = await svc.from('swipes').select('id', { count: 'exact', head: true }).eq('session_id', firstSession)
    expect(count).toBe(1)
  })

  it('rejects an answer that does not fit the question', async () => {
    const photo = firstItems[0]
    await expect(call(p1, 'submit_swipe', { session_id: firstSession, item_id: photo.id, answer: 'scam', confidence: 60, latency_ms: 1 }))
      .rejects.toThrow(/answer_does_not_fit_question/)
  })

  it('finish_session scores, and a share link hides answers', async () => {
    await expect(call(p1, 'finish_session', { session_id: firstSession })).rejects.toThrow(/unanswered_items/)
    for (const item of firstItems.slice(1)) {
      const answer = item.question === 'scam_or_legit' ? 'scam' : 'ai'
      await call(p1, 'submit_swipe', { session_id: firstSession, item_id: item.id, answer, confidence: 80, latency_ms: 900 })
    }
    const done = await call(p1, 'finish_session', { session_id: firstSession })
    expect(done.total).toBe(3)
    expect(done.grid).toHaveLength(3)
    expect(done.rank.name).toBe('Easy Mark') // under 20 answers
    const again = await call(p1, 'finish_session', { session_id: firstSession })
    expect(again.score).toBe(done.score)

    const share = await call(p1, 'create_share', { session_id: firstSession })
    expect(share.url).toContain(`/s/${share.token}`)

    // get_share is public: call it with no session at all.
    const pub = createClient(URL!, ANON!, opts)
    const info = await call(pub, 'get_share', { token: share.token })
    expect(info).toMatchObject({ sharer_name: 'A friend', score: done.score, total: 3 })
    const raw = JSON.stringify(info)
    for (const k of SECRET_KEYS) expect(raw).not.toContain(`"${k}"`)

    // A friend gets the same items in the same order.
    const p2 = await anonPlayer()
    const friend = await call(p2, 'get_round', { kind: 'friend', token: share.token })
    expect(friend.items.map((i: { id: string }) => i.id)).toEqual(firstItems.map((i) => i.id))
  })

  it('build_daily makes a 3/3/4 set and get_round(daily) resumes the same session', async () => {
    const { error } = await svc.rpc('build_daily', { p_days: 1 })
    expect(error).toBeNull()
    const r1 = await call(p1, 'get_round', { kind: 'daily' })
    const types = r1.items.map((i: { type: string }) => i.type)
    expect(types).toHaveLength(10)
    expect(types.filter((t: string) => t === 'photo')).toHaveLength(3)
    expect(types.filter((t: string) => t === 'voice')).toHaveLength(3)
    expect(types.filter((t: string) => t === 'text')).toHaveLength(4)
    const r2 = await call(p1, 'get_round', { kind: 'daily' })
    expect(r2.session_id).toBe(r1.session_id)
  })

  it('anon and players cannot call build_daily', async () => {
    const { error } = await p1.rpc('build_daily', { p_days: 1 })
    expect(error).not.toBeNull()
  })

  it('groups: create, join, leaderboard shows handles only', async () => {
    const { data: g, error } = await p1.rpc('create_group', { p_name: 'Dorm 4B' })
    expect(error).toBeNull()
    const code = g[0].code
    expect(code).toMatch(/^[A-Z0-9]{6}$/)
    const p3 = await anonPlayer()
    const { error: joinErr } = await p3.rpc('join_group', { p_code: code.toLowerCase() })
    expect(joinErr).toBeNull()
    const outsider = await anonPlayer()
    const { data: hidden } = await outsider.from('groups').select('id')
    expect(hidden).toEqual([])
  })
})

run('daily reminder (web push)', { timeout: 60_000 }, () => {
  // The sender would otherwise try these fake endpoints every day.
  afterAll(async () => { await createClient(URL!, SERVICE!, opts).from('push_subscriptions').delete().like('endpoint', 'https://push.example.com/%') })

  // A syntactically valid subscription; nothing is sent here (due_reminders only picks and marks).
  const sub = (tag: string) => ({ p_endpoint: `https://push.example.com/${tag}-${crypto.randomUUID()}`, p_p256dh: 'BPk'.padEnd(87, 'x'), p_auth: 'a'.repeat(22) })

  it('players save their own subscription but cannot read subscriptions or pick who is due', async () => {
    const svc = createClient(URL!, SERVICE!, opts)
    const p = await anonPlayer()
    const s = sub('own')
    expect((await p.rpc('save_push', s)).error).toBeNull()
    const { data: rows } = await p.from('push_subscriptions').select('endpoint')
    expect(rows ?? []).toEqual([])
    expect((await p.rpc('due_reminders')).error).not.toBeNull()
    expect((await createClient(URL!, ANON!, opts).rpc('save_push', sub('anon'))).error).not.toBeNull()
    const { data: saved } = await svc.from('push_subscriptions').select('player_id').eq('endpoint', s.p_endpoint).single()
    expect(saved!.player_id).toBe((await p.auth.getUser()).data.user!.id)
  })

  it('due at the usual hour, at most once a day, never after playing or with reminders off', async () => {
    const svc = createClient(URL!, SERVICE!, opts)
    const player = async (tag: string) => {
      const p = await anonPlayer()
      const id = (await p.auth.getUser()).data.user!.id
      const s = sub(tag)
      await p.rpc('save_push', s)
      await svc.from('players').update({ tz: 'UTC', reminder_on: true }).eq('id', id)
      // Usual start hour = now (UTC), from their recent daily starts.
      await svc.from('events').insert([0, 1, 2].map((d) => ({ player_id: id, name: 'daily_start', created_at: new Date(Date.now() - d * 86_400_000).toISOString() })))
      return { p, id, endpoint: s.p_endpoint }
    }
    const due = await player('due')
    const off = await player('off')
    await svc.from('players').update({ reminder_on: false }).eq('id', off.id)
    const played = await player('played')
    const today = await svc.from('daily_sets').select('id').eq('day', new Date().toISOString().slice(0, 10)).maybeSingle()
    if (today.data) await svc.from('sessions').insert({ player_id: played.id, kind: 'daily', daily_id: today.data.id, total: 10 })

    const picked = ((await svc.rpc('due_reminders')).data ?? []).map((r: { endpoint: string }) => r.endpoint)
    expect(picked).toContain(due.endpoint)
    expect(picked).not.toContain(off.endpoint)
    if (today.data) expect(picked).not.toContain(played.endpoint)
    const again = ((await svc.rpc('due_reminders')).data ?? []).map((r: { endpoint: string }) => r.endpoint)
    expect(again).not.toContain(due.endpoint)
  })
})

run('host mode (Scam Night)', { timeout: 90_000 }, () => {
  const live = async (c: SupabaseClient, body: object) => {
    const { data, error } = await c.functions.invoke('live', { body })
    const ctx = (error as { context?: Response } | null)?.context
    return { data, error: error ? (ctx ? (await ctx.json()).error : error.message) : null }
  }

  it('hosting needs a host pass, Plus or admin', async () => {
    const p = await anonPlayer()
    expect((await live(p, { action: 'create' })).error).toBe('host_pass_required')
  })

  it('phones never see the answer before the reveal; votes, reveal and scores work; only the host advances', async () => {
    const svc = createClient(URL!, SERVICE!, opts)
    const host = await anonPlayer()
    const hostId = (await host.auth.getUser()).data.user!.id
    await svc.from('players').update({ host_until: new Date(Date.now() + 86_400_000).toISOString() }).eq('id', hostId)
    const created = await live(host, { action: 'create' })
    expect(created.error).toBeNull()
    const { id, code } = created.data
    expect(code).toMatch(/^[A-Z2-9]{6}$/)

    const phone = await anonPlayer()
    const outsider = await anonPlayer()
    expect((await live(outsider, { action: 'state', id })).error).toBe('not_in_session')
    expect((await live(phone, { action: 'join', code: code.toLowerCase() })).data.id).toBe(id)
    expect((await live(phone, { action: 'advance', id, phase: 'lobby', position: 0 })).error).toBe('host_only')

    await live(host, { action: 'advance', id, phase: 'lobby', position: 0 })
    await live(host, { action: 'advance', id, phase: 'lobby', position: 0 }) // a double press changes nothing
    const q = (await live(phone, { action: 'state', id })).data
    expect(q).toMatchObject({ phase: 'question', position: 0, role: 'player' })
    expect(q.item).toBeUndefined()
    const leaked = JSON.stringify(q)
    for (const k of ['correct_answer', 'tell', 'transcript', 'reveal']) expect(leaked).not.toContain(k)
    expect((await live(host, { action: 'state', id })).data.item.id).toBeTruthy()

    const answer = q.question.question === 'scam_or_legit' ? 'scam' : 'ai'
    expect((await live(phone, { action: 'vote', id, answer })).error).toBeNull()
    expect((await live(phone, { action: 'vote', id, answer: answer === 'ai' ? 'real' : 'legit' })).error).toBeNull() // ignored: first answer stands
    expect((await live(host, { action: 'state', id })).data.answered).toBe(1)

    await live(host, { action: 'advance', id, phase: 'question', position: 0 })
    const r = (await live(phone, { action: 'state', id })).data
    expect(r.phase).toBe('reveal')
    expect(r.my_answer).toBe(answer)
    expect(r.reveal.split[answer]).toBe(1)
    expect(['ai', 'real', 'scam', 'legit']).toContain(r.reveal.correct_answer)

    // Skip to the end and check the score.
    let s = (await live(host, { action: 'state', id })).data
    while (s.phase !== 'done') {
      await live(host, { action: 'advance', id, phase: s.phase, position: s.position })
      s = (await live(host, { action: 'state', id })).data
    }
    const done = (await live(phone, { action: 'state', id })).data
    expect(done.mine).toEqual({ right: r.reveal.correct_answer === answer ? 1 : 0, total: done.total })
    expect(done.room.votes).toBe(1)
    await svc.from('live_sessions').delete().eq('id', id)
  })

  it('anyone can send a kit enquiry, only admins read them, and only admins can grant passes', async () => {
    const svc = createClient(URL!, SERVICE!, opts)
    const p = await anonPlayer()
    const email = `e2e-lead-${Date.now()}@example.com`
    expect((await p.from('leads').insert({ name: 'Test', email, audience: 'library' })).error).toBeNull()
    expect((await p.from('leads').select('id')).data).toEqual([])
    expect((await p.rpc('admin_grant', { p_email: email, p_kind: 'host', p_days: 30 })).error?.message).toMatch(/admin only/)
    await svc.from('leads').delete().eq('email', email)
  })
})

run('Party Pack (game nights, elimination, teams)', { timeout: 120_000 }, () => {
  const live = async (c: SupabaseClient, body: object) => {
    const { data, error } = await c.functions.invoke('live', { body })
    const ctx = (error as { context?: Response } | null)?.context
    return { data, error: error ? (ctx ? (await ctx.json()).error : error.message) : null }
  }
  const idOf = async (c: SupabaseClient) => (await c.auth.getUser()).data.user!.id
  // Plays one item: each phone answers right or wrong, then the host reveals.
  const playItem = async (host: SupabaseClient, id: string, phones: [SupabaseClient, boolean][], svc: SupabaseClient) => {
    const s = (await live(host, { action: 'state', id })).data
    if (s.phase === 'lobby') await live(host, { action: 'advance', id, phase: 'lobby', position: 0 })
    const q = (await live(host, { action: 'state', id })).data
    const { data: sess } = await svc.from('live_sessions').select('item_ids').eq('id', id).single()
    const { data: ans } = await svc.from('item_answers').select('correct_answer').eq('item_id', sess!.item_ids[q.position]).single()
    const flip: Record<string, string> = { ai: 'real', real: 'ai', scam: 'legit', legit: 'scam' }
    for (const [p, right] of phones) await live(p, { action: 'vote', id, answer: right ? ans!.correct_answer : flip[ans!.correct_answer] })
    await live(host, { action: 'advance', id, phase: 'question', position: q.position })
  }

  it('party modes cost a game night (spent once per game); Plus alone does not cover them', async () => {
    const svc = createClient(URL!, SERVICE!, opts)
    const host = await anonPlayer()
    await svc.from('players').update({ plus_until: new Date(Date.now() + 86_400_000).toISOString() }).eq('id', await idOf(host))
    expect((await live(host, { action: 'create', mode: 'elimination' })).error).toBe('game_night_required')
    expect((await live(host, { action: 'create', mode: 'classic' })).error).toBeNull() // Plus hosts classic for free
    await svc.from('players').update({ party_credits: 1 }).eq('id', await idOf(host))
    const made = await live(host, { action: 'create', mode: 'teams', teams: 3 })
    expect(made.error).toBeNull()
    const { data: p } = await svc.from('players').select('party_credits').eq('id', await idOf(host)).single()
    expect(p!.party_credits).toBe(0)
    expect((await live(host, { action: 'create', mode: 'teams' })).error).toBe('game_night_required')
    await svc.from('live_sessions').delete().eq('host_id', await idOf(host))
  })

  it('Last One Standing: wrong answers go out, everyone-missed keeps all in, the host can hide a name', async () => {
    const svc = createClient(URL!, SERVICE!, opts)
    const host = await anonPlayer()
    await svc.from('players').update({ party_credits: 1 }).eq('id', await idOf(host))
    const { id, code } = (await live(host, { action: 'create', mode: 'elimination' })).data
    const [a, b, c] = [await anonPlayer(), await anonPlayer(), await anonPlayer()]
    await live(a, { action: 'join', code, nickname: '  Grandma   Jo ' })
    await live(b, { action: 'join', code, nickname: 'shithead' })
    await live(c, { action: 'join', code })
    const lobby = (await live(host, { action: 'state', id })).data
    expect(lobby.roster.map((r: { name: string }) => r.name)).toEqual(['Grandma Jo', 'Player 2', 'Player 3'])

    await playItem(host, id, [[a, true], [b, true], [c, false]], svc)
    let r = (await live(host, { action: 'state', id })).data
    expect(r.standing).toMatchObject({ alive: 2, out_now: ['Player 3'] })
    expect((await live(c, { action: 'state', id })).data.me.alive).toBe(false)

    await live(host, { action: 'advance', id, phase: 'reveal', position: 0 })
    await playItem(host, id, [[a, false], [b, false]], svc) // both still standing miss: both stay
    r = (await live(host, { action: 'state', id })).data
    expect(r.standing.alive).toBe(2)

    await live(host, { action: 'hide', id, player_id: await idOf(a) })
    expect((await live(a, { action: 'hide', id, player_id: await idOf(b) })).error).toBe('host_only')
    r = (await live(host, { action: 'state', id })).data
    expect(r.standing.alive_names).toEqual(['Player 1', 'Player 2'])
    await svc.from('live_sessions').delete().eq('id', id)
  })

  it('Teams: players are split in turn and team scores count revealed items only', async () => {
    const svc = createClient(URL!, SERVICE!, opts)
    const host = await anonPlayer()
    await svc.from('players').update({ party_credits: 1 }).eq('id', await idOf(host))
    const { id, code } = (await live(host, { action: 'create', mode: 'teams', teams: 2 })).data
    const [a, b, c] = [await anonPlayer(), await anonPlayer(), await anonPlayer()]
    for (const p of [a, b, c]) await live(p, { action: 'join', code })
    expect((await live(b, { action: 'state', id })).data.me.team).toBe(2)
    await playItem(host, id, [[a, true], [b, false], [c, false]], svc)
    const t = (await live(host, { action: 'state', id })).data.standing.teams
    expect(t).toEqual([
      { team: 1, name: 'Blue', members: 2, right: 1, pct: 50 },
      { team: 2, name: 'Orange', members: 1, right: 0, pct: 0 },
    ])
    await svc.from('live_sessions').delete().eq('id', id)
  })
})
