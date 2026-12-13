// submit_swipe: records one answer (idempotent per session+item) and returns the reveal.
import { admin, HttpError, must, playerId, serve, z } from '../_shared/http.ts'
import { CROWD_MIN_VOTES } from '../_shared/rules.ts'

const Input = z.object({
  session_id: z.string().uuid(),
  item_id: z.string().uuid(),
  answer: z.enum(['ai', 'real', 'scam', 'legit']),
  confidence: z.number().int().min(0).max(100),
  latency_ms: z.number().int().min(0).max(3_600_000),
})

const VALID = { ai_or_real: ['ai', 'real'], scam_or_legit: ['scam', 'legit'] } as const

serve(Input, async ({ session_id, item_id, answer, confidence, latency_ms }, req) => {
  const uid = await playerId(req)
  const session = must(await admin.from('sessions').select('id, kind, finished_at')
    .eq('id', session_id).eq('player_id', uid).maybeSingle())
  if (!session) throw new HttpError(404, 'session_not_found')

  const slot = must(await admin.from('session_items').select('position')
    .eq('session_id', session_id).eq('item_id', item_id).maybeSingle())
  if (!slot) throw new HttpError(404, 'item_not_in_session')

  const item = must(await admin.from('items')
    .select('question, transcript, alt_text, tell_annotation, tells(id, name, explanation, action_text, verified)')
    .eq('id', item_id).single())
  const valid = VALID[item.question as keyof typeof VALID] as readonly string[]
  if (!valid.includes(answer)) throw new HttpError(400, 'answer_does_not_fit_question')

  const { correct_answer } = must(await admin.from('item_answers').select('correct_answer').eq('item_id', item_id).single())

  let swipe = must(await admin.from('swipes').select('answer, correct').eq('session_id', session_id).eq('item_id', item_id).maybeSingle())
  if (!swipe) {
    if (session.finished_at) throw new HttpError(409, 'session_finished')
    const ins = await admin.from('swipes').insert({
      session_id, player_id: uid, item_id, position: slot.position, answer, confidence, latency_ms,
      correct: answer === correct_answer, context: session.kind,
    }).select('answer, correct').single()
    // 23505 = a concurrent double-submit already inserted it; return that one.
    if (ins.error && (ins.error as { code?: string }).code !== '23505') throw ins.error
    swipe = ins.data ?? must(await admin.from('swipes').select('answer, correct').eq('session_id', session_id).eq('item_id', item_id).single())
  }

  const tell = item.tells as unknown as { id: string; name: string; explanation: string; action_text: string; verified: boolean } | null
  let learnedNew = false
  if (tell?.verified) {
    const learned = must(await admin.from('tells_learned')
      .upsert({ player_id: uid, tell_id: tell.id }, { onConflict: 'player_id,tell_id', ignoreDuplicates: true })
      .select('tell_id'))
    learnedNew = learned.length > 0
  }

  const stats = must(await admin.from('item_stats').select('votes, fooled_pct').eq('item_id', item_id).maybeSingle())
  const other = valid.find((a) => a !== correct_answer)!
  const crowd = stats && stats.votes >= CROWD_MIN_VOTES
    ? { votes: stats.votes, pct: { [correct_answer]: 100 - Number(stats.fooled_pct), [other]: Number(stats.fooled_pct) } }
    : null

  const { count } = await admin.from('swipes').select('id', { count: 'exact', head: true })
    .eq('session_id', session_id).eq('correct', true)

  return {
    correct: swipe.correct,
    your_answer: swipe.answer,
    correct_answer,
    tell: tell?.verified
      ? { name: tell.name, explanation: tell.explanation, action_text: tell.action_text, annotation: item.tell_annotation }
      : null,
    transcript: item.transcript,
    alt_text: item.alt_text, // only now: before the answer a photo's alt is just "Photo item"
    crowd,
    learned_new_tell: learnedNew,
    running_score: count ?? 0,
  }
})
