// stripe_webhook: PUBLIC endpoint for Stripe. Trust comes only from the signature check.
// Sets plus_until on checkout/renewal and clears it when the subscription ends.
import Stripe from 'npm:stripe'
import { admin } from '../_shared/http.ts'
import { stripe, syncPlus } from '../_shared/stripe.ts'

const SECRET = Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? ''
const crypto = Stripe.createSubtleCryptoProvider()

Deno.serve(async (req) => {
  const sig = req.headers.get('stripe-signature')
  if (!sig || !SECRET) return new Response('missing signature', { status: 400 })
  let event: Stripe.Event
  try {
    event = await stripe().webhooks.constructEventAsync(await req.text(), sig, SECRET, undefined, crypto)
  } catch {
    return new Response('bad signature', { status: 400 })
  }

  const obj = event.data.object as { customer?: string | { id: string } | null }
  // Party Pack: a paid one-time checkout adds one game night, once per checkout session.
  if (event.type === 'checkout.session.completed') {
    const cs = event.data.object as Stripe.Checkout.Session
    if (cs.metadata?.kind === 'party' && cs.payment_status === 'paid' && cs.metadata.player_id) {
      const { error } = await admin.rpc('add_party_credit', { p_stripe_session: cs.id, p_player: cs.metadata.player_id })
      if (error) { console.error('add_party_credit failed', error); return new Response('retry', { status: 500 }) }
      return new Response('ok')
    }
  }

  const customer = typeof obj.customer === 'string' ? obj.customer : obj.customer?.id
  if (customer && [
    'checkout.session.completed',
    'customer.subscription.created',
    'customer.subscription.updated',
    'customer.subscription.deleted',
    'invoice.paid',
  ].includes(event.type)) {
    try {
      await syncPlus(customer)
    } catch (e) {
      console.error('syncPlus failed', event.type, e)
      return new Response('retry', { status: 500 }) // Stripe retries on non-2xx
    }
  }
  return new Response('ok')
})
