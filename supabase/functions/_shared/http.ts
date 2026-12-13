import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'

// Service-role client: bypasses RLS. Never return raw rows from it; shape every response.
export const admin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false, autoRefreshToken: false } },
)

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

export class HttpError extends Error {
  constructor(public status: number, public code: string, public extra: Record<string, unknown> = {}) {
    super(code)
  }
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
}

export async function playerId(req: Request): Promise<string> {
  const token = req.headers.get('Authorization')?.replace(/^Bearer /, '')
  if (!token) throw new HttpError(401, 'not_signed_in')
  const { data, error } = await admin.auth.getUser(token)
  if (error || !data.user) throw new HttpError(401, 'not_signed_in')
  return data.user.id
}

// Wraps a function body: CORS preflight, zod input validation, uniform errors.
// Internal error details are logged server-side, never sent to the client.
export function serve<S extends z.ZodTypeAny>(schema: S, fn: (input: z.infer<S>, req: Request) => Promise<unknown>) {
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
    if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
    try {
      const parsed = schema.safeParse(await req.json().catch(() => ({})))
      if (!parsed.success) return json({ error: 'bad_input' }, 400)
      return json(await fn(parsed.data, req))
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.code, ...e.extra }, e.status)
      console.error(e)
      return json({ error: 'server_error' }, 500)
    }
  })
}

// Throws on a Supabase error so callers can use `must(await query)`.
export function must<T>(res: { data: T; error: unknown }): T {
  if (res.error) throw res.error
  return res.data
}

export async function signedUrls(paths: (string | null)[], expiresIn = 3600): Promise<Map<string, string>> {
  const real = [...new Set(paths.filter((p): p is string => !!p))]
  const out = new Map<string, string>()
  if (!real.length) return out
  const { data } = await admin.storage.from('media').createSignedUrls(real, expiresIn)
  for (const d of data ?? []) if (d.path && d.signedUrl) out.set(d.path, d.signedUrl)
  return out
}

export { z }
