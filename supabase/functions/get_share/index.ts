// get_share: PUBLIC (no sign-in). Returns who shared and their score. Never answers.
import { admin, HttpError, must, serve, z } from '../_shared/http.ts'

const Input = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{8,32}$/) })

serve(Input, async ({ token }) => {
  const s = must(await admin.from('sessions')
    .select('score, total, daily_id, finished_at, players(display_name), daily_sets(number)')
    .eq('share_token', token).maybeSingle())
  if (!s?.finished_at) throw new HttpError(404, 'share_not_found')

  // A display name is opt-in; only its first word is shown.
  const name = (s.players as unknown as { display_name: string | null }).display_name?.trim().split(/\s+/)[0]
  return {
    sharer_name: name || 'A friend',
    score: s.score,
    total: s.total,
    daily_id: s.daily_id,
    daily_number: (s.daily_sets as unknown as { number: number } | null)?.number ?? null,
  }
})
