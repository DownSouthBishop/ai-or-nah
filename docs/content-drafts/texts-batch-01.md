# Text items, batch 01 (drafts for /admin/items)

Ten `text` items, `scam_or_legit`: 5 scam, 5 legit. Brands are invented, phone numbers are 555 numbers and
links use `.example` (a domain that can never resolve), per HANDOFF rule 5. Scam texts are modelled on
patterns from public scam reports; legit texts were written by the team.

Provenance (same for all ten unless noted):
`source`: team-written (scams adapted from public report patterns) · `generator`: none (human-written) ·
`verified_by`: KaiyzerCal · `license`: original work, owned by AI or Nah? · `consent`: n/a (no real person) ·
`created_on`: 2026-12-15

Tell slugs are the existing 12. "Phrases" goes in `tell_annotation` as `{"phrases": [...]}`.

| # | Caption | Text body | Answer | Tell | Phrases | Diff | Gold |
|---|---|---|---|---|---|---|---|
| 1 | Text from an unknown number | Hey it's Jordan, new phone! Old one got stolen at the gym 😩 Save this number. Also kind of embarrassing but can you spot me $200 till Friday? My bank app is locked on the new phone | scam | new-number | "new phone", "can you spot me $200" | 1 | yes |
| 2 | Text from "Northfield Bank" | NORTHFIELD ALERT: A $948.12 charge from ElectroMart was flagged. If this was NOT you, reply NO and an agent will call to secure your account. | scam | no-callback | "reply NO and an agent will call" | 4 | no |
| 3 | Text from a toll service | FINAL NOTICE: You have an unpaid toll balance of $6.85. Pay by tonight to avoid a $50 late fee and registration hold: tollpay-statecenter.example | scam | deadline | "by tonight", "$50 late fee" | 3 | no |
| 4 | Text from your "boss" | Are you at your desk? I'm in back to back meetings and need you to grab 4 x $100 Brightcard gift cards for a client. Scratch the backs and send me pics. Keep this between us for now | scam | payment-ask | "gift cards", "Scratch the backs", "Keep this between us" | 1 | yes |
| 5 | Text from a recruiter | Hello! I'm Lena from Talentbridge. Your profile matches a remote role: 60-90 min a day, $300-$800 daily. To activate your account, send a $50 starter deposit in crypto. Reply YES and our coordinator will message you. | scam | payment-ask | "$50 starter deposit in crypto", "$300-$800 daily" | 2 | no |
| 6 | Text from Corvo Delivery | Corvo: Your order from Haldane Home arrives today between 2:00 and 4:00 PM. Track in the Corvo app. Reply STOP to opt out. | legit | fake-domain | "Track in the Corvo app" | 3 | no |
| 7 | Text from Northfield Bank | Northfield Bank: Your verification code is 482916. We will never call or text to ask for this code. Don't share it with anyone. | legit | urgency-secrecy | "We will never call or text to ask for this code" | 2 | yes |
| 8 | Text from your dentist | Brightsmile Dental: Reminder of your cleaning on Thu Dec 18 at 9:30 AM. Reply C to confirm or call us at (555) 014-2290 to reschedule. | legit | payment-ask | "Reply C to confirm" | 2 | yes |
| 9 | Text from your sister (saved contact) | ok so the flight lands at 6:40 not 6:10, sorry!! can you still grab me? I'll buy dinner | legit | new-number | (saved contact, nothing asked but a ride) | 1 | yes |
| 10 | Text from Lumen Energy | Lumen Energy: Your December bill of $112.40 is ready. It's due Jan 8. View and pay in your Lumen account; we never ask for payment by text link. | legit | deadline | "due Jan 8" (weeks away, no penalty threat) | 4 | no |

## Notes for review

- **Item 5 (resolved Dec 15):** `too-good` is not one of the 12 tells, so the text now makes the
  payment ask explicit (a $50 starter deposit in crypto) and uses `payment-ask`. WhatsApp was removed (real brand).
- Legit items reuse a scam tell as the lesson ("this one is legit because it does NOT do X"), the same
  way seed item 4 (pharmacy, `deadline`) does. Check in "Preview as player" that the reveal reads right.
- Items 2 and 10 are deliberately hard (difficulty 4): 2 sounds helpful but makes you wait for *their* call;
  10 has a due date but no pressure or link.
- Gold candidates (answer beyond doubt): 1, 4, 7, 8, 9.
