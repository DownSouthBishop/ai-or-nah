import { useEffect, useState } from 'react'
import { track } from '../lib/analytics'
import { linkEmail } from '../lib/api'
import { Card } from './layout'

// The soft email ask: only ever after playing, never before. Linking keeps the same
// (anonymous) account, so no progress is lost.
export function EmailAsk({ body }: { body: string }) {
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')

  useEffect(() => { track('email_prompt_shown') }, [])

  return (
    <Card hero className="flex flex-col gap-3 p-5">
      <h2 className="font-display text-[1.375rem] font-extrabold">Save your streak</h2>
      <p className="text-[0.9375rem] leading-[1.4] text-muted">{body}</p>
      {status === 'sent' ? (
        <p role="status" className="text-[0.9375rem] font-semibold">Check your email. The link saves your streak to it.</p>
      ) : (
        <form className="flex flex-col gap-3" onSubmit={async (e) => {
          e.preventDefault()
          setStatus('sending')
          try {
            await linkEmail(email.trim())
            track('email_saved')
            setStatus('sent')
          } catch {
            setStatus('error')
          }
        }}>
          <label htmlFor="email" className="caps">Email</label>
          <input id="email" type="email" required autoComplete="email" inputMode="email" value={email}
            onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com"
            className="h-[52px] rounded-2xl border border-line bg-bg px-4 text-base text-text placeholder:text-muted" />
          {status === 'error' && <p role="alert" className="text-[0.8125rem] text-nah">That did not work. Check the address and try again.</p>}
          <button type="submit" disabled={status === 'sending'}
            className="h-14 rounded-[20px] bg-ai font-display text-xl font-extrabold text-bg disabled:opacity-50">
            Save my streak
          </button>
        </form>
      )}
    </Card>
  )
}
