import { admin, must } from './http.ts'

// Revisit: fresh live items that share a tell with items the player missed at least 3 days ago.
export async function revisitCandidates(uid: string, limit = 5): Promise<string[]> {
  const cutoff = new Date(Date.now() - 3 * 86_400_000).toISOString()
  const swipes = must(await admin.from('swipes').select('item_id, correct, created_at').eq('player_id', uid))
  const seen = new Set(swipes.map((s) => s.item_id))
  const missedIds = swipes.filter((s) => !s.correct && s.created_at <= cutoff).map((s) => s.item_id)
  if (!missedIds.length) return []
  const tells = [...new Set(must(await admin.from('items').select('tell_id').in('id', missedIds)).map((i) => i.tell_id).filter(Boolean))]
  if (!tells.length) return []
  const fresh = must(await admin.from('items').select('id').eq('status', 'live').in('tell_id', tells))
    .map((i) => i.id).filter((id) => !seen.has(id))
  return fresh.sort(() => Math.random() - 0.5).slice(0, limit)
}
