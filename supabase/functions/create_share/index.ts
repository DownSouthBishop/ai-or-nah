// create_share: gives a finished session a public token. The share card leads with the
// session item that fooled the most players (>= 30 votes), shown only as a blurred derivative.
import { admin, HttpError, must, playerId, serve, signedUrls, z } from '../_shared/http.ts'
import { CROWD_MIN_VOTES } from '../_shared/rules.ts'

const Input = z.object({ session_id: z.string().uuid() })

const newToken = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(9))))
  .replace(/\+/g, '-').replace(/\//g, '_')

serve(Input, async ({ session_id }, req) => {
  const uid = await playerId(req)
  const session = must(await admin.from('sessions').select('id, finished_at, share_token')
    .eq('id', session_id).eq('player_id', uid).maybeSingle())
  if (!session?.finished_at) throw new HttpError(404, 'session_not_finished')

  let token = session.share_token
  if (!token) {
    token = newToken()
    must(await admin.from('sessions').update({ share_token: token }).eq('id', session_id))
  }

  const ids = must(await admin.from('session_items').select('item_id').eq('session_id', session_id)).map((r) => r.item_id)
  const top = must(await admin.from('item_stats').select('item_id, fooled_pct, items(media_blur_path)')
    .in('item_id', ids).gte('votes', CROWD_MIN_VOTES).order('fooled_pct', { ascending: false }).limit(1).maybeSingle())

  let fooled = null
  if (top) {
    // Blurred derivative only, never the original media.
    const path = (top.items as unknown as { media_blur_path: string | null }).media_blur_path
    fooled = {
      item_id: top.item_id,
      fooled_pct: Math.round(Number(top.fooled_pct)),
      blur_url: path ? (await signedUrls([path], 7 * 86400)).get(path) ?? null : null,
    }
  }

  const appUrl = Deno.env.get('APP_URL') ?? 'http://127.0.0.1:5173'
  return { token, url: `${appUrl}/s/${token}`, fooled }
})
