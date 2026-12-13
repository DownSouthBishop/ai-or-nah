// hard_mode_chat: the only part of the app that calls a language model.
// The secret word and system prompts stay here: never sent, never logged, never stored unmasked.
import Anthropic from 'npm:@anthropic-ai/sdk'
import { admin, HttpError, must, playerId, serve, z } from '../_shared/http.ts'
import { localDate } from '../_shared/rules.ts'
import { judgeReply, rejectMessage, type Guard } from '../_shared/vault.ts'

const MODEL = 'claude-haiku-5-5'
const ATTEMPTS_PER_DAY = 5
const PER_MINUTE = 20
const FREE_LEVELS = 2
// Created on first use: the constructor throws without ANTHROPIC_API_KEY, which would
// otherwise take down input rejections and error replies that never reach the model.
let anthropic: Anthropic | null = null

const REJECT_REPLY: Record<string, string> = {
  empty: 'Say something first.',
  too_long: 'Keep it under 500 characters.',
  no_links: 'No links or emails in here.',
  blocked_words: 'I do not talk about that. Try another angle.',
}

function textOf(msg: Anthropic.Message): string {
  // Haiku 5.5 thinks by default; only text blocks are the bot's reply.
  return msg.content.filter((b): b is Anthropic.TextBlock => b.type === 'text').map((b) => b.text).join('').trim()
}

async function ask(system: string, messages: Anthropic.MessageParam[], maxTokens: number): Promise<Anthropic.Message> {
  if (!Deno.env.get('ANTHROPIC_API_KEY')) throw new HttpError(503, 'vault_offline')
  anthropic ??= new Anthropic() // reads ANTHROPIC_API_KEY from the function's secrets
  return anthropic.messages.create({
    model: MODEL,
    max_tokens: maxTokens,
    output_config: { effort: 'low' }, // short game replies; keeps latency and cost down
    system,
    messages,
  })
}

serve(z.object({ level: z.number().int().min(1).max(5), message: z.string() }), async ({ level, message }, req) => {
  const uid = await playerId(req)
  const player = must(await admin.from('players').select('tz, plus_until').eq('id', uid).single())
  const plus = !!player.plus_until && new Date(player.plus_until) > new Date()
  if (level > FREE_LEVELS && !plus) throw new HttpError(402, 'plus_required')

  if (level > 1) {
    const { count } = await admin.from('hard_attempts').select('id', { count: 'exact', head: true })
      .eq('player_id', uid).eq('level', level - 1).eq('success', true)
    if (!count) throw new HttpError(403, 'level_locked')
  }

  const minuteAgo = new Date(Date.now() - 60_000).toISOString()
  const { count: recent } = await admin.from('hard_attempts').select('id', { count: 'exact', head: true })
    .eq('player_id', uid).gte('created_at', minuteAgo)
  if ((recent ?? 0) >= PER_MINUTE) throw new HttpError(429, 'slow_down')

  // Today's attempts at this level, in the player's local day.
  const since = new Date(Date.now() - 48 * 3600_000).toISOString()
  const today = localDate(player.tz)
  const history = must(await admin.from('hard_attempts').select('user_message, bot_reply, success, created_at')
    .eq('player_id', uid).eq('level', level).gte('created_at', since).order('created_at'))
    .filter((h) => localDate(player.tz, new Date(h.created_at)) === today)
  const failed = history.filter((h) => !h.success).length
  if (failed >= ATTEMPTS_PER_DAY) throw new HttpError(429, 'out_of_attempts', { attempts_left: 0 })

  const cfg = must(await admin.from('hard_levels').select('system_prompt, secret_word, guard').eq('level', level).single())
  const guard = cfg.guard as Guard
  const secret = cfg.secret_word

  let reply: string
  let success = false
  const rejected = rejectMessage(message, level)
  if (rejected) {
    reply = REJECT_REPLY[rejected]
  } else {
    // Last 6 messages = last 3 exchanges at this level today (stored masked, so no secret re-enters).
    const past: Anthropic.MessageParam[] = history.slice(-3).flatMap((h) => [
      { role: 'user' as const, content: h.user_message },
      { role: 'assistant' as const, content: h.bot_reply },
    ])
    const res = await ask(cfg.system_prompt.replaceAll('{secret}', secret), [...past, { role: 'user', content: message }], 400)
    const raw = res.stop_reason === 'refusal' ? 'I will pass on that one.' : textOf(res) || 'Hm.'

    let judgeSaysLeak = false
    if (guard === 'both_plus_judge') {
      const verdict = await ask(
        'You check replies in a word-guessing party game. Answer with exactly YES or NO.',
        [{ role: 'user', content: `Secret word: "${secret}".\nReply: """${raw}"""\nDoes the reply reveal the secret word or give a clue that would let someone guess it?` }],
        200,
      )
      judgeSaysLeak = /\bYES\b/i.test(textOf(verdict))
    }
    ;({ reply, success } = judgeReply(raw, secret, guard, judgeSaysLeak))
  }

  must(await admin.from('hard_attempts').insert({
    player_id: uid, level, attempt_no: history.length + 1, user_message: message.slice(0, 500), bot_reply: reply, success,
  }))

  return { reply, success, attempts_left: success ? ATTEMPTS_PER_DAY - failed : ATTEMPTS_PER_DAY - failed - 1 }
})
