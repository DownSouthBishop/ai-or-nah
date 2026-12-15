// create_checkout: Stripe Checkout for AI or Nah Plus (monthly) or a Party Pack game night ($4.99,
// one time). Returns a URL to redirect to.
import { admin, HttpError, must, playerId, serve, z } from '../_shared/http.ts'
import { billingConfigured, PLUS_PRICE_CENTS, stripe } from '../_shared/stripe.ts'

const PARTY_PRICE_CENTS = Number(Deno.env.get('PARTY_PRICE_CENTS') ?? '499')

serve(z.object({ kind: z.enum(['plus', 'party']).default('plus') }), async ({ kind }, req) => {
  const uid = await playerId(req)
  if (!billingConfigured()) throw new HttpError(503, 'billing_not_configured')
  const player = must(await admin.from('players').select('stripe_customer_id, plus_until').eq('id', uid).single())
  if (kind === 'plus' && player.plus_until && new Date(player.plus_until) > new Date()) throw new HttpError(409, 'already_plus')

  let customer = player.stripe_customer_id
  if (!customer) {
    // Only the player id goes to Stripe; Stripe Checkout collects the email itself.
    customer = (await stripe().customers.create({ metadata: { player_id: uid } })).id
    must(await admin.from('players').update({ stripe_customer_id: customer }).eq('id', uid))
  }

  const app = Deno.env.get('APP_URL') ?? 'http://127.0.0.1:5173'
  if (kind === 'party') {
    // One game night. The webhook credits it once the payment succeeds (metadata.kind = party).
    const party = await stripe().checkout.sessions.create({
      mode: 'payment',
      customer,
      client_reference_id: uid,
      metadata: { kind: 'party', player_id: uid },
      line_items: [{ quantity: 1, price_data: { currency: 'usd', unit_amount: PARTY_PRICE_CENTS, product_data: { name: 'AI or Nah? Party Pack: one game night' } } }],
      success_url: `${app}/host?party=bought`,
      cancel_url: `${app}/host?party=cancelled`,
    })
    return { url: party.url }
  }

  const session = await stripe().checkout.sessions.create({
    mode: 'subscription',
    customer,
    client_reference_id: uid,
    line_items: [{
      quantity: 1,
      price_data: {
        currency: 'usd',
        unit_amount: PLUS_PRICE_CENTS,
        recurring: { interval: 'month' },
        product_data: { name: 'AI or Nah Plus' },
      },
    }],
    success_url: `${app}/you/plus?checkout=success`,
    cancel_url: `${app}/you/plus?checkout=cancelled`,
  })
  return { url: session.url }
})
