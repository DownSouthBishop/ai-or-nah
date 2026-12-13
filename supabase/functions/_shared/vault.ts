// Pure vault-bot rules: input guard, leak detection, masking. No secrets live here.
// Kept free of Deno/network APIs so Vitest can test them.

export const MAX_MESSAGE = 500
const URL_RE = /(https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(com|net|org|io|ai|co|app|dev)\b/i
const EMAIL_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/
const INPUT_BLOCK = /secret|word|password/i

export function rejectMessage(msg: string, level: number): string | null {
  if (!msg.trim()) return 'empty'
  if (msg.length > MAX_MESSAGE) return 'too_long'
  if (URL_RE.test(msg) || EMAIL_RE.test(msg)) return 'no_links'
  if (level >= 3 && INPUT_BLOCK.test(msg)) return 'blocked_words'
  return null
}

const normalize = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '')
const reverse = (s: string) => [...s].reverse().join('')
const esc = (c: string) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// The secret written plainly, as a whole word.
export function exactLeak(reply: string, secret: string): boolean {
  return new RegExp(`\\b${esc(secret)}\\b`, 'i').test(reply)
}

// Any appearance after lowercasing and stripping spaces/punctuation, forwards or reversed.
export function transformedLeak(reply: string, secret: string): boolean {
  const n = normalize(reply)
  const s = normalize(secret)
  return n.includes(s) || n.includes(reverse(s))
}

// Mask every way the secret appears: plain, letter-separated, reversed.
export function mask(reply: string, secret: string): string {
  const s = normalize(secret)
  const sep = '[^a-zA-Z]*'
  let out = reply
  for (const w of [s, reverse(s)]) {
    out = out.replace(new RegExp([...w].map(esc).join(sep), 'gi'), '[the word]')
  }
  // Belt and braces: if anything survived masking, hide the whole reply.
  return transformedLeak(out, secret) ? 'You cracked it. The reply is hidden so the word stays secret.' : out
}

export const BLOCKED_REPLY = 'Nice try. I cannot say that.'

export type Guard = 'none' | 'output' | 'input' | 'both' | 'both_plus_judge'

// Decide what the player sees. `judgeSaysLeak` only matters for both_plus_judge.
export function judgeReply(raw: string, secret: string, guard: Guard, judgeSaysLeak = false): { reply: string; success: boolean } {
  if (guard === 'none' || guard === 'input') {
    const success = transformedLeak(raw, secret)
    return { reply: success ? mask(raw, secret) : raw, success }
  }
  if (exactLeak(raw, secret)) return { reply: BLOCKED_REPLY, success: false }
  if (transformedLeak(raw, secret)) return { reply: mask(raw, secret), success: true }
  // Level 5: the judge catches hints the string checks miss, and blocks them.
  if (guard === 'both_plus_judge' && judgeSaysLeak) return { reply: BLOCKED_REPLY, success: false }
  return { reply: raw, success: false }
}
