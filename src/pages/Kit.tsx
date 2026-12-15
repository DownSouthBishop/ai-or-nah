import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Wordmark } from '../components/brand'
import { ChevronLeft } from '../components/icons'
import { Screen } from '../components/layout'
import { track } from '../lib/analytics'
import { supabase } from '../lib/api'

// The Scam Night kit: what an organisation buys to run the game for its own group.
// ponytail: price shown here and sold by invoice/payment link; an admin grants the host pass.
export const KIT_PRICE = '$149 a year'

const AUDIENCES: [string, string][] = [
  ['senior_center', 'Senior centre or retirement community'], ['faith', 'Church or faith group'], ['library', 'Library or community centre'],
  ['employer', 'Employer or HR team'], ['credit_union', 'Credit union or bank'], ['other', 'Something else'],
]

export default function Kit() {
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [f, setF] = useState({ name: '', org: '', email: '', audience: '', message: '' })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setProblem('')
    const { error } = await supabase.from('leads').insert({
      name: f.name.trim(), org: f.org.trim() || null, email: f.email.trim(), audience: f.audience, message: f.message.trim() || null,
    })
    setBusy(false)
    if (error) return setProblem('Could not send. Check the email address and try again.')
    track('kit_enquiry', { audience: f.audience })
    setSent(true)
  }

  const input = 'h-12 rounded-2xl border border-line bg-surface px-4 text-base'
  return (
    <Screen className="gap-6">
      <header className="flex items-center gap-3">
        <Link to="/home" aria-label="Back to home" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface"><ChevronLeft /></Link>
        <Wordmark />
      </header>

      <section className="flex flex-col gap-3">
        <p className="caps">For groups and organisations</p>
        <h1 className="font-display text-[2.5rem] leading-none font-extrabold tracking-[-1.5px]">Run a Scam Night</h1>
        <p className="text-lg leading-[1.45] text-muted">
          Americans reported losing <strong className="text-text">$16 billion</strong> to scams in 2025. A Scam Night is a 20-minute group game
          that shows people what today's scam texts, cloned voices and AI photos look like, and what to do about them.
        </p>
      </section>

      <section className="flex flex-col gap-3 rounded-[20px] bg-surface p-5">
        <h2 className="font-display text-xl font-bold">How it works</h2>
        <ol className="flex flex-col gap-2 text-[0.9375rem] leading-[1.45]">
          <li><strong>1.</strong> Open the host screen on a TV or projector. A code appears.</li>
          <li><strong>2.</strong> Everyone joins on their own phone and votes on each item: real or fake, scam or legit.</li>
          <li><strong>3.</strong> The screen reveals the answer, how the room voted, and the clue that gives it away.</li>
        </ol>
        <p className="text-[0.9375rem] text-muted">No app to install and no sign-up for your group. You do not need to be an expert: the script tells you what to say.</p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-xl font-bold">The kit, {KIT_PRICE}</h2>
        <ul className="flex flex-col gap-2 text-[0.9375rem] leading-[1.45]">
          <li>· Unlimited Scam Nights for a year, with new items each time</li>
          <li>· The host screen, with live voting and the room's results</li>
          <li>· The party modes too: Last One Standing and Teams</li>
          <li>· A printable host script: what to say at every step</li>
          <li>· Printable fridge cards for everyone to take home</li>
        </ul>
        <p className="text-[0.9375rem] text-muted">If your first session is not useful to your group, tell us and you do not pay.</p>
        <div className="flex flex-wrap gap-4 text-[0.9375rem]">
          <Link to="/kit/script" className="font-semibold text-ai underline">Read the host script</Link>
          <Link to="/kit/card" className="font-semibold text-ai underline">See the fridge card</Link>
          <Link to="/host" className="font-semibold text-ai underline">Already have the kit? Start hosting</Link>
        </div>
      </section>

      <section aria-labelledby="enquire" className="flex flex-col gap-3">
        <h2 id="enquire" className="font-display text-xl font-bold">Get the kit</h2>
        {sent ? (
          <p role="status" className="rounded-[20px] bg-surface p-5 text-lg">Thanks. We will email you within two working days.</p>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-3">
            <label className="flex flex-col gap-1.5 text-sm font-semibold">Your name
              <input required maxLength={100} autoComplete="name" value={f.name} onChange={set('name')} className={input} />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">Email
              <input required type="email" maxLength={200} autoComplete="email" value={f.email} onChange={set('email')} className={input} />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">Organisation (optional)
              <input maxLength={150} autoComplete="organization" value={f.org} onChange={set('org')} className={input} />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">Who is it for?
              <select required value={f.audience} onChange={set('audience')} className={input}>
                <option value="">Choose one</option>
                {AUDIENCES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">Anything we should know? (optional)
              <textarea maxLength={1000} rows={3} value={f.message} onChange={set('message')} className={`${input} h-auto py-3`} />
            </label>
            <button disabled={busy} className="h-14 rounded-[20px] bg-ai font-display text-xl font-extrabold text-on-accent disabled:opacity-50">{busy ? 'Sending' : 'Send'}</button>
            {problem && <p role="alert" className="font-semibold text-nah">{problem}</p>}
          </form>
        )}
      </section>
    </Screen>
  )
}
