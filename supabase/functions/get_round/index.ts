// get_round: starts (or resumes) a session and returns its items WITHOUT answers,
// tells, transcripts or annotations. Those only come back from submit_swipe.
import { admin, HttpError, must, playerId, serve, signedUrls, z } from '../_shared/http.ts'
import { revisitCandidates } from '../_shared/revisit.ts'
import { FREE_PRACTICE_PER_DAY, localDate } from '../_shared/rules.ts'

const Input = z.object({
  kind: z.enum(['first', 'daily', 'practice', 'friend', 'revisit', 'parents']),
  token: z.string().regex(/^[A-Za-z0-9_-]{8,32}$/).optional(),
  resume_session_id: z.string().uuid().optional(), // a refresh resumes the same unfinished session
})

const MAX_SESSIONS_PER_DAY = 30

// Salted, daily-rotating hash of network + browser, for spotting account farms.
// The raw IP and user agent are never stored. The salt is a server secret.
async function deviceHash(req: Request): Promise<string> {
  const salt = Deno.env.get('DEVICE_SALT') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? ''
  const ua = req.headers.get('user-agent') ?? ''
  const day = new Date().toISOString().slice(0, 10)
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}|${day}|${ip}|${ua}`))
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

const shuffle =<T>(a: T[]) => a.map((v) => [Math.random(), v] as const).sort((x, y) => x[0] - y[0]).map(([, v]) => v)

// ponytail: loads all live items of a type into memory; fine to a few thousand, move to SQL after that.
async function liveItems(type?: string) {
  let q = admin.from('items').select('id, type, difficulty').eq('status', 'live')
  if (type) q = q.eq('type', type)
  return must(await q)
}

async function pickFirst(): Promise<string[]> {
  const out: string[] = []
  for (const [type, target] of [['photo', 1], ['voice', 2], ['text', 2]] as const) {
    const pool = shuffle(await liveItems(type)).sort((a, b) => Math.abs(a.difficulty - target) - Math.abs(b.difficulty - target))
    if (!pool.length) throw new HttpError(503, 'no_items')
    out.push(pool[0].id)
  }
  return out
}

async function pickPractice(uid: string, tz: string, plus: boolean): Promise<string[]> {
  if (!plus) {
    const since = new Date(Date.now() - 48 * 3600_000).toISOString()
    const recent = must(await admin.from('sessions').select('started_at').eq('player_id', uid).eq('kind', 'practice').gte('started_at', since))
    const today = localDate(tz)
    if (recent.filter((s) => localDate(tz, new Date(s.started_at)) === today).length >= FREE_PRACTICE_PER_DAY) {
      throw new HttpError(429, 'practice_limit')
    }
  }
  const seen = new Set(must(await admin.from('swipes').select('item_id').eq('player_id', uid)).map((s) => s.item_id))
  const fresh = shuffle((await liveItems()).filter((i) => !seen.has(i.id))).slice(0, 5)
  if (!fresh.length) throw new HttpError(404, 'no_new_items')
  return fresh.map((i) => i.id)
}

serve(Input, async ({ kind, token, resume_session_id }, req) => {
  const uid = await playerId(req)
  const player = must(await admin.from('players').select('tz, plus_until').eq('id', uid).single())
  const plus = !!player.plus_until && new Date(player.plus_until) > new Date()

  let sessionId: string | null = null
  let dailyId: string | null = null
  let dailyNumber: number | null = null
  let sourceSessionId: string | null = null
  let itemIds: string[] = []

  const resumable = resume_session_id
    ? must(await admin.from('sessions').select('id').eq('id', resume_session_id).eq('player_id', uid)
        .eq('kind', kind).is('finished_at', null).maybeSingle())
    : null

  if (resumable && kind !== 'daily') {
    sessionId = resumable.id
  } else if (kind === 'daily') {
    const daily = must(await admin.from('daily_sets').select('id, number').eq('day', localDate(player.tz)).maybeSingle())
    if (!daily) {
      // Tell admins once a day; the player is offered practice instead.
      const today = new Date().toISOString().slice(0, 10)
      const { count } = await admin.from('admin_alerts').select('id', { count: 'exact', head: true })
        .eq('kind', 'no_daily').gte('created_at', today)
      if (!count) await admin.from('admin_alerts').insert({ kind: 'no_daily', message: `No daily set exists for ${localDate(player.tz)}.` })
      throw new HttpError(404, 'no_daily')
    }
    dailyId = daily.id
    dailyNumber = daily.number
    const existing = must(await admin.from('sessions').select('id, finished_at')
      .eq('player_id', uid).eq('kind', 'daily').eq('daily_id', daily.id).maybeSingle())
    if (existing?.finished_at) throw new HttpError(409, 'already_finished', { session_id: existing.id })
    sessionId = existing?.id ?? null
    if (!sessionId) {
      itemIds = must(await admin.from('daily_set_items').select('item_id').eq('daily_id', daily.id).order('position'))
        .map((r) => r.item_id)
    }
  } else if (kind === 'friend') {
    if (!token) throw new HttpError(400, 'bad_input')
    const src = must(await admin.from('sessions').select('id, daily_id, finished_at').eq('share_token', token).maybeSingle())
    if (!src?.finished_at) throw new HttpError(404, 'share_not_found')
    sourceSessionId = src.id
    dailyId = src.daily_id
    itemIds = must(await admin.from('session_items').select('item_id').eq('session_id', src.id).order('position'))
      .map((r) => r.item_id)
  } else if (kind === 'parents') {
    // Parents mode: 5 scam-or-legit voice and text items. Never touches rank or streak.
    const pool = must(await admin.from('items').select('id').eq('status', 'live')
      .eq('question', 'scam_or_legit').in('type', ['voice', 'text']))
    itemIds = shuffle(pool).slice(0, 5).map((i) => i.id)
    if (!itemIds.length) throw new HttpError(503, 'no_items')
  } else if (kind === 'revisit') {
    itemIds = await revisitCandidates(uid)
    if (!itemIds.length) throw new HttpError(404, 'nothing_to_revisit')
  } else if (kind === 'first') {
    itemIds = await pickFirst()
  } else {
    itemIds = await pickPractice(uid, player.tz, plus)
  }

  if (!sessionId) {
    // A media file that has gone missing skips its item, is logged, and files a report.
    const withMedia = must(await admin.from('items').select('id, media_path').in('id', itemIds).not('media_path', 'is', null))
    const found = await signedUrls(withMedia.map((i) => i.media_path))
    const broken = withMedia.filter((i) => !found.has(i.media_path!)).map((i) => i.id)
    if (broken.length) {
      console.warn('missing media, skipping items', broken)
      await admin.from('reports').insert(broken.map((item_id) => ({ item_id, player_id: uid, reason: 'broken' })))
      itemIds = itemIds.filter((id) => !broken.includes(id))
      if (!itemIds.length) throw new HttpError(503, 'no_items')
    }

    const dayAgo =new Date(Date.now() - 86_400_000).toISOString()
    const { count: started } = await admin.from('sessions').select('id', { count: 'exact', head: true })
      .eq('player_id', uid).gte('started_at', dayAgo)
    if ((started ?? 0) >= MAX_SESSIONS_PER_DAY) throw new HttpError(429, 'too_many_rounds')

    const ins = await admin.from('sessions').insert({
      player_id: uid, kind, daily_id: dailyId, source_session_id: sourceSessionId, total: itemIds.length,
      device_hash: await deviceHash(req),
    }).select('id').single()
    if (ins.error && (ins.error as { code?: string }).code === '23505' && kind === 'daily') {
      // Two tabs raced to start today's daily: use the session the other one created.
      sessionId = must(await admin.from('sessions').select('id').eq('player_id', uid).eq('kind', 'daily').eq('daily_id', dailyId!).single()).id
    } else {
      sessionId = must(ins).id
      must(await admin.from('session_items').insert(itemIds.map((item_id, i) => ({ session_id: sessionId, position: i + 1, item_id }))))
    }
  }

  const order = must(await admin.from('session_items').select('item_id, position').eq('session_id', sessionId).order('position'))
  // Explicit column list: answers, tells, transcripts and annotations are never selected here.
  const items = must(await admin.from('items').select('id, type, question, media_path, text_body, caption, duration_ms, peaks')
    .in('id', order.map((o) => o.item_id)))
  const answered = must(await admin.from('swipes').select('item_id').eq('session_id', sessionId)).map((s) => s.item_id)
  const urls = await signedUrls(items.map((i) => i.media_path))
  const byId = new Map(items.map((i) => [i.id, i]))

  return {
    session_id: sessionId,
    kind,
    daily_number: dailyNumber,
    total: order.length,
    answered,
    items: order.map(({ item_id, position }) => {
      const i = byId.get(item_id)!
      return {
        id: i.id, type: i.type, question: i.question, position,
        media_url: i.media_path ? urls.get(i.media_path) ?? null : null,
        text_body: i.text_body, caption: i.caption, duration_ms: i.duration_ms, peaks: i.peaks,
      }
    }),
  }
})
