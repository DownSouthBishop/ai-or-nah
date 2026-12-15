import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Navigate, RouterProvider, useParams } from 'react-router'
import { Screen } from './components/layout'
import { track } from './lib/analytics'
import { applyPrefs } from './lib/feedback'
import './lib/theme' // apply the saved appearance and follow system changes
import './lib/install' // must listen for the install prompt from the very first page
import RoundPage from './pages/Round'
import './index.css'

// Only the round screen ships in the first bundle: a first-time visitor sees item one fast.
// Every other screen loads when it is first opened.
const page = (load: () => Promise<{ default: React.ComponentType }>) => async () => ({ Component: (await load()).default })

// Returning players go home; everyone else starts playing at once.
function Root() {
  let returning = false
  try {
    returning = localStorage.getItem('aon_returning') === '1'
  } catch {
    /* storage blocked: treat as first visit */
  }
  return <Navigate to={returning ? '/home' : '/play/first'} replace />
}

// Error boundary for every route: a crash shows a way out instead of a blank screen.
function Crashed() {
  return (
    <Screen className="justify-center">
      <h1 className="font-display text-[2.125rem] leading-none font-extrabold tracking-[-1px]">That broke.</h1>
      <p className="text-muted">Something went wrong on our side.</p>
      <a href="/home" className="flex h-14 items-center justify-center rounded-[20px] bg-ai font-display text-xl font-extrabold text-bg">
        Back to home
      </a>
    </Screen>
  )
}

function FriendRound() {
  const { token } = useParams()
  return <RoundPage key={token} kind="friend" token={token} />
}

// Under-18 stop page: friendly, no way around it from here.
function NotYet() {
  return (
    <Screen className="justify-center gap-5">
      <h1 className="font-display text-[2.125rem] leading-none font-extrabold tracking-[-1px]">Come back when you are 18.</h1>
      <p className="text-muted">This game uses realistic scams and fakes, so it is for adults only. Thanks for being straight with us.</p>
    </Screen>
  )
}

const router = createBrowserRouter([
  {
    errorElement: <Crashed />,
    children: [
      { path: '/', element: <Root /> },
      { path: '/play/first', element: <RoundPage key="first" kind="first" /> },
      { path: '/play/daily', element: <RoundPage key="daily" kind="daily" /> },
      { path: '/play/practice', element: <RoundPage key="practice" kind="practice" /> },
      { path: '/play/revisit', element: <RoundPage key="revisit" kind="revisit" /> },
      { path: '/play/friend/:token', element: <FriendRound /> },
      { path: '/not-yet', element: <NotYet /> },
      { path: '/s/:token', lazy: page(() => import('./pages/SharedLanding')) },
      { path: '/groups', lazy: page(() => import('./pages/Groups')) },
      { path: '/learn', lazy: page(() => import('./pages/Learn')) },
      { path: '/you', lazy: page(() => import('./pages/You')) },
      { path: '/first-done', lazy: page(() => import('./pages/FirstDone')) },
      { path: '/home', lazy: page(() => import('./pages/Home')) },
      { path: '/result/:sessionId', lazy: page(() => import('./pages/Result')) },
      { path: '/share/:sessionId', lazy: page(() => import('./pages/Share')) },
      { path: '/parents', lazy: page(() => import('./pages/Parents')) },
      { path: '/hard', lazy: page(() => import('./pages/Hard')) },
      { path: '/host', lazy: page(() => import('./pages/Host')) },
      { path: '/host/:id', lazy: page(() => import('./pages/Host')) },
      { path: '/join', lazy: page(() => import('./pages/Join')) },
      { path: '/live/:id', lazy: page(() => import('./pages/Join')) },
      { path: '/kit', lazy: page(() => import('./pages/Kit')) },
      { path: '/kit/:doc', lazy: page(() => import('./pages/KitPrint')) },
      { path: '/you/plus', lazy: page(() => import('./pages/Plus')) },
      { path: '/settings', lazy: page(() => import('./pages/Settings')) },
      {
        path: '/admin',
        lazy: page(() => import('./pages/admin/AdminLayout')),
        children: [
          { index: true, element: <Navigate to="/admin/items" replace /> },
          { path: 'items', lazy: page(() => import('./pages/admin/Items')) },
          { path: 'tells', lazy: page(() => import('./pages/admin/Tells')) },
          { path: 'daily', lazy: page(() => import('./pages/admin/Daily')) },
          { path: 'moderation', lazy: page(() => import('./pages/admin/Moderation')) },
          { path: 'stats', lazy: page(() => import('./pages/admin/Stats')) },
          { path: 'sales', lazy: page(() => import('./pages/admin/Sales')) },
        ],
      },
      { path: '/dev/components', lazy: page(() => import('./pages/DevComponents')) },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])

applyPrefs()
track('app_open')

// Offline shell + installability. Production only: a service worker in dev serves stale code.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}))
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
