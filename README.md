# AI or Nah?

Mobile-first web game: swipe on photos, voice clips and messages, decide AI or real (or scam or legit), learn one verified tell per answer.

- Spec: [`docs/build-spec.pdf`](docs/build-spec.pdf) (8 build stages, schema, function contracts, tests)
- Screens: [`docs/full-product-canvas.pdf`](docs/full-product-canvas.pdf) (16 screens)
- Entity brief: [`docs/ENTITY.md`](docs/ENTITY.md)

Stack: React + Vite + TypeScript, Tailwind, Supabase (Postgres, auth, storage, edge functions), Stripe, Claude API (vault bot only).

Supabase project ref: `qqhbgjzntveookubeggz` (us-east-1). DB password lives in `.env.local`, never committed.
