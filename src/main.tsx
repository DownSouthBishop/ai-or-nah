import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Navigate, RouterProvider, useLocation } from 'react-router'
import { Screen, TabBar } from './components/layout'
import DevComponents from './pages/DevComponents'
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

const PLACEHOLDER_ROUTES = [
  '/play/first', '/play/daily', '/play/practice', '/first-done', '/home',
  '/result/:sessionId', '/share/:sessionId', '/s/:token', '/groups', '/learn',
  '/you', '/you/plus', '/settings', '/parents', '/hard', '/admin/*',
]

const router = createBrowserRouter([
  { path: '/', element: <Root /> },
  ...PLACEHOLDER_ROUTES.map((path) => ({ path, element: <Placeholder /> })),
  { path: '/dev/components', element: <DevComponents /> },
  { path: '*', element: <Navigate to="/" replace /> },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
