# Text items, batch 02 (20 drafts, entered in the database as drafts)

Same rules and provenance as batch 01 (`created_on` 2026-12-15). 10 scam, 10 legit.
"Phrases" goes in `tell_annotation.phrases`.

| # | Caption | Text body | Answer | Tell | Phrases | Diff | Gold |
|---|---|---|---|---|---|---|---|
| 11 | Text from "Corvo Delivery" | Corvo: We tried to deliver your parcel but the address is incomplete. Update it within 12 hours or it returns to sender: corvo-redeliver.example | scam | fake-domain | "corvo-redeliver.example", "within 12 hours" | 2 | yes |
| 12 | Text from an unknown number | Hi, is this Dr. Patel's office? I wanted to move my Tuesday appointment | scam | new-number | "is this Dr. Patel's office?" | 5 | no |
| 13 | Text from "Haldane Home" | Congrats! You were picked for a Haldane Home loyalty reward: a $500 gift card. Claim before midnight, just cover $4.99 shipping: haldane-rewards.example | scam | payment-ask | "$500 gift card", "just cover $4.99 shipping" | 1 | yes |
| 14 | Text from "Tax Office" | STATE TAX OFFICE: You are owed a refund of $1,284.00. Submit your bank details to receive it within 48 hrs: refund-taxportal.example | scam | fake-domain | "refund-taxportal.example", "bank details" | 2 | yes |
| 15 | Text from an unknown number | Grandpa it's Mia. I'm ok but I got in a car accident and I'm at the police station. They said I need $1,500 for bail. Please don't tell Mom and Dad, I'm so embarrassed | scam | urgency-secrecy | "Please don't tell Mom and Dad", "$1,500 for bail" | 1 | yes |
| 16 | Text from "PayStream" | PayStream: You sent $499.00 to Marcus T. If you did not authorize this, call PayStream Support immediately at (555) 018-7731. | scam | no-callback | "call PayStream Support immediately at (555) 018-7731" | 3 | no |
| 17 | Text from your "friend" Sam | omg is this you in this video?? 😳 vidshare-clips.example/watch?v=8812 | scam | fake-domain | "is this you in this video??" | 2 | no |
| 18 | Text from a dating match | I'm doing really well with crypto lately, my uncle taught me a trading platform. I could show you how, you only need to start with $250 🙂 | scam | payment-ask | "crypto", "start with $250" | 2 | no |
| 19 | Text from "Northfield Bank Fraud Team" | Northfield Fraud Team: To stop the suspicious transfer, read us the 6-digit code we just sent you. Do not hang up or the account will be frozen. | scam | no-callback | "read us the 6-digit code", "Do not hang up" | 1 | yes |
| 20 | Text from "Lumen Energy" | Lumen Energy: Your power will be disconnected in 2 hours due to an overdue balance. Pay now by calling (555) 016-4420 to avoid shutoff. | scam | deadline | "disconnected in 2 hours" | 2 | no |
| 21 | Text from Northfield Bank | Northfield Bank: A purchase of $62.18 at Greenleaf Market was made with your card ending 4471. If you don't recognize it, open the Northfield app or call the number on the back of your card. | legit | no-callback | "call the number on the back of your card" | 3 | no |
| 22 | Text from your mom (saved contact) | Your dad wants to know if you're coming Sunday. Also bring back my casserole dish 😂 | legit | new-number | (saved contact, no ask) | 1 | yes |
| 23 | Text from Corvo Delivery | Corvo: Your package was delivered at 11:42 AM and left at the front door. | legit | fake-domain | (no link, no ask) | 1 | yes |
| 24 | Text from your coworker (saved contact) | running 10 min late, can you save me a seat in the 3pm? | legit | perfect-grammar | (sounds like them, no ask) | 1 | yes |
| 25 | Text from Brightsmile Dental | Brightsmile Dental: Your balance of $40.00 from your Dec 2 visit is due. You can pay at your next visit or through the patient portal you signed up for. | legit | payment-ask | "pay at your next visit" | 4 | no |
| 26 | Text from Haldane Home | Haldane Home: Your return was received. A refund of $34.99 will go back to your original payment method in 3-5 business days. | legit | payment-ask | "original payment method" | 3 | no |
| 27 | Text from your school district | Maple Valley Schools: All schools are on a 2-hour delay tomorrow, Dec 16, due to ice. Buses run 2 hours later. | legit | urgency-secrecy | (public info, nothing asked) | 2 | no |
| 28 | Text from PayStream | PayStream: Your sign-in code is 773105. If you didn't try to sign in, you can ignore this message. | legit | deadline | "you can ignore this message" | 3 | no |
| 29 | Text from your gym | IronPeak Fitness: Holiday hours this week: open 6 AM-8 PM Dec 24, closed Dec 25. Happy holidays! | legit | urgency-secrecy | (nothing asked) | 1 | yes |
| 30 | Text from your landlord (saved contact) | Hi, plumber is coming Thursday between 10 and 12 to look at the water heater. Let me know if that doesn't work. | legit | payment-ask | (no money asked) | 2 | no |

## Notes for review

- Item 12 ("wrong number" opener) is the start of a pig-butchering scam. The message itself is harmless,
  so it's difficulty 5 and not gold. If the reveal can't explain it well, drop it.
- Items 16, 19 and 20 put a 555 number in a scam on purpose: the lesson is to use a number you already have.
