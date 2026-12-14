import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { sendSignInCode, verifySignInCode } from '../lib/api'
import { Sheet } from './sheet'

// Supabase auth error codes mapped to plain words.
function explain(e: unknown): string {
  const code = (e as { code?: string }).code ?? ''
  if (code === 'otp_disabled' || code === 'user_not_found') return 'No account uses that email. Play a round, then add your email to save it.'
  if (code.includes('rate_limit')) return 'Too many tries. Wait a minute and try again.'
  if (code === 'otp_expired' || code === 'invalid_credentials') return 'That code is wrong or expired. Check the email or send a new one.'
  if (code === 'email_address_invalid' || code === 'validation_failed') return 'That email does not look right.'
  return 'Could not sign in. Check your connection and try again.'
}

// "Sign in" for a player who saved an email on another device: email, then the code from the email.
// A code, not just a link, because on a phone the link opens a browser instead of the installed app.
export function SignInButton({ className, children = 'Sign in' }: { className: string; children?: ReactNode }) {
  const sheet = useRef<HTMLDialogElement>(null)
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const run = (fn: () => Promise<void>) => async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setMsg('')
    try { await fn() } catch (err) { setMsg(explain(err)) } finally { setBusy(false) }
  }
  const send = run(async () => { await sendSignInCode(email.trim()); setStep('code') })
  const verify = run(async () => {
    await verifySignInCode(email.trim(), code.replace(/\s/g, ''))
    try { localStorage.setItem('aon_returning', '1') } catch { /* storage blocked */ }
    location.assign('/home') // a fresh start, so nothing from the previous account stays in memory
  })

  const input = 'h-14 rounded-2xl border border-line bg-bg px-4 text-lg'
  const primary = 'h-14 rounded-[20px] bg-ai font-display text-lg font-extrabold text-on-accent disabled:opacity-50'

  return (
    <>
      <button type="button" className={className} onClick={() => { setStep('email'); setMsg(''); sheet.current?.showModal() }}>
        {children}
      </button>
      <Sheet sheetRef={sheet} id="sign-in-title" title="Sign in">
        {step === 'email' ? (
          <form onSubmit={send} className="flex flex-col gap-3">
            <p className="text-[0.9375rem] text-muted">Use the email you saved your progress with. We will send you a code.</p>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">Email
              <input type="email" required autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
            </label>
            <button disabled={busy} className={primary}>{busy ? 'Sending' : 'Send code'}</button>
          </form>
        ) : (
          <form onSubmit={verify} className="flex flex-col gap-3">
            <p className="text-[0.9375rem] text-muted">We sent a code to <strong className="text-text">{email.trim()}</strong>. Type it here, or tap the link in the email.</p>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">Code
              <input required autoComplete="one-time-code" inputMode="numeric" pattern="[0-9 ]{6,10}" maxLength={10} value={code}
                onChange={(e) => setCode(e.target.value)} className={`${input} tracking-[0.3em]`} />
            </label>
            <button disabled={busy} className={primary}>{busy ? 'Signing in' : 'Sign in'}</button>
            <button type="button" onClick={() => { setStep('email'); setCode(''); setMsg('') }} className="h-11 text-sm text-muted underline">Use a different email</button>
          </form>
        )}
        {msg && <p role="alert" className="text-[0.9375rem] font-semibold text-nah">{msg}</p>}
      </Sheet>
    </>
  )
}
