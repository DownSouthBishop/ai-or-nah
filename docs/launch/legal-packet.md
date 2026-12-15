# Legal packet for the lawyer (#12)

**DRAFTS ONLY.** Everything below was written without a lawyer, to save the lawyer time. Nothing here
should be published or signed until a lawyer has reviewed and corrected it. Jurisdiction, company name,
and contact details are placeholders in `<angle brackets>`.

## 1. Questions for the lawyer
1. **Voice and likeness release** (§5): does it validly cover recording, AI cloning, commercial use in a
   game, and the right to withdraw? Is a minimum payment needed for it to be binding where we are?
2. **Real scam texts**: we adapt patterns from public scam reports, replacing brands, numbers and links
   with invented ones. Any copyright or defamation risk? Are invented brand names that resemble real ones
   (e.g. "Northfield Bank") a trademark risk?
3. **Stock / AI images**: we use our own photos and AI images from Flux.1 schnell (Apache 2.0) or SDXL.
   Anything to watch in those licenses for commercial use?
4. **Data opt-in**: "Let my answers help improve detectors" is **on by default** (`share_data_opt_in`
   defaults to true). Is a default-on toggle acceptable where we'll launch (US states, EU/UK if any)?
   If not, we switch the default to off — a one-line change.
5. **18+ gate**: a self-declared "I am 18 or older" button. Enough? Any need for parental-consent flows
   given "Protect your parents" and Scam Night marketing?
6. **Hard mode**: player messages to the vault bot are sent to Anthropic (Claude) and stored
   (`hard_attempts`). Disclosure wording? Retention period?
7. **Payments**: Plus ($3.99/month subscription) and Party Pack ($4.99 one-off) via Stripe. Auto-renewal
   disclosure and cancellation wording requirements (e.g. state auto-renewal laws)?
8. **Scam Night kit enquiries**: we store name, organisation, email and message (`leads`). Marketing
   consent wording?
9. Do we need a company entity before taking payments? Who is the "data controller"?

## 2. What data the app collects (facts for the privacy policy)

| Data | Why | Where |
|---|---|---|
| Anonymous player ID (no sign-up needed) | Play, streaks, stats | Supabase (US East) |
| Email (only if the player saves progress or signs in) | Sign-in codes | Supabase Auth |
| Display name, handle, time zone | Leaderboards, daily timing | `players` |
| Answers, confidence, response time per item | Scoring, item difficulty, research if opted in | `swipes`, `sessions` |
| Device hash (salted, one-way) | One daily per device, anti-cheat | `sessions.device_hash` |
| Push subscription (browser endpoint) | Daily reminder, only if turned on | `push_subscriptions` |
| Group membership, Scam Night nickname/team | Groups and live games | `group_members`, `live_players` |
| Reports about items | Moderation | `reports` |
| Hard mode messages and bot replies | Hard mode, review | `hard_attempts`; sent to Anthropic |
| Stripe customer ID (no card details) | Plus and Party Pack | `players`; Stripe holds payment data |
| Enquiry form (name, org, email, message) | Scam Night sales | `leads` |
| Event analytics (screen and action names) | Funnels, fixing problems | `events` |

**Processors:** Supabase (database, auth, functions), Cloudflare (hosting), Stripe (payments), Anthropic
(hard mode), Resend (email, once set up). No ads, no selling data.
**Deletion:** Settings → Account → delete account removes the player and everything linked to them, and
cancels Plus billing first. **Export:** opted-in answers are exported for research without names, emails
or device data.

## 3. Draft privacy policy (for the lawyer to correct)

> **AI or Nah? Privacy Policy** — Last updated <date>
>
> AI or Nah? ("we") is a game that helps people spot scams and AI fakes. This policy explains what we
> collect and why. Contact: <privacy email>.
>
> **What we collect.** You can play without an account; we create an anonymous ID for you. If you save
> your progress or sign in, we store your email address. While you play we store your answers, how sure
> you were and how long you took, your streak and scores, your time zone, and the groups you join. If you
> turn on the daily reminder we store your browser's push address. If you play hard mode, your messages to
> the bot are stored and sent to our AI provider to generate replies. If you buy Plus or a Party Pack, our
> payment provider Stripe handles your card; we only keep a customer ID. We record basic app events (for
> example "finished a round") to fix problems.
>
> **How we use it.** To run the game, keep your progress, send codes and reminders you asked for, process
> payments, stop cheating, and improve the game. If "Let my answers help improve detectors" is on, your
> answers (with no name, email or device information) may be used to research how people and AI detectors
> spot fakes. You can turn it off any time in Settings.
>
> **Who we share it with.** Only service providers that run the app for us: Supabase, Cloudflare, Stripe,
> Anthropic and Resend. We do not sell your data or show ads.
>
> **Your choices.** Turn off reminders or data sharing in Settings. Delete your account in Settings →
> Account; this deletes your data and cancels any subscription. <Add region-specific rights.>
>
> **Age.** AI or Nah? is for people 18 and older.
>
> **Changes.** We'll update this page and the date above if this policy changes.

## 4. Draft terms of use (for the lawyer to correct)

> **AI or Nah? Terms** — Last updated <date>
>
> 1. **Who can play.** You must be 18 or older.
> 2. **What it is.** A game for learning. Verdicts and tells are our best judgement, not a guarantee; if
>    you think a real message is a scam, contact the company or person using a number you already have.
> 3. **Your behaviour.** Don't cheat, automate play, harass others in groups or Scam Night, or try to
>    break the service.
> 4. **Plus.** $3.99 per month, renews automatically until you cancel. Cancel any time in Settings →
>    Manage subscription; you keep Plus until the end of the paid month. <Refund policy.>
> 5. **Party Pack.** $4.99 per game night, one-off. <Refund policy.>
> 6. **Content.** The photos, voices and messages in the game are made or licensed by us; brands, people
>    and phone numbers in them are invented. Don't copy them for other uses.
> 7. **Liability.** <Lawyer to draft.>
> 8. **Changes and contact.** <Lawyer to draft.>

## 5. Draft voice and likeness release (for readers and photo subjects)

> **Voice Recording and AI Voice Release — AI or Nah?**
>
> I, <full name> ("Reader"), agree that <company> ("we") may:
> 1. Record my voice reading scripts we provide.
> 2. Create an AI copy ("clone") of my voice using a third-party tool (currently ElevenLabs) and use it to
>    generate the same or similar scripts.
> 3. Use the recordings and AI-generated clips in the AI or Nah? game, its marketing, and training
>    materials, worldwide, for <period / perpetually>.
>
> We will **not**: use my name, use my voice or its clone for anything other than AI or Nah?, make it say
> anything outside the scripts I have seen, or sell or share the clone with anyone else. Some scripts are
> written as scam calls; I understand they are for teaching people to spot scams.
>
> We will identify me only by a reader code (e.g. R01). I may ask to withdraw at any time by emailing
> <email>; we will stop using new clips within <30> days and delete the voice clone. Clips already in
> players' history or exports may remain.
>
> Payment: <amount or "none">. I am 18 or older.
>
> Signed: ____________ Date: ________ Reader code: ____
> For <company>: ____________ Date: ________

## 6. Product changes that may follow the review (not done yet)
- Add `/privacy` and `/terms` pages and link them from the first screen, Settings and checkout
  (the app has neither today).
- Possibly default `share_data_opt_in` to off.
- Possibly add a retention limit for `hard_attempts`.
