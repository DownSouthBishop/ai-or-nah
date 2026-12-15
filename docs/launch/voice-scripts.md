# Voice clips: 45 items from 24 scripts (#9)

**How it works:** each script is read twice: once by a real, consenting person and once by an ElevenLabs
clone of the same person (made only after they sign the voice release, see `legal-packet.md`). That gives
matched pairs: same words, one real, one AI. Scripts marked **scam/legit** are one recording used as a
`scam_or_legit` item (the voice is real; the question is about the message).

**Target mix (45):** 36 `ai_or_real` (18 pairs from scripts V1-V18) + 9 `scam_or_legit` (V19-V24 plus 3 real
readings of V1, V3, V8 reused as scam items). Roughly half AI, half real.

**Recording rules**
- Phone voice memo is fine; quiet room, phone 20 cm away. Record 2 takes, keep the natural one (breaths,
  small restarts are good: they are the "Flat emotion" tell on the AI side).
- Clip length 6-15 s. Export as m4a or mp3. Keep the untouched original as proof (provenance).
- Clone in ElevenLabs from a separate 1-2 minute sample of the same reader (not these scripts), then
  generate the script. Default settings; do not hand-edit the AI clip.
- Never XTTS-v2 or F5-TTS (non-commercial licenses).
- No real names of real people, real brands or real phone numbers.

**Provenance to enter:** source = "Recorded by team, reader code R01" (codes, not names) · generator =
"none" (real) or "ElevenLabs, voice clone of R01" (AI) · verified_by · license = "Recorded for AI or Nah?
under signed release" · consent = "Signed voice + AI cloning release, R01, <date>" · created_on.

**Tells:** real clips: `even-pacing` (as the lesson "real voices breathe and restart"). AI clips:
`even-pacing`; scam scripts: `urgency-secrecy`, `no-callback`, `payment-ask`, `deadline` as noted.
`tell_annotation` for voice is `{"t_ms": <moment the tell is audible>}`, set after recording.

## Pairs (ai_or_real): read by a real person, then cloned

| # | Reader type | Script | Notes |
|---|---|---|---|
| V1 | Young adult | "Hey, it's me. I can't really talk, my phone's about to die. Can you call me back on this number? It's kind of important." | Also a scam_or_legit item (new number) |
| V2 | Adult | "Hi, just checking you got home okay. Text me when you see this. Love you." | Warm, natural |
| V3 | Older adult | "Hi sweetheart, it's Grandma. Nothing's wrong, I just wanted to hear your voice. Call me when you get a minute." | Also a scam_or_legit item (legit) |
| V4 | Adult | "So I'm at the store and they're out of the big ones. Do you want the two small ones or should I just skip it?" | Everyday, rambly |
| V5 | Adult | "Hey, this is Dana from Brightsmile Dental, calling to confirm your appointment Thursday at nine thirty. See you then." | Office tone |
| V6 | Young adult | "Okay, so funny story. I locked my keys in the car. Again. Don't laugh. Can you bring the spare?" | Laughing mid-line helps the real one |
| V7 | Adult | "Hi, this message is for Sam. Your prescription is ready at the counter. We're open until nine tonight." | Flat business read |
| V8 | Adult | "Mom, it's me. I'm okay, but I really need your help right now. Please call me back as soon as you get this." | Also scam_or_legit (scam, urgency) |
| V9 | Older adult | "I tried the recipe you sent and it came out a little dry. Maybe I left it in too long. Anyway, call me." | |
| V10 | Adult | "Hey, are we still on for Saturday? I can pick up the food if you grab drinks." | |
| V11 | Young adult | "Bro, you will not believe what just happened at practice. Call me." | Excited energy is hard for clones |
| V12 | Adult | "Hi, this is a message for the parent of Jordan. Jordan's fine, but forgot their lunch. We'll keep it at the front desk." | |
| V13 | Adult | "Hey, I'm outside. Gate code isn't working. Can you buzz me in?" | Short |
| V14 | Older adult | "Happy birthday! I hope you're doing something fun today. We'll celebrate properly next weekend." | Singing a line is fine |
| V15 | Adult | "Just landed. Bags are taking forever. I'll text when I'm out front." | Background noise welcome |
| V16 | Adult | "Hi, it's Lee from upstairs. I think a package of yours ended up at my door. I'll leave it by the mailboxes." | |
| V17 | Young adult | "Can you send me that photo from last night? The one where we're all on the steps." | |
| V18 | Adult | "Hey, so the meeting got moved to three. I'll forward you the invite in a sec." | |

## Scam or legit (one real reading each, read as a scripted role)

| # | Script | Answer | Tell |
|---|---|---|---|
| V19 | "This is the Northfield Bank fraud department. We've frozen a suspicious transfer. To release it, I need you to confirm the code we just texted you. Please stay on the line." | scam | no-callback |
| V20 | "Hi, this is the State Tax Office. There's a warrant issued in your name for unpaid taxes. To avoid arrest today, you'll need to make a payment with gift cards. Do not hang up." | scam | payment-ask |
| V21 | "Grandpa, it's me. I'm in trouble. I got arrested and I need bail money. Please don't tell Mom. The lawyer will call you in five minutes." | scam | urgency-secrecy |
| V22 | "Hello, this is Corvo Delivery. Your package needs a one ninety-nine redelivery fee before tonight or it goes back. Press one to pay now." | scam | deadline |
| V23 | "Hi, this is Northfield Bank calling about a recent card purchase. We'll never ask for your PIN or a code. If it wasn't you, please call the number on the back of your card." | legit | no-callback |
| V24 | "Hi, this is Maple Valley Schools with a reminder that tomorrow is a two-hour delay because of ice. No action is needed." | legit | urgency-secrecy |

## Reader plan

Six readers cover everything (2 young adults, 2 adults, 2 older adults), 3-4 scripts each, about
30 minutes per reader including the clone sample. Each reader signs the release before recording.
