// account: "Restore purchases" (re-sync Plus from Stripe) and "Delete my account".
import { admin, HttpError, must, playerId, serve, z } from '../_shared/http.ts'
import { billingConfigured, stripe, syncPlus } from '../_shared/stripe.ts'

serve(z.object({ action: z.enum(['restore', 'delete', 'portal']) }), async ({ action }, req) => {
  const uid = await playerId(req)
  const player = must(await admin.from('players').select('stripe_customer_id').eq('id', uid).single())

  if (action === 'portal') {
    // Stripe's hosted page to cancel or update the card.
    if (!player.stripe_customer_id) throw new HttpError(404, 'no_billing')
    const app = Deno.env.get('APP_URL') ?? 'http://127.0.0.1:5173'
    const portal = await stripe().billingPortal.sessions.create({ customer: player.stripe_customer_id, return_url: `${app}/you/plus` })
    return { url: portal.url }
  }

  if (action === 'restore') {
    if (!player.stripe_customer_id) return { plus_until: null }
    return { plus_until: await syncPlus(player.stripe_customer_id) }
  }

  // Delete: cancel billing first so nobody is charged for a deleted account,
  // then delete the auth user; every player row cascades from it.
  if (player.stripe_customer_id && billingConfigured()) {
    const subs = await stripe().subscriptions.list({ customer: player.stripe_customer_id, status: 'active' })
    for (const s of subs.data) await stripe().subscriptions.cancel(s.id)
  }
  const { error } = await admin.auth.admin.deleteUser(uid)
  if (error) throw new HttpError(500, 'delete_failed')
  return { deleted: true }
})
