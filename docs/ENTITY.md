# WIG entity scaffold: AI or Nah?

Status: draft, 2026-12-13. Fill the TODOs before launch.

## 1. Entity brief
- **Name:** AI or Nah?
- **Domain:** consumer media-literacy game; scam and synthetic-media awareness
- **Audience:** adults 18+; secondary audience is older relatives via parents mode
- **Problem solved:** people can't tell AI fakes and scams from real content; two minutes a day of practice with verified tells
- **Domain name:** TODO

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
- Hosted: Supabase org "AI or Nah" (`ivecljjsrbkqcbpnsllo`), project `ai-or-nah` (`qqhbgjzntveookubeggz`, us-east-1).
- Code: private GitHub repo `DownSouthBishop/ai-or-nah`.
- Frontend hosting: TODO.

## 6. Cost audit (approved spend exception to WIG $0 default, 2026-12-11)
| Item | Est. monthly | Notes |
|---|---|---|
| Supabase | TODO | Free tier possible early; Pro when live |
| Claude API | TODO | Hard mode only; rate-limited 20/min/player |
| Stripe | % of revenue | Plus subscriptions |
| Hosting + domain | TODO | |
