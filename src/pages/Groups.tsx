import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ChevronLeft } from '../components/icons'
import { Screen, TabBar, Toast, useToast } from '../components/layout'
import { Sheet } from '../components/sheet'
import { api, ApiError, supabase, type BoardRow, type Group } from '../lib/api'
import { track } from '../lib/analytics'
import { ordinal } from '../lib/format'
import { shareOut } from '../lib/share'

const FRIENDS = 'friends'
// Group boards update live: the database pings a private channel when a member finishes
// (no scores on the wire; we refetch through get_leaderboard). Polling is the fallback, and
// the only path for the built-in Friends board, which has no channel.
const POLL_MS = 20_000

export default function Groups() {
  const [daily, setDaily] = useState<{ id: string; number: number } | null>(null)
  const [groups, setGroups] = useState<Group[]>([])
  const [selected, setSelected] = useState<string>(FRIENDS)
  const [board, setBoard] = useState<BoardRow[] | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [toast, setToast] = useToast()
  const [newName, setNewName] = useState('')
  const sheet = useRef<HTMLDialogElement>(null)

  const loadGroups = useCallback(async (select?: string) => {
    const home = await api.getHome()
    setDaily(home.daily)
    if (home.daily) {
      const gs = await api.getGroups(home.daily.id)
      setGroups(gs)
      setSelected((cur) => select ?? (cur === FRIENDS && gs[0] ? gs[0].id : cur))
    }
    setLoaded(true)
  }, [])

  useEffect(() => { loadGroups().catch(() => setLoaded(true)) }, [loadGroups])

  useEffect(() => {
    if (!daily) return
    let alive = true
    const load = () => api.getBoard(selected, daily.id).then((b) => alive && setBoard(b)).catch(() => {})
    load()
    const t = setInterval(() => { if (document.visibilityState === 'visible') load() }, POLL_MS)
    // Private channel: realtime must carry the player's token (not the public key), or the
    // membership policy silently refuses the subscription. The client was created before the
    // anonymous sign-in, so hand it the current session first.
    let channel: ReturnType<typeof supabase.channel> | null = null
    if (selected !== FRIENDS) {
      void supabase.realtime.setAuth().then(() => {
        if (!alive) return
        channel = supabase
          .channel(`group:${selected}`, { config: { private: true } })
          .on('broadcast', { event: 'finished' }, () => load())
          .subscribe()
      })
    }
    return () => {
      alive = false
      clearInterval(t)
      if (channel) void supabase.removeChannel(channel)
    }
  }, [selected, daily])

  const join = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      const id = await api.joinGroup(code)
      track('group_join')
      setCode('')
      await loadGroups(id)
      setToast('You are in.')
    } catch (err) {
      setToast(err instanceof ApiError && /not found/.test(err.code) ? 'No group with that code.' : 'Could not join. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const start = async (e: React.FormEvent) => {
    e.preventDefault()
    const name = newName.trim()
    if (!name) return
    sheet.current?.close()
    setNewName('')
    setBusy(true)
    try {
      const g = await api.createGroup(name.slice(0, 40))
      track('group_create')
      await loadGroups(g.id)
      const outcome = await shareOut({ text: `Join my AI or Nah? group "${name}" with code ${g.code}.`, url: location.origin + '/groups' })
      setToast(outcome === 'copied' ? `Code ${g.code} copied.` : `Group made. Code ${g.code}.`)
    } catch {
      setToast('Could not make a group. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const current = groups.find((g) => g.id === selected)
  const shown = board ? [...board.slice(0, 5), ...board.slice(5).filter((r) => r.is_me)] : []
  const pills = [...groups.map((g) => ({ id: g.id, name: g.name })), { id: FRIENDS, name: 'Friends' }]

  return (
    <Screen>
      <header className="flex items-center gap-3">
        <Link to="/home" aria-label="Back to home" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface"><ChevronLeft /></Link>
        <h1 className="font-display text-[2.125rem] leading-none font-extrabold tracking-[-1px]">Groups</h1>
      </header>

      <form onSubmit={join} className="flex items-end gap-3">
        <label className="flex flex-1 flex-col gap-2">
          <span className="caps">Join with a code</span>
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))}
            placeholder="DORM4B" autoCapitalize="characters" autoComplete="off" minLength={4} required
            className="h-[52px] rounded-2xl border border-line bg-surface px-4 text-base font-semibold tracking-[2px] uppercase placeholder:text-muted" />
        </label>
        <button type="submit" disabled={busy || code.length < 4}
          className="h-[52px] rounded-2xl bg-ai px-5 font-display text-base font-extrabold text-bg disabled:opacity-50">Join</button>
      </form>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Your groups">
        {pills.map((p) => (
          <button key={p.id} type="button" role="tab" aria-selected={selected === p.id} onClick={() => setSelected(p.id)}
            className={`min-h-11 rounded-full px-4 text-sm font-semibold ${selected === p.id ? 'bg-text text-bg' : 'bg-surface'}`}>
            {p.name}
          </button>
        ))}
      </div>

      {daily && (
        <div className="flex items-baseline justify-between">
          <span className="font-display text-xl font-bold">Daily {daily.number}</span>
          {current?.rank && current.of && (
            <span className="text-[0.8125rem] font-medium text-muted">{current.name} is {ordinal(current.rank)} of {current.of} groups</span>
          )}
        </div>
      )}

      <ol className="flex flex-col gap-2" aria-label="Leaderboard">
        {!loaded || (daily && !board) ? (
          [0, 1, 2].map((i) => <li key={i} className="h-[60px] animate-pulse rounded-2xl bg-surface" />)
        ) : !daily ? (
          <li className="text-muted">No daily today, so no board yet.</li>
        ) : shown.length === 0 ? (
          <li className="text-muted">Nobody here yet. Share your code.</li>
        ) : (
          shown.map((r) => (
            <li key={`${r.rank}-${r.handle}`}
              className={`flex items-center gap-3 rounded-2xl px-3.5 py-3 ${r.is_me ? 'bg-text text-bg' : 'bg-surface'}`}>
              <span className={`w-7 font-display text-lg font-extrabold ${r.is_me ? '' : 'text-muted'}`}>{r.rank}</span>
              <span className={`flex size-9 items-center justify-center rounded-full text-sm font-bold ${r.is_me ? 'bg-bg text-text' : 'bg-surface-2'}`}>
                {r.is_me ? 'You' : r.handle[0]?.toUpperCase()}
              </span>
              <span className={`flex-1 text-base ${r.is_me ? 'font-bold' : 'font-semibold'}`}>{r.is_me ? 'You' : r.handle}</span>
              <span className="font-display text-xl font-extrabold">{r.score}/10</span>
            </li>
          ))
        )}
      </ol>

      <p className="text-[0.8125rem] text-muted">Groups need no account. Share your code and the board fills as people play.</p>
      <button type="button" onClick={() => sheet.current?.showModal()} disabled={busy}
        className="h-[52px] rounded-2xl border border-line font-semibold disabled:opacity-50">Start a group</button>

      <Sheet sheetRef={sheet} id="new-group-title" title="Name your group">
        <form onSubmit={start} className="flex flex-col gap-4">
          <input value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={40} required autoFocus
            aria-label="Group name" placeholder="Dorm 4B"
            className="h-[52px] rounded-2xl border border-line bg-bg px-4 text-base placeholder:text-muted" />
          <button type="submit" className="h-14 rounded-[20px] bg-ai font-display text-xl font-extrabold text-bg">Make it and share the code</button>
        </form>
      </Sheet>

      <TabBar />
      <Toast message={toast} />
    </Screen>
  )
}
