import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Navigate, RouterProvider, useLocation } from 'react-router'
import { Screen, TabBar } from './components/layout'
import DevComponents from './pages/DevComponents'
import FirstDone from './pages/FirstDone'
import Home from './pages/Home'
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

const TAB_ROUTES = ['/home', '/groups', '/learn', '/you']

// Each route renders its own name until its stage builds the real screen.
function Placeholder() {
  const { pathname } = useLocation()
  return (
    <Screen>
      <h1 className="font-display text-[34px] leading-none font-extrabold tracking-[-1px]">{pathname}</h1>
      <p className="text-muted">Not built yet.</p>
      {TAB_ROUTES.includes(pathname) && <TabBar />}
    </Screen>
  )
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

const PLACEHOLDER_ROUTES = [
  '/s/:token', '/groups', '/learn',
  '/you', '/you/plus', '/settings', '/parents', '/hard', '/admin/*',
]

const router = createBrowserRouter([
  {
    errorElement: <Crashed />,
    children: [
      { path: '/', element: <Root /> },
      { path: '/play/first', element: <RoundPage key="first" kind="first" /> },
      { path: '/play/daily', element: <RoundPage key="daily" kind="daily" /> },
      { path: '/play/practice', element: <RoundPage key="practice" kind="practice" /> },
      { path: '/first-done', element: <FirstDone /> },
      { path: '/home', element: <Home /> },
      { path: '/result/:sessionId', element: <Result /> },
      { path: '/share/:sessionId', element: <Share /> },
      ...PLACEHOLDER_ROUTES.map((path) => ({ path, element: <Placeholder /> })),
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
