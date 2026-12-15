# Domain and email sender (#8, #11): click-by-click

Do these in order. Total about 1-2 hours plus DNS wait. Costs: domain ~$10-15/yr, Resend free tier,
Supabase Pro ~$25/month.

## 1. Buy the domain (#8)
1. Cloudflare dashboard (the owner's account, or ask Chris to add you) → **Domain Registration →
   Register Domains**. Buying it in Cloudflare means DNS is already set up.
2. Pick a short name (e.g. `aiornah.app` / `aiornah.com` if available). Agree it with Chris first.

## 2. Point it at the app
1. Cloudflare → **Workers & Pages → ai-or-nah → Custom domains → Set up a custom domain** → enter the
   domain (and `www.` if wanted). Wait until it shows **Active** (minutes).
2. Open `https://<domain>` on your phone and play one round.

## 3. Update Supabase (Owner access)
1. **Authentication → URL Configuration**:
   - Site URL: `https://<domain>`
   - Redirect URLs: add `https://<domain>/**` (keep `https://ai-or-nah-pk0.pages.dev/**` and
     `http://127.0.0.1:5173/**` for now).
2. **Edge Functions → Secrets**: set `APP_URL` = `https://<domain>` (no trailing slash).
3. Stripe (once #7 is done): nothing to change; the webhook points at Supabase, not the domain.

## 4. Email sender with Resend (#11)
1. Sign up at resend.com → **Domains → Add domain** → use a subdomain like `mail.<domain>`.
2. Resend shows DNS records (SPF/TXT, DKIM, MX). Add each one in Cloudflare → your domain → **DNS →
   Records**. Set them to **DNS only** (grey cloud), not proxied.
3. Back in Resend click **Verify**; wait until it says Verified.
4. Resend → **API Keys → Create** (permission: Sending access). Copy it once into your password manager.
5. Supabase → **Authentication → Emails → SMTP Settings → Enable custom SMTP**:
   - Host `smtp.resend.com`, port `465`, username `resend`, password = the Resend API key
     (type it straight into Supabase; never paste it into chat or email)
   - Sender email `hello@mail.<domain>`, sender name `AI or Nah?`
6. Supabase → **Authentication → Rate limits**: raise "emails per hour" (e.g. 100) now that it's custom.

## 5. Show the code in sign-in emails
Supabase → **Authentication → Emails → Templates → Magic Link** → add:
`<p>Your code: <strong>{{ .Token }}</strong></p>` → Save.
Test: on a phone, first screen → "Have an account? Sign in" → enter an email that is **not** on the
Supabase team → the email arrives with an 8-digit code.

## 6. Supabase Pro
Supabase → Organization **AI or Nah** → **Billing → Change plan → Pro**. Do this before the pilot
(Pro has no project pausing, daily backups, and higher limits). Confirm with Chris who pays.

## Done when
- [ ] `https://<domain>` loads the app, share links use the new domain
- [ ] A non-team email receives a sign-in code
- [ ] Supabase org is on Pro
