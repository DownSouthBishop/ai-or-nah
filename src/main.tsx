import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Navigate, RouterProvider, useParams } from 'react-router'
import { Screen } from './components/layout'
import DevComponents from './pages/DevComponents'
import FirstDone from './pages/FirstDone'
import Groups from './pages/Groups'
import Hard from './pages/Hard'
import Parents from './pages/Parents'
import Plus from './pages/Plus'
import Settings from './pages/Settings'
import Home from './pages/Home'
import Learn from './pages/Learn'
import SharedLanding from './pages/SharedLanding'
import You from './pages/You'
import Result from './pages/Result'
import RoundPage from './pages/Round'
import Share from './pages/Share'
import './index.css'

// ponytail: localStorage flag until stage 1 gives us a real player row to check.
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
      <h1 className="font-display text-[34px] leading-none font-extrabold tracking-[-1px]">That broke.</h1>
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
      <h1 className="font-display text-[34px] leading-none font-extrabold tracking-[-1px]">Come back when you are 18.</h1>
      <p className="text-muted">This game uses realistic scams and fakes, so it is for adults only. Thanks for being straight with us.</p>
    </Screen>
  )
}

// Admin code is split out so players never download it.
const adminPage = (load: () => Promise<{ default: React.ComponentType }>) => async () => ({ Component: (await load()).default })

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
      { path: '/s/:token', element: <SharedLanding /> },
      { path: '/groups', element: <Groups /> },
      { path: '/learn', element: <Learn /> },
      { path: '/you', element: <You /> },
      { path: '/first-done', element: <FirstDone /> },
      { path: '/home', element: <Home /> },
      { path: '/result/:sessionId', element: <Result /> },
      { path: '/share/:sessionId', element: <Share /> },
      { path: '/parents', element: <Parents /> },
      { path: '/hard', element: <Hard /> },
      { path: '/you/plus', element: <Plus /> },
      { path: '/settings', element: <Settings /> },
      { path: '/not-yet', element: <NotYet /> },
      {
        path: '/admin',
        lazy: adminPage(() => import('./pages/admin/AdminLayout')),
        children: [
          { index: true, element: <Navigate to="/admin/items" replace /> },
          { path: 'items', lazy: adminPage(() => import('./pages/admin/Items')) },
          { path: 'tells', lazy: adminPage(() => import('./pages/admin/Tells')) },
          { path: 'daily', lazy: adminPage(() => import('./pages/admin/Daily')) },
          { path: 'moderation', lazy: adminPage(() => import('./pages/admin/Moderation')) },
          { path: 'stats', lazy: adminPage(() => import('./pages/admin/Stats')) },
        ],
      },
      { path: '/dev/components', element: <DevComponents /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
