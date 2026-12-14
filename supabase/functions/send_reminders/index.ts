// send_reminders: called hourly by pg_cron (shared secret, no user). Sends one daily reminder
// to each subscription due this hour (picked and marked by due_reminders) and prunes dead ones.
import webpush from 'npm:web-push@3.6.7'
import { admin } from '../_shared/http.ts'

const SECRET = Deno.env.get('PUSH_CRON_SECRET') ?? ''
const PAYLOAD = JSON.stringify({ title: 'AI or Nah?', body: "Today's ten are ready. About two minutes.", url: '/home' })

Deno.serve(async (req) => {
  if (!SECRET || req.headers.get('x-cron-secret') !== SECRET) return new Response('forbidden', { status: 403 })
  webpush.setVapidDetails(Deno.env.get('APP_URL')!, Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!)

  const { data, error } = await admin.rpc('due_reminders')
  if (error) { console.error(error); return new Response('error', { status: 500 }) }
  let sent = 0
  const gone: string[] = []
  await Promise.all((data ?? []).map(async (s: { endpoint: string; p256dh: string; auth: string }) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, PAYLOAD, { TTL: 3600 })
      sent++
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode
      if (status === 404 || status === 410) gone.push(s.endpoint) // unsubscribed or expired
      else console.error('push failed', status)
    }
  }))
  if (gone.length) await admin.from('push_subscriptions').delete().in('endpoint', gone)
  return Response.json({ due: data?.length ?? 0, sent, pruned: gone.length })
})
