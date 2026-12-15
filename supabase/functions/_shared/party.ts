// Party Pack rules, shared by the live function and its unit tests.

export const TEAM_NAMES = ['Blue', 'Orange', 'Green', 'Purple']

// ponytail: a short blocklist for names shown on a big screen; the host can also remove any name.
const RUDE = /(fuck|shit|cunt|bitch|nigg|fag|dick|cock|pussy|whore|slut|rape|nazi|retard|penis|vagina|sex)/i

// A nickname fit for a big screen, or null (the screen then shows "Player N").
export function cleanName(raw: string | undefined): string | null {
  const name = (raw ?? '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20)
  return name && !RUDE.test(name.replace(/[^a-z]/gi, '')) ? name : null
}

export type Vote = { player_id: string; position: number; answer: string }

// Last One Standing: walk the revealed items in order. Whoever answered right stays; if nobody
// still standing got it right, everyone still standing stays in (the game never ends empty).
export function eliminate(players: string[], votes: Vote[], correct: (string | undefined)[], revealed: number) {
  let alive = new Set(players)
  const outAt = new Map<string, number>()
  for (let pos = 0; pos < revealed; pos++) {
    const right = [...alive].filter((p) => votes.some((v) => v.player_id === p && v.position === pos && v.answer === correct[pos]))
    if (!right.length) continue
    for (const p of alive) if (!right.includes(p)) outAt.set(p, pos)
    alive = new Set(right)
  }
  return { alive, outAt }
}
