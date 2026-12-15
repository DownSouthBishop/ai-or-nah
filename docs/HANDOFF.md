# AI or Nah? Handoff brief (updated December 14, 2026, evening)

For KaiyzerCal, written so an assistant can break it down. It covers what the product is, what is built,
what is left before launch, the exact steps for each item, and the rules to follow. No keys or passwords
are in this document; they live in Supabase (you have Owner access).

---

## 1. The product in one paragraph

AI or Nah? is a phone-first web game that makes people harder to scam in two minutes a day. Players swipe
photos, voice clips and text messages: "AI or real?" or "scam or legit?". They drag further when they are
more sure. After each answer they see the verdict and one verified "tell" (a clue that really helps, such as
"Urgency" or "Odd hands"). Everyone gets the same ten items a day (the daily), plus practice, friend
head-to-heads, groups with a live leaderboard, a parents mode, a hard mode against an AI "vault" bot, and a
paid Plus tier ($3.99/month) with history charts.

## 2. Where things are

| What | Where |
|---|---|
| Live app | https://ai-or-nah-pk0.pages.dev (try it on your phone; "Add to home screen" installs it) |
| Code | GitHub `DownSouthBishop/ai-or-nah` (you have write access) |
| Backend | Supabase project `ai-or-nah` (ref `qqhbgjzntveookubeggz`), you are Owner |
| Hosting | Cloudflare Pages project `ai-or-nah` (owner's Cloudflare account) |
| Admin console | `/admin` on the live app; sign in with your email (magic link). You are an admin |
| Task list | GitHub issues #6 to #14 (all assigned to you) |

### Signing in to the admin console (your account and admin role already exist)

1. On a computer or your phone, go to **https://ai-or-nah-pk0.pages.dev/admin**
2. Enter `caljohnathon@gmail.com` and tap **Send sign-in link**.
3. Open the email on the same device and tap the link (it expires after about an hour; just send a new one).
4. You land on **Items**. The other pages: Tells, Daily, Moderation, Stats.

Publishing needs two admins: you cannot publish an item you created, so the owner reviews yours and you
review theirs. The older "You have been invited" email can be ignored if it expired.
| Setup guide | `docs/ONBOARDING.md` (run locally, play, admin access) |
| Backend reference | `docs/BACKEND.md`; costs in `docs/ENTITY.md`; deploy and keys in `README.md` |

## 3. What is built (all live and tested)

- Game: swipe with confidence, reveals with tells, first session, daily, practice, revisit, friend rounds,
  share cards and link previews, groups with live leaderboard, Learn and You pages, ranks, streaks, freezes.
- Modes: parents (plain scam-or-legit), hard (vault bot, five levels), Plus (Stripe checkout and portal).
  Home shows Practice, Groups, Protect your parents and Hard mode cards from the start.
- Positioning: scams first. The daily is 3 photo, 3 voice, 4 text; copy and link previews lead with
  "Get harder to scam".
- Admin: items editor (media metadata stripped, two-admin publish rule, "Preview as player"), tells with
  evidence rules, daily sets, moderation of reports, stats and funnels.
- Platform: anonymous play with email upgrade, player sign-in on any device (email code: "Have an account?
  Sign in" on the first screen, You page, Settings > Account, plus Sign out), light/dark mode, installable app, offline screen, daily
  reminder push notification, time-zone prompt, text that scales with phone font size, accessibility checks.
- Scam Night: big-screen host mode (`/host`), phones join at `/join`, the kit page (`/kit`) with an enquiry form,
  a printable host script and fridge card, and Admin → Sales to read enquiries and grant host passes or Plus.
- Party Pack ($4.99 a game night): Last One Standing and Teams modes, with names on the screen. Checkout
  works once the Stripe keys are added (#7); until then, grant game nights in Admin → Sales.
- Tests: 27 unit, 21 backend, 32 browser tests.

## 4. What is left before launch

Ordered by what unblocks the most. Each has a GitHub issue with the same details.

### A. Real content (#9): the biggest job, and urgent
- **Why urgent:** the 12 sample items are used up and no item repeats within 60 days, so no new daily can
  be built. Until there is content, players only see Practice.
- **Launch target:** about 150 items (45 photos, 45 voice clips, 60 texts), roughly half AI and half real
  per type, and about 30 "gold" items (answer beyond doubt). Long term about 600 (9 new per day).
- **Every item needs:** six provenance fields (source, generator, verified_by, license, consent,
  created_on), the safety checklist, a verified tell, the correct answer, and a second admin to publish
  (the person who created it cannot publish it).
- **Sourcing that works:**
  - Photos, AI: open models run locally (Flux.1 schnell, SDXL) or a paid generator. Real: your own phone
    photos (keep the untouched original as proof). No identifiable real faces without a signed release.
  - Voice: record consenting people, and clone only people who signed a release that covers AI cloning.
    ElevenLabs works; avoid XTTS-v2 and F5-TTS (their licenses forbid commercial use).
  - Texts: real scam texts from public reports, but swap real brands for invented ones, phone numbers for
    555 numbers, and links for non-working domains. Legit and "real person" texts written by the team.
  - Best technique: matched pairs (a real photo and an AI version of the same scene; a person's real voice
    and their clone reading the same script).
- **How to enter:** `/admin/items` → New item. About 5 to 10 minutes per item.

### B. Tell evidence (part of #9 and #13)
- A tell can only be "verified" with evidence: test set size, accuracy with the tell, accuracy without it,
  a date, and a gap of at least 10 points. Items cannot go live without a verified tell.
- The 12 current tells show as verified only because of test data. After the wipe (item G) they need real
  evidence. Plan: in the pilot, teach half the testers a tell and compare accuracy (about 40+ answers per tell).

### C. Hard mode (#6): needs an Anthropic API key
- Add `ANTHROPIC_API_KEY` in Supabase → Edge Functions → Secrets. Then play `/hard` and tune the five vault
  levels (their secrets and rules are in the `hard_levels` table).

### D. Plus payments (#7): needs Stripe test keys
- In Stripe (test mode): add `STRIPE_SECRET_KEY` to Supabase secrets; create a webhook to
  `https://qqhbgjzntveookubeggz.supabase.co/functions/v1/stripe_webhook`; add its signing secret as
  `STRIPE_WEBHOOK_SECRET`. Test a purchase with card 4242 4242 4242 4242, then restore and cancel.

### E. Custom domain (#8): now a launch blocker, together with F
- Hosting is done. The domain is also needed to send email (F). Buy a domain, add it in Cloudflare Pages → Custom domains, then update Supabase Auth
  Site URL and redirect URLs and the `APP_URL` secret to the new domain.

### F. Email sender and plan (#11): launch blocker
- Supabase's built-in sender only delivers to the project team, about 2 emails an hour. Until a custom
  sender is connected, real players cannot receive sign-in codes or "save your progress" emails.
- Steps: buy the domain (E), create a Resend account (free tier is enough for the pilot) and add its DNS
  records in Cloudflare, then enter the SMTP details in Supabase → Authentication → Emails → SMTP settings.
- Then edit the **Magic Link** email template and add `<p>Your code: <strong>{{ .Token }}</strong></p>` so
  the email shows the 8-digit code (templates are locked until a custom sender is set up).
- Move the Supabase org to Pro (about $25/month) before real players arrive.

### G. Wipe test data (#10): last step before launch
- `supabase db reset --linked`, then load the real content. A reset also clears Vault: re-create the
  `push_cron_secret` Vault secret with the `PUSH_CRON_SECRET` value or daily reminders stop (README has the steps).

### H. Legal review (#12)
- Privacy policy, terms, the 18+ gate, the data opt-in wording, and the voice and likeness release form.
  Questions for the lawyer: release wording, stock photo licenses, using cleaned-up real scam texts.

### I. Pilot with 20 to 30 people (#13)
- Real players on real phones. Watch the first-session and daily funnels in `/admin/stats`, collect
  reports in `/admin/moderation`, and run the tell study (item B). Also confirm the daily reminder arrives
  on a real phone (on iPhone, the app must be added to the home screen first).

## 5. Rules to follow

1. Never paste keys or passwords into chat, email, issues or code. Use Supabase secrets or a password manager.
2. Do not run `supabase config push` to "preview" changes: it applies them immediately.
3. The tests create players and change data on the live Supabase project. Do not run them once real
   players exist (use a separate project then).
4. Deploy the site from a folder outside the repo (see README), with a copy of the `functions/` folder.
5. No real brands, real phone numbers, real private people, or public-figure likenesses in content.
6. Work on a branch and open a pull request; the owner merges to `main`.

## 6. Suggested order for you

1. Read `docs/ONBOARDING.md` (#14), run the app locally, and play the live one on your phone.
2. Set up the Stripe test keys (D) and the Anthropic key (C) with the owner. Each takes about 10 minutes.
3. Start content (A): 10 items of each type first, then scale up.
4. Plan the pilot (I) and the tell study (B); send the legal list (H) to a lawyer.
5. Domain and email sender (E, F) early: they block real players from signing in. Then wipe and launch (G).

## 7. Glossary

- **Tell:** a clue that helps spot a fake, shown after each answer. Only verified tells are taught.
- **Gold item:** an item whose answer is beyond doubt, used to check player quality.
- **Daily:** the same ten items for everyone each day (3 photo, 3 voice, 4 text; texts and voice lead because that is where people lose money; item 10 is the
  previous days' hardest).
- **Provenance:** where an item came from and how it was made, required to publish.
- **Edge function:** server code on Supabase that the app calls (scoring, rounds, payments).
- **RLS:** database rules that stop players reading anything they shouldn't, such as answers.
