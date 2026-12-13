# Backend contracts

All edge functions are `POST` with a JSON body and the player's JWT (anonymous sign-in counts),
except `get_share`, which is public. Errors return `{ error: "<code>" }` with an HTTP status.
Input is validated with zod; bad input returns `400 bad_input`.

**Core rule:** item answers, tells, transcripts and annotations never leave the server before
`submit_swipe` for that item. `items`, `tells`, `item_answers` have RLS with no client policies.

| Function | Input | Returns | Errors |
|---|---|---|---|
| `get_round` | `{kind: first\|daily\|practice\|friend, token?}` | `{session_id, kind, daily_number, total, answered[], items[{id, type, question, position, media_url, text_body, caption, duration_ms}]}` | `404 no_daily`, `409 already_finished {session_id}`, `429 practice_limit`, `404 share_not_found`, `503 no_items` |
| `submit_swipe` | `{session_id, item_id, answer, confidence 0-100, latency_ms}` | `{correct, your_answer, correct_answer, tell{name, explanation, action_text, annotation}\|null, transcript, crowd{votes, pct{<answer>: %}}\|null, learned_new_tell, running_score}` | `404`, `400 answer_does_not_fit_question`, `409 session_finished` |
| `finish_session` | `{session_id}` | `{score, total, grid[bool], rank{name, next_name, progress_pct, answers_needed}, streak, best_streak, calibration{band, n, hit_rate}, weakest_type, tomorrow_teaser{blur_url}\|null}` | `409 unanswered_items` |
| `create_share` | `{session_id}` | `{token, url, fooled{item_id, fooled_pct, blur_url}\|null}` | `404 session_not_finished` |
| `get_share` (public) | `{token}` | `{sharer_name, score, total, daily_id, daily_number}` | `404 share_not_found` |

More functions (same conventions): `get_profile`, `get_learn` (signed in); `hard_mode_chat {level, message}`
→ `{reply, success, attempts_left}` (secret never sent; errors `plus_required`, `level_locked`,
`out_of_attempts`, `slow_down`, `vault_offline`); `create_checkout` → `{url}`; `account {action:
restore|portal|delete}`; `stripe_webhook` (public, signature-verified). `get_round` also accepts
`kind: revisit|parents` and `resume_session_id`, limits 30 session starts a day, skips items whose media
file is missing (files a report), and raises an admin alert when no daily exists.

SQL RPCs (call with `supabase.rpc`, signed in): `create_group(p_name)`, `join_group(p_code)`,
`get_leaderboard(p_group_id, p_daily_id)`. `build_daily(p_days)` is service-role only and runs
nightly at 00:15 UTC via pg_cron.

## Deviations from the spec, on purpose
- **`session_items` table** (not in the spec list): stores each session's items and order. Needed
  for resume, friend rounds and the "never the same item twice" rule.
- **`crowd.pct`** is keyed by answer (`{ai: 38, real: 62}`) instead of `nah_pct`/`ai_pct`, so the
  same shape works for scam-or-legit.
- **`submit_swipe` is idempotent on first write**: a retry with a different answer returns the
  original result; it never overwrites.
- **Sharer name** shows only if the player set a `display_name` (that is the opt-in), first word only.
- **`hard_attempts`** and `hard_levels` arrive with hard mode in stage 5.

## Rules
Rank, streak, freezes and confidence bands live in `supabase/functions/_shared/rules.ts`
and are tested in `rules.test.ts`.

## Testing
```
npm test                    # unit tests (rules)
supabase start && supabase db reset
npm run test:backend        # integration tests against the local stack
```
