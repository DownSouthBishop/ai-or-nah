# WIG entity scaffold: AI or Nah?

Status: draft, updated 2026-12-14. Open decision: the domain (owner, issue #8).

## 1. Entity brief
- **Name:** AI or Nah?
- **Domain:** consumer media-literacy game; scam and synthetic-media awareness
- **Audience:** adults 18+; secondary audience is older relatives via parents mode
- **Problem solved:** people can't tell AI fakes and scams from real content; two minutes a day of practice with verified tells
- **Domain name:** owner to choose (issue #8)

## 2. Brand separation
Own name, logomark, palette (ink / hard / paper themes) and voice ("short, wry, never preachy"). No shared identity with SkyforgeAI, Bioneer Fitness or RespondFall.

## 3. Data boundary
- **Owns:** player accounts (anonymous-first), swipes and confidence, item media and provenance, tells, groups, hard-mode attempts, events.
- **Never touches:** any other WIG entity's data. No health data (Bioneer), no emergency data (RespondFall).
- Dataset exports include only players with `share_data_opt_in = true`.

## 4. Model assignment
- Vault bot (hard mode) and level-5 judge: Claude API, dedicated API key for this entity only.
- No other LLM calls in the product.

## 5. Infrastructure scope
- Backend: Supabase org "AI or Nah" (`ivecljjsrbkqcbpnsllo`), project `ai-or-nah` (`qqhbgjzntveookubeggz`, us-east-1):
  Postgres + RLS, anonymous-first auth, private media storage, edge functions, pg_cron, realtime.
- Code: private GitHub repo `DownSouthBishop/ai-or-nah` (collaborator: KaiyzerCal).
- Frontend hosting: a static host with SPA fallback (the build is plain files in `dist/`). Recommended:
  Cloudflare Pages or Vercel, both free at launch scale. Decision tracked in GitHub issue #8.
- Domain: owner to choose (issue #8). It becomes the Supabase Auth Site URL and the `APP_URL` secret.

## 6. Cost audit (approved spend exception to WIG $0 default, 2026-12-11)
Estimates, not quotes. Model prices are Anthropic's published rates (Nov 2026); the others are
typical list prices. Verify each before relying on it.

| Item | Est. monthly | How it was estimated |
|---|---|---|
| Supabase | $0 now, $25 at launch | The free tier pauses idle projects and has no backups, so move to Pro before real players. Pro covers 100k monthly active users and 250 GB egress; media is small (photos max 1600px WebP, voice max 60s). |
| Claude API (Haiku 5.5) | about $0.25 per 1,000 vault messages | $0.10 per 1M input and $0.50 per 1M output tokens. A message is roughly 800 input + 300 output tokens, so about $0.00025. Level 5 adds a judge call (about double). Capped at 5 failed attempts per level per player per day, 20 per minute. Worst case: 1,000 daily hard-mode players x 5 messages x 30 days = 150k messages, about $40. |
| Stripe | about 10.5% of Plus revenue | 2.9% + $0.30 per charge is $0.42 on each $3.99 payment, leaving $3.57. |
| Hosting | $0 | Free tiers cover a static site at launch scale. |
| Domain | about $1 ($10 to $15 a year) | Typical .com registration. |
| Email (SMTP) | $0 to $20 | Free tiers usually cover a few thousand auth emails a month; paid plans start near $20. |
| **Total at launch** | **about $26 to $90** | Mostly Supabase Pro plus hard-mode use. Breaks even at roughly 8 to 25 Plus subscribers. |
