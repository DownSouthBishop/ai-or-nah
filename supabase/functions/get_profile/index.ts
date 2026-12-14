// get_profile: the /you screen. Rank uses the same rules as finish_session.
import { admin, must, playerId, serve, z } from '../_shared/http.ts'
import { COUNTED, rankFor } from '../_shared/rules.ts'

serve(z.object({}), async (_input, req) => {
  const uid = await playerId(req)
  const player = must(await admin.from('players').select('handle, display_name, streak, best_streak, plus_until').eq('id', uid).single())
  const { count: dailies } = await admin.from('sessions').select('id', { count: 'exact', head: true })
    .eq('player_id', uid).eq('kind', 'daily').not('finished_at', 'is', null)
  const stats = must(await admin.from('player_stats').select('item_type, answered, correct').eq('player_id', uid))
  const recent = must(await admin.from('swipes').select('correct').eq('player_id', uid)
    .in('context', COUNTED as string[]).order('created_at', { ascending: false }).limit(40))

  const plus = !!player.plus_until && new Date(player.plus_until) > new Date()

  // Plus perk, enforced here: score history for the last 30 finished dailies.
  const history = plus
    ? must(await admin.from('sessions').select('score, total, daily_sets(day, number)')
        .eq('player_id', uid).eq('kind', 'daily').not('finished_at', 'is', null)
        .order('finished_at', { ascending: false }).limit(30))
        .map((s) => {
          const d = s.daily_sets as unknown as { day: string; number: number }
          return { day: d.day, number: d.number, score: s.score ?? 0, total: s.total }
        })
        .reverse()
    : null

  const answered = stats.reduce((a, s) => a + s.answered, 0)
  const correct = stats.reduce((a, s) => a + s.correct, 0)
  const pct = (c: number, n: number) => (n ? Math.round((100 * c) / n) : null)

  return {
    handle: player.handle,
    display_name: player.display_name,
    streak: player.streak,
    best_streak: player.best_streak,
    plus,
    history,
    dailies: dailies ?? 0,
    accuracy: pct(correct, answered),
    by_type: (['photo', 'voice', 'text'] as const).map((t) => {
      const s = stats.find((x) => x.item_type === t)
      return { type: t, answered: s?.answered ?? 0, pct: s ? pct(s.correct, s.answered) : null }
    }),
    rank: rankFor(recent.map((r) => r.correct).reverse()),
  }
})
