import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Logomark } from '../components/brand'
import { CloseIcon } from '../components/icons'
import { Screen, Toast, useToast } from '../components/layout'
import { track } from '../lib/analytics'
import { api, ApiError, PLUS_PRICE } from '../lib/api'

const PERKS = [
  'Unlimited practice rounds, every type',
  'Full stats: accuracy by type, calibration over time',
  'Three streak freezes a month',
  'Hard mode levels and the Plus rank badges',
  'No ads, ever',
]

const Check = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--ai)" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7" />
  </svg>
)

export default function Plus() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [plusUntil, setPlusUntil] = useState<string | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useToast()

  useEffect(() => {
    const status = params.get('checkout')
    if (!status) track('plus_view')
    // Back from Stripe: pull the latest state straight from Stripe in case the webhook is a beat behind.
    const load = status === 'success' ? api.account('restore').then((r) => r.plus_until ?? null) : api.getSettings().then((s) => s.plus_until)
    load.then(setPlusUntil).catch(() => setPlusUntil(null))
    if (status === 'success') setToast('Welcome to Plus.')
    if (status === 'cancelled') setToast('No charge made.')
  }, [params, setToast])

  const [now] = useState(() => Date.now())
  const isPlus = !!plusUntil && Date.parse(plusUntil) > now

  const start = async () => {
    setBusy(true)
    track('plus_start')
    try {
      location.href = (await api.createCheckout()).url
    } catch (e) {
      setToast(e instanceof ApiError && e.code === 'billing_not_configured' ? 'Plus is not open yet.' : 'Could not start checkout. Try again.')
      setBusy(false)
    }
  }

  const restore = async () => {
    setBusy(true)
    try {
      const r = await api.account('restore')
      setPlusUntil(r.plus_until ?? null)
      setToast(r.plus_until ? 'Plus restored.' : 'No Plus purchase found on this account.')
    } catch {
      setToast('Could not check purchases. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const manage = async () => {
    try { location.href = (await api.account('portal')).url! } catch { setToast('Could not open billing. Try again.') }
  }

  return (
    <Screen className="gap-5">
      <button type="button" aria-label="Close" onClick={() => navigate(-1)}
        className="flex size-11 items-center justify-center self-end rounded-full bg-surface"><CloseIcon /></button>
      <Logomark size={40} />
      <h1 className="font-display text-[2.75rem] leading-none font-extrabold tracking-[-1.5px]">AI or Nah <span className="text-ai">Plus</span></h1>
      <p className="text-base leading-[1.45] text-muted">The daily stays free for everyone. Plus is for people who want more to practice with.</p>
      <ul className="flex flex-col gap-3.5">
        {PERKS.map((p) => <li key={p} className="flex items-start gap-3 text-base leading-[1.4] font-medium"><Check />{p}</li>)}
      </ul>

      <div className="mt-auto flex flex-col items-center gap-1 rounded-[28px] bg-surface p-5 text-center">
        {isPlus ? (
          <>
            <p className="font-display text-[1.875rem] font-extrabold">Plus is on</p>
            <p className="text-[0.8125rem] text-muted">Renews {new Date(plusUntil!).toLocaleDateString()}.</p>
          </>
        ) : (
          <>
            {/* Price before any button. No dark patterns. */}
            <p className="font-display text-[1.875rem] font-extrabold">{PLUS_PRICE} a month</p>
            <p className="text-[0.8125rem] text-muted">Cancel any time from Manage billing on this screen.</p>
          </>
        )}
      </div>

      {isPlus ? (
        <button type="button" onClick={manage} className="h-[60px] rounded-[20px] border border-line font-display text-xl font-extrabold">Manage billing</button>
      ) : (
        <button type="button" onClick={start} disabled={busy || plusUntil === undefined}
          className="h-[60px] rounded-[20px] bg-ai font-display text-xl font-extrabold text-bg disabled:opacity-50">Start Plus</button>
      )}
      <div className="flex justify-center gap-6">
        <Link to="/you" className="flex h-11 items-center text-sm font-semibold underline">Not now</Link>
        <button type="button" onClick={restore} disabled={busy} className="h-11 text-sm font-semibold text-muted underline">Restore purchases</button>
      </div>
      <Toast message={toast} />
    </Screen>
  )
}
