// Own analytics only: events go to our events table. No third-party trackers, no personal data.
// Batched, and flushed with a keepalive request when the page is hidden so nothing is lost.
import { supabase } from './api'

// Every row carries the same keys: PostgREST rejects a bulk insert whose objects differ.
type Event = { name: string; props: Record<string, unknown> | null; created_at: string }
const queue: Event[] = []
const FLUSH_MS = 5000
const MAX_BATCH = 20

export function track(name: string, props?: Record<string, unknown>) {
  queue.push({ name, props: props ?? null, created_at: new Date().toISOString() })
  if (queue.length >= MAX_BATCH) void flush()
}

async function flush(keepalive = false) {
  if (!queue.length) return
  const { data } = await supabase.auth.getSession()
  const session = data.session
  if (!session) return // events wait until the player has an (anonymous) session
  const batch = queue.splice(0, queue.length).map((e) => ({ ...e, player_id: session.user.id }))
  try {
    // Plain fetch so `keepalive` works during unload; sendBeacon cannot send auth headers.
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1/events`, {
      method: 'POST',
      keepalive,
      headers: {
        apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify(batch),
    })
    // Retry only what can succeed later (server errors); a rejected batch is dropped, never looped.
    if (res.status >= 500 && !keepalive) queue.unshift(...batch.map(({ player_id: _p, ...e }) => e))
  } catch {
    if (!keepalive) queue.unshift(...batch.map(({ player_id: _p, ...e }) => e))
  }
}

setInterval(() => void flush(), FLUSH_MS)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') void flush(true)
})
