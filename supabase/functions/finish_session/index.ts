// finish_session: scores a fully answered session, updates the streak (dailies only, once),
// and returns rank, calibration and tomorrow's teaser. Safe to call again.
import { admin, HttpError, must, playerId, serve, signedUrls, z } from '../_shared/http.ts'
import { addDays, band, COUNTED, freezeReset, localDate, nextStreak, rankFor } from '../_shared/rules.ts'

const Input = z.object({ session_id: z.string().uuid() })

serve(Input, async ({ session_id }, req) => {
  const uid = await playerId(req)
  const session = must(await admin.from('sessions').select('id, kind, total, finished_at, source_session_id, daily_sets(number)')
    .eq('id', session_id).eq('player_id', uid).maybeSingle())
  if (!session) throw new HttpError(404, 'session_not_found')

  const swipes = must(await admin.from('swipes').select('correct, confidence, position, items(type)')
    .eq('session_id', session_id).order('position'))
  if (swipes.length < session.total) throw new HttpError(409, 'unanswered_items', { answered: swipes.length })

  const score = swipes.filter((s) => s.correct).length
  const player = must(await admin.from('players')
    .select('tz, streak, best_streak, freezes_left, freeze_reset_on, last_daily_on, plus_until').eq('id', uid).single())
  const today = localDate(player.tz)
  let streak = { streak: player.streak, best_streak: player.best_streak }

  // Conditional update = this call is the one that finishes it; streak applies exactly once.
  const finished = must(await admin.from('sessions').update({ finished_at: new Date().toISOString(), score })
    .eq('id', session_id).is('finished_at', null).select('id'))
  if (finished.length && session.kind === 'daily') {
    const plus = !!player.plus_until && new Date(player.plus_until) > new Date()
    const reset = freezeReset(player.freeze_reset_on, today, plus)
    const next = nextStreak({ ...player, freezes_left: reset?.freezes_left ?? player.freezes_left }, today)
    must(await admin.from('players').update({
      streak: next.streak, best_streak: next.best_streak, freezes_left: next.freezes_left,
      last_daily_on: next.last_daily_on, ...(reset && { freeze_reset_on: reset.freeze_reset_on }),
    }).eq('id', uid))
    streak = next
  }

  const recent = must(await admin.from('swipes').select('correct').eq('player_id', uid)
    .in('context', COUNTED as string[]).order('created_at', { ascending: false }).limit(40))
  const rank = rankFor(recent.map((r) => r.correct).reverse())

  const sure = swipes.filter((s) => band(s.confidence) === 'Pretty sure')
  const byType = new Map<string, { n: number; right: number }>()
  for (const s of swipes) {
    const t = (s.items as unknown as { type: string }).type
    const v = byType.get(t) ?? { n: 0, right: 0 }
    byType.set(t, { n: v.n + 1, right: v.right + Number(s.correct) })
  }
  const weakest = [...byType].filter(([, v]) => v.right < v.n)
    .sort(([, a], [, b]) => a.right / a.n - b.right / b.n)[0]?.[0] ?? null

  let teaser: { blur_url: string } | null = null
  if (session.kind === 'daily') {
    const tomorrow = must(await admin.from('daily_sets').select('daily_set_items(position, items(media_blur_path))')
      .eq('day', addDays(today, 1)).eq('daily_set_items.position', 10).maybeSingle())
    const path = (tomorrow?.daily_set_items as unknown as { items: { media_blur_path: string | null } }[] | undefined)?.[0]?.items?.media_blur_path
    const url = path ? (await signedUrls([path])).get(path) : undefined
    if (url) teaser = { blur_url: url }
  }

  // Friend rounds: the sharer's score for the head-to-head strip (first name only if they set one).
  let opponent: { name: string; score: number; total: number } | null = null
  if (session.kind === 'friend' && session.source_session_id) {
    const src = must(await admin.from('sessions').select('score, total, players(display_name)').eq('id', session.source_session_id).single())
    const name = (src.players as unknown as { display_name: string | null }).display_name?.trim().split(/\s+/)[0]
    opponent = { name: name || 'Your friend', score: src.score ?? 0, total: src.total }
  }

  return {
    kind: session.kind,
    opponent,
    daily_number: (session.daily_sets as unknown as { number: number } | null)?.number ?? null,
    score,
    total: session.total,
    grid: swipes.map((s) => s.correct),
    types: swipes.map((s) => (s.items as unknown as { type: string }).type),
    rank,
    streak: streak.streak,
    best_streak: streak.best_streak,
    calibration: { band: 'Pretty sure', n: sure.length, hit_rate: sure.length ? sure.filter((s) => s.correct).length / sure.length : null },
    weakest_type: weakest,
    tomorrow_teaser: teaser,
  }
})
