// stripe_webhook: PUBLIC endpoint for Stripe. Trust comes only from the signature check.
// Sets plus_until on checkout/renewal and clears it when the subscription ends.
import Stripe from 'npm:stripe'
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
