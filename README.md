# AI or Nah?

Mobile-first web game: swipe on photos, voice clips and messages, decide AI or real (or scam or legit),
learn one verified tell per answer. Behind the game, answers become weighted, opt-in research data.

- Build spec: [`docs/build-spec.pdf`](docs/build-spec.pdf) · Screens: [`docs/full-product-canvas.pdf`](docs/full-product-canvas.pdf)
- **Live:** https://ai-or-nah-pk0.pages.dev (Cloudflare Pages, free; a custom domain can replace it)
- **New here? Start with [`docs/ONBOARDING.md`](docs/ONBOARDING.md).**
- WIG entity brief: [`docs/ENTITY.md`](docs/ENTITY.md) · Backend contracts: [`docs/BACKEND.md`](docs/BACKEND.md)

**Stack:** React 19 + Vite + TypeScript, Tailwind v4, React Router, Supabase (Postgres + RLS, auth,
storage, edge functions, pg_cron), Stripe, Claude Haiku 5.5 (hard mode only).

Supabase project `qqhbgjzntveookubeggz` (us-east-1). DB password in `.env.local`, never committed.

## Run it

```
npm install
cp .env.example .env.local   # then fill VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY
npm run dev                  # http://127.0.0.1:5173
```

## Test it

```
npm test                 # unit: game rules, vault guards (23)
npm run test:backend     # security + flow against a Supabase project (needs SUPABASE_* env, see tests/)
npm run test:e2e         # Playwright in real Chrome against the dev server + hosted backend (23)
```

Tests create anonymous players and sample data. Never point them at a project with real players.

## Deploy the site

```
npm run build
npx wrangler pages deploy dist --project-name ai-or-nah --branch main
```

Run wrangler from a folder outside the repo (pass the full path to `dist`), with a copy of the repo's
`functions/` folder next to it: that is the link-preview function for shared rounds (`/s/:token`).
Inside the repo it
may try to "configure the project" and half-install itself into node_modules; `npm prune` fixes that.
Cloudflare Pages serves the app as a single-page app (unknown paths fall back to index.html).

## Deploy backend changes

```
supabase db push --linked                         # migrations
supabase functions deploy --use-api --project-ref qqhbgjzntveookubeggz
```

Do not use `supabase config push` as a preview: it applies immediately when not interactive.

## Keys to add (Supabase Dashboard → Edge Functions → Secrets)

| Secret | Enables |
|---|---|
| `ANTHROPIC_API_KEY` | Hard mode vault bot (Claude Haiku 5.5) |
| `STRIPE_SECRET_KEY` | Plus checkout, restore, billing portal |
| `STRIPE_WEBHOOK_SECRET` | Plus turning on/off (endpoint: `/functions/v1/stripe_webhook`) |
| `APP_URL` | Production URL for share links and Stripe redirects (defaults to localhost) |
| `PLUS_PRICE_CENTS` | Plus price (default 399). Also set `VITE_PLUS_PRICE` for the label |
| `DEVICE_SALT` | Optional: salt for the daily device hash (defaults to a server secret) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Daily reminder push (set). The public key is also in `src/lib/push.ts` |
| `PUSH_CRON_SECRET` | Lets the hourly job call `send_reminders` (set). Same value as Vault secret `push_cron_secret` |

Without them those features fail gracefully ("Vault is offline", "Plus is not open yet").

## Admins

An admin is a signed-in (non-anonymous) user with a row in `user_roles`:
`insert into user_roles (user_id, role) values ('<auth user id>', 'admin');`
Then sign in at `/admin` with a magic link. Publishing an item needs a second admin.

## Before launch

- Wipe test data: `supabase db reset --linked` (then re-seed real content). A reset also wipes Vault:
  re-create `push_cron_secret` with the `PUSH_CRON_SECRET` value or reminders stop.
- Real media with provenance, verified tells, 20+ gold items, 100 reviewed items, a 14-day daily queue.
- Custom SMTP for auth emails; switch the Supabase org to Pro; set `APP_URL` and the site URL.
- Legal review of privacy policy, terms, 18+ gate and data opt-in wording.

## Scam Night (host mode and kit)

A host opens `/host` on a TV or projector; the room joins at `/join` with a 6-letter code and votes on
phones. A clicker or Space/Right arrow moves it on. Eight items (3 text, 3 voice, 2 photo); answers and
tells reach phones only at the reveal (`live` edge function, realtime ping on `live:<id>`).
Hosting needs a host pass, Plus, or admin. Organisations ask for the kit at `/kit` (enquiries land in
Admin → Sales); after payment, grant the pass in Admin → Sales. Printables: `/kit/script`, `/kit/card`.

**Party Pack** ($4.99 per game night, one-time Stripe checkout): unlocks the party modes for one game.
*Last One Standing* (a wrong or missing answer puts you out; if everyone left misses, all stay in) and
*Teams* (2-4 colour teams, split in turn as people join). Phones can give a name for the screen; a short
blocklist drops rude names and the host can remove any name. The kit (host pass) and admins include the
party modes; Plus covers classic Scam Night only. The webhook credits one game night per paid checkout
(`party_purchases` makes retries safe); admins can also grant game nights in Admin → Sales.
Optional secret: `PARTY_PRICE_CENTS` (default 499).

## Daily reminder

An hourly job (`send-reminders`) sends at most one push a day, at each player's usual start hour
(median of their last 7 daily starts; 7pm until then), skipping anyone who already played or turned
the setting off. The prompt shows once after a finished daily, and turning the setting on in Settings
subscribes that device. On iPhone, push works only after the app is added to the home screen (iOS 16.4+).
