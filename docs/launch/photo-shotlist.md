# Photos: 45 items, shot list and matching AI prompts (#9)

**Method: matched pairs.** Take the real photo, then generate an AI image of the same scene with the
prompt next to it. Players see one or the other on different days. 24 scenes -> 24 real + 21 AI = 45
(use your 3 weakest AI images as practice-only or drop them).

**Real photos:** your own phone, no filters. Keep the untouched original (EXIF intact) as proof; the admin
upload strips metadata from what players see. **No identifiable faces** of real people without a signed
release; hands, backs of heads, crowds far away and pets are fine.

**AI photos:** run Flux.1 schnell (Apache 2.0, commercial use OK) or SDXL locally, or a paid generator
whose terms allow commercial use (record which in `generator`). No public figures, no real brands or
logos. Don't upscale or retouch the AI output: the tells (warped text, odd hands) are the lesson.

**Tells to annotate** (`{"x_pct","y_pct","label"}` on the spot): `garbled-text`, `hands-ears`,
`mismatched-details` for AI; real photos use `edit-not-ai` ("editing/filters don't make it fake") or the
tell that *isn't* there.

| # | Scene (shoot this) | AI prompt (generate this) | Likely tell |
|---|---|---|---|
| P1 | Hand holding a coffee cup on a café table | "a hand holding a ceramic coffee cup on a wooden café table, natural window light, phone photo" | hands-ears |
| P2 | Street sign at a corner, slightly angled | "a street corner sign on a pole, overcast day, phone photo, slight angle" | garbled-text |
| P3 | Grocery shelf with price tags | "supermarket shelf with cereal boxes and price tags, fluorescent light, phone photo" | garbled-text |
| P4 | Two hands shaking | "two people shaking hands, close up, office background, phone photo" | hands-ears |
| P5 | A dog on a couch | "a golden retriever lying on a grey couch, living room, afternoon light" | mismatched-details |
| P6 | Handwritten note on a fridge | "a handwritten grocery list stuck to a fridge with a magnet" | garbled-text |
| P7 | Kid's drawing on a table (no child shown) | "a child's crayon drawing of a house on a kitchen table" | garbled-text |
| P8 | Someone typing on a laptop (hands only) | "hands typing on a laptop keyboard, desk, morning light" | hands-ears |
| P9 | Parking lot with cars | "a parking lot with several cars, midday, phone photo" | mismatched-details |
| P10 | Restaurant menu board | "a chalkboard menu outside a small restaurant" | garbled-text |
| P11 | Bookshelf | "a home bookshelf full of books, warm lamp light" | garbled-text |
| P12 | Person from behind at a beach (no face) | "a person standing on a beach facing the ocean, seen from behind, sunset" | mismatched-details |
| P13 | Earrings on a dresser | "a pair of gold earrings on a wooden dresser" | mismatched-details |
| P14 | Birthday cake with candles | "a birthday cake with lit candles on a kitchen counter" | mismatched-details |
| P15 | Bike locked to a rack | "a bicycle locked to a metal bike rack on a sidewalk" | mismatched-details |
| P16 | Receipt on a counter | "a paper store receipt lying on a counter" | garbled-text |
| P17 | Hand holding a phone showing a text | "a hand holding a smartphone showing a text message conversation" | garbled-text |
| P18 | Cat in a window | "a tabby cat sitting in a sunny window" | mismatched-details |
| P19 | Backyard barbecue grill | "a barbecue grill with burgers cooking, backyard, evening" | mismatched-details |
| P20 | Crowd at a distance at a park | "people walking in a city park, wide shot, autumn" | hands-ears |
| P21 | Package on a doorstep | "a cardboard delivery package on a front doorstep" | garbled-text |
| P22 | Glasses on an open book | "reading glasses resting on an open book" | mismatched-details |
| P23 | Bowl of fruit | "a bowl of fruit on a kitchen table, natural light" | edit-not-ai |
| P24 | Edited real photo (filter/portrait mode) of any scene above | (none: this is a real photo with a heavy filter) | edit-not-ai |

**Real/AI split for answers:** P1-P21 pairs (21 real + 21 AI), P22-P24 real only.
Gold candidates: AI images with obvious garbled text (P2, P3, P10), real photos with untouched EXIF.
