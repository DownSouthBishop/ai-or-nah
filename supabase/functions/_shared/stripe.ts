import Stripe from 'npm:stripe'
import { admin, HttpError, must } from './http.ts'

// Created on first use: building it without a key throws at import time, which would
// crash every function that imports this file (account deletion included).
let client: Stripe | null = null
export const billingConfigured = () => !!Deno.env.get('STRIPE_SECRET_KEY')
export function stripe(): Stripe {
  if (!billingConfigured()) throw new HttpError(503, 'billing_not_configured')
  client ??= new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, { httpClient: Stripe.createFetchHttpClient() })
  return client
}

// Price lives in one env setting so it can change without a client deploy.
export const PLUS_PRICE_CENTS = Number(Deno.env.get('PLUS_PRICE_CENTS') ?? '399')

// End of the paid period, wherever this API version puts it.
function periodEnd(sub: Stripe.Subscription): number | null {
  const s = sub as unknown as { current_period_end?: number; items?: { data?: { current_period_end?: number }[] } }
  return s.current_period_end ?? s.items?.data?.[0]?.current_period_end ?? null
}

// Write plus_until from the customer's subscriptions: the latest active period end, or null.
export async function syncPlus(customerId: string): Promise<string | null> {
  const subs = await stripe().subscriptions.list({ customer: customerId, status: 'all', limit: 10 })
  const ends = subs.data
    .filter((s) => s.status === 'active' || s.status === 'trialing' || s.status === 'past_due')
    .map(periodEnd).filter((e): e is number => !!e)
  const plusUntil = ends.length ? new Date(Math.max(...ends) * 1000).toISOString() : null
  must(await admin.from('players').update({ plus_until: plusUntil }).eq('stripe_customer_id', customerId))
  return plusUntil
}
