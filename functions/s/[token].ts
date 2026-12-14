// Link previews for shared rounds (/s/:token). iMessage, WhatsApp and Slack don't run JavaScript,
// so the score goes into the page's Open Graph tags here, on Cloudflare, before the SPA loads.
// Only who shared and their score are public (get_share); the items and answers never appear.
// ponytail: one brand image (public/og.png) for every share; render a per-round card if previews need more pull.
const GET_SHARE = 'https://qqhbgjzntveookubeggz.supabase.co/functions/v1/get_share'
const DESCRIPTION = 'Scam texts, cloned voices and AI photos. Ten a day, two minutes. Can you tell?'

type Share = { sharer_name: string; score: number; total: number }

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export const onRequestGet = async ({ request, params, env }: {
  request: Request; params: { token: string }; env: { ASSETS: { fetch: (r: Request | URL) => Promise<Response> } }
}) => {
  const url = new URL(request.url)
  const page = await env.ASSETS.fetch(new URL('/', url))
  let share: Share | null = null
  try {
    const r = await fetch(GET_SHARE, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: params.token }),
    })
    if (r.ok) share = await r.json()
  } catch { /* preview falls back to the plain page */ }

  const title = share ? `${share.sharer_name} got ${share.score}/${share.total} on AI or Nah?` : 'AI or Nah? Get harder to scam in two minutes a day'
  const tags = [
    ['og:type', 'website'], ['og:site_name', 'AI or Nah?'], ['og:title', title], ['og:description', share ? `Scam texts, cloned voices and AI photos. Ten a day, two minutes. Can you beat ${share.score}/${share.total}?` : DESCRIPTION],
    ['og:url', url.href], ['og:image', `${url.origin}/og.png`], ['og:image:width', '1200'], ['og:image:height', '630'],
    ['og:image:alt', 'AI or Nah? Get harder to scam.'],
  ].map(([p, c]) => `<meta property="${p}" content="${esc(c)}" />`)
    .concat(`<meta name="twitter:card" content="summary_large_image" />`)
    .join('')

  // @ts-expect-error HTMLRewriter is a Cloudflare runtime global
  return new HTMLRewriter()
    .on('title', { element: (el: { setInnerContent: (s: string) => void }) => el.setInnerContent(title) })
    .on('meta[name="description"]', { element: (el: { setAttribute: (k: string, v: string) => void }) => el.setAttribute('content', DESCRIPTION) })
    .on('head', { element: (el: { append: (s: string, o: { html: boolean }) => void }) => el.append(tags, { html: true }) })
    .transform(page)
}
