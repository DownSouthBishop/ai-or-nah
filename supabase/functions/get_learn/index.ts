// get_learn: verified tells (learned or not), calibration, and how many revisit items exist.
// Unlearned tells return only their name: the explanation is earned by meeting it in play.
import { admin, must, playerId, serve, z } from '../_shared/http.ts'
import { band, COUNTED } from '../_shared/rules.ts'
import { revisitCandidates } from '../_shared/revisit.ts'

const MIN_SURE = 10 // calibration needs at least this many "Pretty sure" answers

serve(z.object({}), async (_input, req) => {
  const uid = await playerId(req)
  const tells = must(await admin.from('tells').select('id, name, explanation, action_text').eq('verified', true).order('name'))
  const learned = new Set(must(await admin.from('tells_learned').select('tell_id').eq('player_id', uid)).map((t) => t.tell_id))
  const swipes = must(await admin.from('swipes').select('correct, confidence, context, items(caption, type, tell_id)').eq('player_id', uid))

  const met = new Map<string, string[]>()
  for (const s of swipes) {
    const i = s.items as unknown as { caption: string | null; type: string; tell_id: string | null }
    if (!i.tell_id || !learned.has(i.tell_id)) continue
    const list = met.get(i.tell_id) ?? []
    const label = i.caption ?? i.type
    if (!list.includes(label)) list.push(label)
    met.set(i.tell_id, list)
  }

  const sure = swipes.filter((s) => COUNTED.includes(s.context) && band(s.confidence) === 'Pretty sure')
  const hits = sure.filter((s) => s.correct).length

  return {
    tells: tells.map((t) => learned.has(t.id)
      ? { id: t.id, name: t.name, learned: true, explanation: t.explanation, action_text: t.action_text, met: met.get(t.id) ?? [] }
      : { id: t.id, name: t.name, learned: false }),
    calibration: sure.length >= MIN_SURE ? { n: sure.length, hit_rate: hits / sure.length, target: 0.8 } : { n: sure.length, hit_rate: null, target: 0.8 },
    revisit: (await revisitCandidates(uid)).length,
  }
})
