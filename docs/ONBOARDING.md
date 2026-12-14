# Onboarding: run, play and administer AI or Nah?

Welcome. This gets you from zero to playing the game and running the admin console on your
own computer, with full access to the code, the database and the admin tools.

## 1. Accept your three invites

| Invite | Arrives as | Gives you |
|---|---|---|
| GitHub | Already accepted | Push access to `DownSouthBishop/ai-or-nah` |
| Supabase org "AI or Nah" | Email from Supabase, role **Owner** | Database, API keys, secrets, logs |
| App admin | Email "You have been invited" from Supabase Auth | Admin role in the app (already granted) |

The app-admin email link expires after about an hour. If it has expired, ignore it: your account
and admin role already exist, and step 5 signs you in with a fresh link.

## 2. Install the tools

- **Node.js 22 or newer** (the project was built on Node 24): https://nodejs.org
- **Git**
- **Supabase CLI**: `npm install -g supabase`
- Google Chrome (the end-to-end tests drive it)

## 3. Get the code and run it

```
git clone https://github.com/DownSouthBishop/ai-or-nah.git
cd ai-or-nah
git checkout gaps-and-security   # newest work; main gets it after the final test run
npm install
cp .env.example .env.local
```

Open `.env.local` and paste the **anon public key** from
Supabase Dashboard → project `ai-or-nah` → Project Settings → API.
(The anon key is public by design; Row Level Security protects the data.)

```
npm run dev
```

Open **http://127.0.0.1:5173**. Use `127.0.0.1`, not `localhost`: sign-in links are only allowed
to return to `127.0.0.1:5173`.

## 4. Play the game

- **http://127.0.0.1:5173/play/first**: the first-visit round. A private window gives you the
  true first-time experience (no sign-up, an 18+ check, three items, a reveal after each).
- After that: Home, the daily ten, practice, Groups, Learn, You, parents mode (`/parents`) and
  hard mode (`/hard`).
- Photos and voice clips show placeholders until real content is uploaded (issue #9).
- Hard mode says "Vault is offline" and Plus says "not open yet" until their API keys are set
  (issues #6 and #7).

**On a phone:** until the app is hosted on a real domain (issue #8), it only runs on your
computer. You can play on a phone on the same Wi-Fi with `npm run dev -- --host` and the
computer's network address (for example `http://192.168.1.20:5173`), but email links will not
work there. A real domain fixes that for everyone.

## 5. Open the admin console

1. Go to **http://127.0.0.1:5173/admin**
2. Enter `caljohnathon@gmail.com`, tap **Send sign-in link**, and open the email on the same computer.
3. You land on **Items**. Also there: Tells, Daily, Moderation, Stats.

Publishing an item needs **two admins**: the creator cannot publish their own item. The other
admin is `skyforgeai.studio@gmail.com`.

## 6. Backend access (after you accept the Supabase Owner invite)

```
supabase login
supabase link --project-ref qqhbgjzntveookubeggz
```

`link` asks for the database password. As an Owner you can reset it yourself in
Project Settings → Database; keep it in `.env.local` as `SUPABASE_DB_PASSWORD` (git ignores
that file). Then:

```
supabase db push --linked                                                   # migrations
supabase functions deploy --use-api --project-ref qqhbgjzntveookubeggz     # edge functions
```

**Do not use `supabase config push` to preview changes.** When it is not interactive it applies
everything at once to the live project.

Secrets for the edge functions (hard mode, Stripe, app URL) go in
Dashboard → Edge Functions → Secrets. The README lists each one.

## 7. Tests

```
npm test               # unit rules (23)
npm run test:e2e       # 24 browser tests in real Chrome against the hosted backend
```

The backend suite needs keys in the environment; see `tests/backend.test.ts`. Tests create
anonymous players and sample data, so never point them at a project with real players. They are
heavy on memory: run the browser suite with `--workers=1` on a laptop.

## 8. Where things are

- **Spec:** `docs/build-spec.pdf` and the screens in `docs/full-product-canvas.pdf`
- **Backend contracts:** `docs/BACKEND.md`
- **Costs and hosting plan:** `docs/ENTITY.md`
- **Your work list:** GitHub issues #1 to #13, assigned to you

Good first issues: **#3** (admin preview) and **#5** (rem type sizes) need no keys. **#6** and
**#7** come right after the API keys are set.
