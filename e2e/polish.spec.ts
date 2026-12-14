import { createClient } from '@supabase/supabase-js'
import { expect, test } from '@playwright/test'
import { execSync } from 'node:child_process'

const REF = 'qqhbgjzntveookubeggz'

test('analytics: own events land in the events table, nothing else', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('/play/first')
  for (let i = 0; i < 3; i++) {
    await page.getByRole('button', { name: /^(AI|Scam)$/ }).first().click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/It was/)
    await page.getByRole('button', { name: i === 2 ? /See my score/ : /^Next/ }).click()
  }
  await expect(page).toHaveURL(/\/first-done$/)
  const playerId = await page.evaluate(() => JSON.parse(localStorage.getItem('sb-qqhbgjzntveookubeggz-auth-token')!).user.id)
  // Hidden page = flush now (keepalive), the same path a closing tab takes.
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await page.waitForTimeout(6000)

  const keys = JSON.parse(execSync(`supabase projects api-keys --project-ref ${REF} -o json`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))
  const svc = createClient(`https://${REF}.supabase.co`, keys.find((k: { name: string }) => k.name === 'service_role').api_key, { auth: { persistSession: false } })
  const { data } = await svc.from('events').select('name, props').eq('player_id', playerId)
  const names = new Set((data ?? []).map((e) => e.name))
  for (const n of ['app_open', 'first_session_start', 'item_shown', 'swipe', 'reveal_seen', 'first_session_complete', 'email_prompt_shown']) {
    expect(names, n).toContain(n)
  }
  const swipe = data!.find((e) => e.name === 'swipe')!.props
  expect(swipe).toMatchObject({ input: 'tap', confidence: 60 })
  expect(JSON.stringify(data)).not.toMatch(/@|correct_answer/) // no personal data, no answers
})

test('plus perks: history charts and badge for Plus, server-side gated for free players', async ({ page }) => {
  test.setTimeout(180_000)
  const keys = JSON.parse(execSync(`supabase projects api-keys --project-ref ${REF} -o json`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))
  const svc = createClient(`https://${REF}.supabase.co`, keys.find((k: { name: string }) => k.name === 'service_role').api_key, { auth: { persistSession: false } })

  // Free player: the server sends no history at all, and the screens say it comes with Plus.
  await page.goto('/you')
  await expect(page.getByText(/Your last 30 dailies as a chart come with/)).toBeVisible({ timeout: 20_000 })
  const token = await page.evaluate(() => JSON.parse(localStorage.getItem('sb-qqhbgjzntveookubeggz-auth-token')!))
  const free = await (await page.request.post(`https://${REF}.supabase.co/functions/v1/get_profile`, {
    headers: { Authorization: `Bearer ${token.access_token}`, apikey: keys.find((k: { name: string }) => k.name === 'anon').api_key }, data: {},
  })).json()
  expect(free.history).toBeNull()

  // With only the 12 sample items, the 60-day no-repeat rule stops the nightly build after day one.
  // Fixture: make sure today (UTC, the test time zone) has a set, as an admin would.
  const today = new Date().toISOString().slice(0, 10)
  const { data: existing } = await svc.from('daily_sets').select('id').eq('day', today).maybeSingle()
  if (!existing) {
    const { data: last } = await svc.from('daily_sets').select('number').order('number', { ascending: false }).limit(1).maybeSingle()
    const { data: set } = await svc.from('daily_sets').insert({ day: today, number: (last?.number ?? 0) + 1 }).select('id').single()
    const live = []
    for (const [type, n] of [['photo', 3], ['voice', 3], ['text', 4]] as const) {
      const { data } = await svc.from('items').select('id').eq('status', 'live').eq('type', type).limit(n)
      live.push(...data!)
    }
    await svc.from('daily_set_items').insert(live.map((i, n) => ({ daily_id: set!.id, position: n + 1, item_id: i.id })))
  }

  // Make this player Plus (as the Stripe webhook would) and play today's daily.
  await svc.from('players').update({ plus_until: new Date(Date.now() + 30 * 86_400_000).toISOString() }).eq('id', token.user.id)
  await page.goto('/play/daily')
  for (let i = 0; i < 10; i++) {
    await page.getByRole('button', { name: /^(AI|Scam)$/ }).first().click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/It was/)
    await page.getByRole('button', { name: i === 9 ? /See my score/ : /^Next/ }).click()
  }
  await expect(page).toHaveURL(/\/result\//)

  await page.goto('/you')
  await expect(page.getByRole('img', { name: /badge, Plus/ })).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('table', { name: 'Daily score history' })).toBeAttached()
  await page.goto('/learn')
  await expect(page.getByText('Calibration over time')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('table', { name: 'Pretty-sure hit rate by week' })).toBeAttached()
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/18-learn-plus.png`, fullPage: true })
  await page.goto('/you')
  await expect(page.getByRole('img', { name: /badge, Plus/ })).toBeVisible()
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/19-you-plus.png`, fullPage: true })
})

test('appearance: light mode applies, persists, follows system; hard mode stays dark', async ({ page }) => {
  const shot = (n: string) => process.env.SHOTS_DIR ? page.screenshot({ path: `${process.env.SHOTS_DIR}/${n}.png` }) : null
  const html = page.locator('html')
  const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor)

  await page.goto('/settings')
  await page.locator('label', { hasText: /^Light$/ }).click() // what a tap hits
  await expect(html).toHaveAttribute('data-mode', 'light')
  expect(await bg()).toBe('rgb(246, 245, 241)')
  await shot('20-light-settings')

  await page.reload() // persists, and is applied before the app script runs
  await expect(html).toHaveAttribute('data-mode', 'light')
  await expect(page.getByRole('radio', { name: 'Light' })).toBeChecked()

  await page.goto('/play/first')
  await expect(page.getByRole('heading', { name: /Real photo, or AI\?/ })).toBeVisible()
  await shot('21-light-round')
  await page.getByRole('button', { name: /^(AI|Scam)$/ }).first().click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/It was/)
  await shot('22-light-reveal')

  // Hard mode keeps its own dark theme even in light mode.
  await page.goto('/hard')
  await expect(page.getByText(/Level \d of 5/)).toBeVisible()
  expect(await page.locator('main').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(20, 22, 14)')

  // System follows the device setting.
  await page.goto('/settings')
  await page.locator('label', { hasText: /^System$/ }).click() // what a tap hits
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(html).toHaveAttribute('data-mode', 'dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(html).toHaveAttribute('data-mode', 'light')
  await page.locator('label', { hasText: /^Dark$/ }).click() // what a tap hits
  await expect(html).toHaveAttribute('data-mode', 'dark')
})

test('keyboard: the skip link is the first stop and jumps to the content', async ({ page }) => {
  await page.goto('/play/first')
  await expect(page.getByRole('heading', { name: /Real photo, or AI\?/ })).toBeVisible()
  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: 'Skip to content' })
  await expect(skip).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('#main')).toBeFocused()
})

test('reduce motion from settings applies immediately', async ({ page }) => {
  await page.goto('/settings')
  const box = page.getByRole('checkbox', { name: 'Reduce motion' })
  await expect(box).toBeEnabled()
  await box.check()
  await expect(page.locator('html')).toHaveAttribute('data-reduce-motion', 'true')
})

test('installable: manifest, icons and service worker are served', async ({ request }) => {
  const manifest = await (await request.get('/manifest.webmanifest')).json()
  expect(manifest).toMatchObject({ name: 'AI or Nah?', display: 'standalone', background_color: '#0F0F13' })
  for (const icon of manifest.icons) expect((await request.get(icon.src)).ok(), icon.src).toBe(true)
  expect(manifest.icons.some((i: { purpose: string }) => i.purpose === 'maskable')).toBe(true)
  expect((await request.get('/sw.js')).ok()).toBe(true)
})

test('offline: a round shows a friendly offline state', async ({ page, context }) => {
  await page.goto('/home')
  await expect(page.getByRole('link', { name: /Practice/ })).toBeVisible({ timeout: 15_000 })
  await context.setOffline(true)
  await page.getByRole('link', { name: /Practice/ }).click()
  await expect(page.getByRole('heading', { name: 'You are offline.' })).toBeVisible()
  await context.setOffline(false)
})

test('large text: with the browser font at Very Large, no screen clips or scrolls sideways', async ({ page }) => {
  test.setTimeout(90_000)
  // Chrome's "Very Large" font setting makes 1rem = 24px; type is in rem, so it scales.
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '150%' }))
  const clipped = () => page.evaluate(() => {
    const bad: string[] = []
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push(`page scrolls sideways (${document.documentElement.scrollWidth}px)`)
    for (const el of document.querySelectorAll<HTMLElement>('#root *')) {
      const s = getComputedStyle(el)
      if (!el.textContent?.trim() || s.display === 'none' || el.closest('.sr-only')) continue
      const hides = [s.overflowX, s.overflowY].some((o) => o === 'hidden' || o === 'clip')
      if (hides && (el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2)) bad.push(`${el.tagName} "${el.textContent.trim().slice(0, 30)}"`)
    }
    return bad
  })
  const shot = (n: string) => process.env.SHOTS_DIR ? page.screenshot({ path: `${process.env.SHOTS_DIR}/${n}.png`, fullPage: true }) : null

  await page.goto('/play/first')
  await expect(page.getByRole('heading', { name: /Real photo, or AI\?/ })).toBeVisible()
  expect(await clipped(), 'round').toEqual([])
  await shot('23-large-round')
  await page.getByRole('button', { name: /^(AI|Scam)$/ }).first().click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/It was/)
  expect(await clipped(), 'reveal').toEqual([])
  await shot('24-large-reveal')
  for (const path of ['/home', '/learn', '/you', '/settings', '/plus', '/groups']) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    expect(await clipped(), path).toEqual([])
    await shot(`25-large${path.replace('/', '-')}`)
  }
})
