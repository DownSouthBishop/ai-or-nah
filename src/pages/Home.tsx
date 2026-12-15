import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { Wordmark } from '../components/brand'
import { ChevronRight, FlameIcon, FreezeIcon } from '../components/icons'
import { Card, Screen, TabBar, Toast, useToast } from '../components/layout'
import { api, declineTimezone, setTimezone, syncTimezone, zoneName, type Home as HomeData } from '../lib/api'
import { ordinal, plural } from '../lib/format'

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function addDays(day: string, n: number) {
  return new Date(Date.parse(day) + n * 86_400_000).toISOString().slice(0, 10)
}

// ponytail: counts down to the device's midnight; matches players.tz once stage 7 confirms tz changes.
function untilMidnight(now = new Date()) {
  const mid = new Date(now)
  mid.setHours(24, 0, 0, 0)
  const mins = Math.max(0, Math.round((mid.getTime() - now.getTime()) / 60000))
  return `${Math.floor(mins / 60)}h ${mins % 60}m`
}

function WeekStrip({ today, played }: { today: string; played: string[] }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6))
  const dow = (d: string) => new Date(Date.parse(d)).getUTCDay()
  const playedNames = days.filter((d) => played.includes(d)).map((d) => DAY_NAMES[dow(d)])
  const label = `${playedNames.length ? `Played ${playedNames.join(', ')}` : 'No days played yet'}, today is ${DAY_NAMES[dow(today)]}`
  return (
    <div role="img" aria-label={label} className="grid grid-cols-7">
      {days.map((d) => {
        const isToday = d === today
        const done = played.includes(d)
        return (
          <div key={d} className="flex flex-col items-center gap-2">
            <span className={`text-xs font-medium ${isToday ? 'text-text' : 'text-muted'}`}>{DAY_NAMES[dow(d)][0]}</span>
            <span className={`size-7 rounded-full ${done ? 'bg-text' : isToday ? 'border-2 border-dashed border-ai' : 'border-2 border-surface-2'}`} />
          </div>
        )
      })}
    </div>
  )
}

export default function Home() {
  const state = useLocation().state as { toast?: string } | null
  const [home, setHome] = useState<HomeData | null>(null)
  const [failed, setFailed] = useState(false)
  const [toast, setToast] = useToast(state?.toast ?? '')
  const [newTz, setNewTz] = useState<string | null>(null)

  const load = () => api.getHome().then(setHome).catch(() => setFailed(true))
  useEffect(() => {
    syncTimezone().then(setNewTz, () => {}).finally(load)
  }, [])

  const switchTz = async (tz: string) => {
    setNewTz(null)
    try { await setTimezone(tz); await load() } catch { setToast('Could not switch. Try again.') }
  }

  if (failed) {
    return (
      <Screen className="justify-center">
        <h1 className="font-display text-[2.125rem] leading-none font-extrabold tracking-[-1px]">Could not load today.</h1>
        <p className="text-muted">Check your connection and try again.</p>
        <button type="button" onClick={() => location.reload()}
          className="h-14 rounded-[20px] bg-ai font-display text-xl font-extrabold text-bg">Try again</button>
      </Screen>
    )
  }

  if (!home) {
    return (
      <Screen aria-busy="true">
        <div className="h-10 animate-pulse rounded-full bg-surface" />
        <div className="h-72 animate-pulse rounded-[28px] bg-surface" />
        <div className="grid grid-cols-2 gap-3"><div className="h-24 animate-pulse rounded-[20px] bg-surface" /><div className="h-24 animate-pulse rounded-[20px] bg-surface" /></div>
        <TabBar />
      </Screen>
    )
  }

  const { daily, today_session: session, group } = home

  return (
    <Screen>
      <header className="flex items-center justify-between">
        <Wordmark />
        {home.streak > 0 && (
          <span className="flex items-center gap-1.5 rounded-full bg-surface px-3 py-2 text-[0.8125rem] font-semibold">
            <FlameIcon size={16} className="text-nah" /> {home.streak} day streak
          </span>
        )}
      </header>

      {newTz && (
        <section aria-label="Time zone" className="flex flex-col gap-3 rounded-[20px] bg-surface p-4">
          <p className="text-[0.9375rem] font-semibold">Use {zoneName(newTz)} from now on?</p>
          <p className="text-[0.8125rem] text-muted">Your day and streak follow the zone you pick.</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => { declineTimezone(newTz); setNewTz(null) }}
              className="h-11 rounded-2xl border border-line text-sm font-semibold">Keep current</button>
            <button type="button" onClick={() => switchTz(newTz)}
              className="h-11 rounded-2xl bg-ai text-sm font-semibold text-on-accent">Switch</button>
          </div>
        </section>
      )}

      <WeekStrip today={home.today} played={home.played_days} />

      <Card hero className="flex flex-col gap-3 px-5 py-6">
        {daily ? (
          <>
            <p className="caps !text-ai">Daily {daily.number}</p>
            <h1 className="font-display text-[2.5rem] leading-none font-extrabold tracking-[-1.5px]">Today's ten.</h1>
            <p className="text-[0.9375rem] text-muted">About two minutes. Everyone gets the same ten. The last one is yesterday's hardest.</p>
            <div className="flex gap-2">
              {(['photo', 'voice', 'text'] as const).filter((t) => daily[t] > 0).map((t) => (
                <span key={t} className="whitespace-nowrap rounded-full bg-surface-2 px-3 py-1.5 text-xs font-semibold">{daily[t]} {t}</span>
              ))}
            </div>
            {session?.finished ? (
              <>
                <Link to={`/result/${session.id}`}
                  className="flex h-[60px] items-center justify-center gap-2 rounded-[20px] bg-text font-display text-[1.375rem] font-extrabold text-bg">
                  See today's result <ChevronRight />
                </Link>
                <p className="text-center text-[0.8125rem] text-muted">Next daily in {untilMidnight()}</p>
              </>
            ) : (
              <Link to="/play/daily"
                className="flex h-[60px] items-center justify-center gap-2 rounded-[20px] bg-ai font-display text-[1.375rem] font-extrabold text-bg">
                {session ? 'Keep going' : 'Play'} <ChevronRight />
              </Link>
            )}
          </>
        ) : (
          <>
            <h1 className="font-display text-[2.125rem] leading-none font-extrabold tracking-[-1px]">No daily yet.</h1>
            <p className="text-[0.9375rem] text-muted">Today's ten are not ready. Practice is open while we fix it.</p>
          </>
        )}
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Link to="/play/practice" className="flex flex-col gap-1 rounded-[20px] bg-surface p-4">
          <span className="font-display text-lg font-bold">Practice</span>
          <span className="text-[0.8125rem] text-muted">Unscored. Keep going after your daily.</span>
        </Link>
        <Link to="/groups" className="flex flex-col gap-1 rounded-[20px] bg-surface p-4">
          {group ? (
            <>
              <span className="font-display text-lg font-bold">{group.name}</span>
              <span className="text-[0.8125rem] text-muted">
                {group.rank ? `${ordinal(group.rank)} today. ` : ''}
                {group.played ? `${plural(group.played, 'friend has', 'friends have')} played.` : 'Nobody else has played yet.'}
              </span>
            </>
          ) : (
            <>
              <span className="font-display text-lg font-bold">Join a group</span>
              <span className="text-[0.8125rem] text-muted">Play the same ten as your friends.</span>
            </>
          )}
        </Link>
        <Link to="/parents" className="flex flex-col gap-1 rounded-[20px] bg-surface p-4">
          <span className="font-display text-lg font-bold">Protect your parents</span>
          <span className="text-[0.8125rem] text-muted">A plain five-question scam check to send them.</span>
        </Link>
        <Link to="/hard" className="flex flex-col gap-1 rounded-[20px] bg-surface p-4">
          <span className="font-display text-lg font-bold">Hard mode</span>
          <span className="text-[0.8125rem] text-muted">Talk the vault bot into giving up its secret.</span>
        </Link>
      </div>

      <Link to="/host" className="flex items-center justify-between gap-3 rounded-[20px] border border-surface-2 px-4 py-3 text-[0.9375rem]">
        <span><strong>Host a game night</strong> <span className="text-muted">on your TV: family, friends, parties</span></span>
        <ChevronRight />
      </Link>
      <Link to="/kit" className="flex items-center justify-between gap-3 rounded-[20px] border border-surface-2 px-4 py-3 text-[0.9375rem]">
        <span><strong>Run a Scam Night</strong> <span className="text-muted">for your group, club or workplace</span></span>
        <ChevronRight />
      </Link>

      {home.freezes_left > 0 && (
        <p className="flex items-center gap-2.5 text-[0.8125rem] text-muted">
          <FreezeIcon size={18} className="text-ai" />
          {plural(home.freezes_left, 'streak freeze', 'streak freezes')} ready. It saves you if you miss a day.
        </p>
      )}

      <TabBar />
      <Toast message={toast} />
    </Screen>
  )
}
