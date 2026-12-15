# Pilot plan and tell study (#13, item B)

## Goal
Two weeks, 20-30 real people on their own phones, to (1) find what breaks or confuses, (2) read the
first-session and daily funnels, (3) collect real evidence for each tell so it can be "verified".

## Before it starts (blockers)
- Content: at least 14 days of dailies (140 items with no repeats) **or** shorten the pilot to match the
  content you have. Each daily is 3 photo, 3 voice, 4 text.
- Domain + email sender (#8, #11): testers must get sign-in codes. Without them, testers play anonymously
  and lose progress if they switch phones.
- Do **not** wipe (#10) before the pilot: the pilot runs on the current project, the wipe comes after.
  Exception: the tests (`npm run test:e2e`, backend tests) must not be run once testers have started.

## Recruiting (20-30 people)
- Mix on purpose: ~1/3 aged 18-30, 1/3 30-55, 1/3 55+ (parents mode and the scams-first pitch target
  older players). Both iPhone and Android.
- Ask friends, family, a parents' group, a local senior center or library tech class.
- Each tester is told: it's a test, answers are anonymous, they can quit any time, 18+ only.

### Invite message (send by text or email)
> Hey! I'm helping test a new phone game called AI or Nah? — it teaches you to spot scams and AI fakes in
> about 2 minutes a day. Would you play it once a day for two weeks and tell me what's confusing?
> Open this on your phone: <APP URL>. On iPhone, tap Share → Add to Home Screen so the daily reminder works.
> Reply "in" and I'll add you to the tester group.

## Running it
| Day | What |
|---|---|
| 0 | Send invite. Testers join the "Pilot" group in the app (Groups) so the leaderboard works. |
| 1 | Check `/admin/stats` funnel: how many finished the first session? Where did they drop? |
| 1-14 | Daily play. Check `/admin/moderation` every day for reports. Fix or retire bad items. |
| 3 | Ask: did the daily reminder arrive? (iPhone needs Add to Home Screen first.) |
| 7 | Short check-in (questions below). |
| 14 | Final survey, export answers, compute tell evidence. |

### Check-in questions
1. What was confusing the first time you opened it?
2. Was any item unfair or wrong? Which?
3. Did any "tell" actually change how you'd react to a real text or call?
4. Did the reminder show up? Did you play because of it?
5. Would you pay $3.99/month for Plus? Why or why not?
6. Would you play this with your parents or a group (Scam Night)?

## Tell study (to verify the 12 tells with real evidence)

The database rule: a tell is verified only with evidence = test set size, accuracy **with** the tell,
accuracy **without** it, a date, and a gap of at least 10 points.

**Design (simple A/B):**
1. Split testers into two groups at random (A and B). Put them in two app groups ("Pilot A", "Pilot B")
   so answers can be separated by group membership.
2. Before a tell's test items come up, group A gets a 1-line lesson on that tell (text them the tell's
   explanation and action from the Learn page). Group B gets nothing.
3. Rotate: next tell, swap which group is taught, so both groups are taught half the tells.
4. Need about **40+ answers per tell per group** on items that carry that tell. With 25 testers that's
   ~2 items per tell per person — plan the dailies so each tell appears at least twice over the pilot.
5. Accuracy with = % correct in the taught group; without = % correct in the untaught group.
   Gap ≥ 10 points → enter the evidence in `/admin/tells`. Under 10 → the tell is not verified: rewrite it
   or drop it.

**Enter in `/admin/tells`** (the editor's fields): test set size, accuracy with the tell (%), accuracy
without it (%), date. The editor shows the gap; tick Verified only if it is at least the minimum (10).

**After the pilot:** the wipe (#10) clears tells too, so keep the evidence numbers in this doc or a sheet
and re-enter them after the reset.

## Success bar for launch
- ≥ 70% of testers finish the first session; ≥ 50% play on 5+ of 14 days.
- No item reported as wrong more than once that is still live.
- At least 8 of 12 tells verified with real evidence (an item can't go live without a verified tell).
- Reminders confirmed on at least one iPhone and one Android.
