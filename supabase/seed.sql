-- Sample content from docs/build-spec.pdf ("Seed content"). Everything is a DRAFT:
-- tells are unverified and items cannot go live until real provenance and a verified tell exist.

insert into tells (slug, name, explanation, action_text) values
  ('urgency-secrecy', 'Urgency', 'Money plus urgency plus secrecy is the classic pressure play.', 'Hang up and call back on a number you already have.'),
  ('fake-domain', 'Hidden link', 'The link is not the real company''s domain.', 'Go to the company''s own app or site instead of the link.'),
  ('new-number', 'New number', 'Someone you know, texting from a new number, asking for help.', 'Call their old number first.'),
  ('garbled-text', 'Warped text', 'Background text that almost reads but does not.', 'Zoom into signs and labels.'),
  ('mismatched-details', 'Mismatched details', 'Paired details like earrings, glasses arms or teeth do not match.', 'Check ears, teeth and hands.'),
  ('hands-ears', 'Odd hands', 'Hands and ears that do not add up.', 'Count fingers and check ear shapes.'),
  ('even-pacing', 'Flat emotion', 'Unnaturally even pacing with no breaths.', 'Listen for breaths and restarts.'),
  ('perfect-grammar', 'Too polished', 'Perfect grammar from someone who never writes that way.', 'Compare with how they usually write.'),
  ('deadline', 'Pressure deadline', 'A deadline that makes you act before you think.', 'Slow down. Real deadlines survive a phone call.'),
  ('payment-ask', 'Payment ask', 'Payment by gift card, crypto or transfer.', 'Nobody legitimate asks for gift cards.'),
  ('no-callback', 'Won''t let you call back', 'A caller who will not let you hang up and call back.', 'Hang up anyway and call back.'),
  ('edit-not-ai', 'Edited, not AI', 'Editing is not the same as AI.', 'Filters and retouching do not make a photo fake.');

with t as (select slug, id from tells),
seed (n, type, question, text_body, caption, transcript, answer, tell_slug, difficulty) as (values
  (1, 'text', 'scam_or_legit', 'hi mom its me, i dropped my phone in the pool, this is my new number. can you text me back? i need help paying a bill today', 'Text from an unknown number', null, 'scam', 'new-number', 1),
  (2, 'text', 'scam_or_legit', 'Your account has been locked. Verify within 24 hours to avoid closure: secure-verify.example/login', 'Text from a bank', null, 'scam', 'fake-domain', 2),
  (3, 'text', 'scam_or_legit', 'Your package is held at the depot. A $1.99 redelivery fee is due: pay at the link.', 'Text from a carrier', null, 'scam', 'payment-ask', 2),
  (4, 'text', 'scam_or_legit', 'Your prescription is ready for pickup at your pharmacy. Reply STOP to opt out.', 'Text from your pharmacy', null, 'legit', 'deadline', 3),
  (5, 'voice', 'scam_or_legit', null, 'Voicemail', 'Hi Grandma, it''s me. I''m in trouble and I can''t talk long. Please don''t tell Mom. I need you to send money right now.', 'scam', 'urgency-secrecy', 2),
  (6, 'voice', 'ai_or_real', null, 'Voicemail', 'TODO: transcript of the real recording', 'real', 'even-pacing', 3),
  (7, 'voice', 'ai_or_real', null, 'Voicemail', 'TODO: transcript of the cloned clip', 'ai', 'even-pacing', 3),
  (8, 'photo', 'ai_or_real', null, 'Profile photo from a new match', null, 'ai', 'mismatched-details', 2),
  (9, 'photo', 'ai_or_real', null, 'Street photo', null, 'ai', 'garbled-text', 2),
  (10, 'photo', 'ai_or_real', null, 'Candid photo', null, 'real', 'edit-not-ai', 3),
  (11, 'photo', 'ai_or_real', null, 'Crowd photo', null, 'ai', 'hands-ears', 3),
  (12, 'photo', 'ai_or_real', null, 'Edited portrait', null, 'real', 'edit-not-ai', 4)
),
ins as (
  insert into items (type, question, text_body, caption, transcript, tell_id, difficulty, provenance)
  select s.type::item_type, s.question::question_kind, s.text_body, s.caption, s.transcript, t.id, s.difficulty,
         jsonb_build_object('source', 'spec sample draft #' || s.n)
  from seed s join t on t.slug = s.tell_slug
  order by s.n
  returning id, provenance
)
insert into item_answers (item_id, correct_answer)
select ins.id, s.answer from ins join seed s on ins.provenance ->> 'source' = 'spec sample draft #' || s.n;
