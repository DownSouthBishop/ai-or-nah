import { ADULT } from './age'
import { expect, test, type Page } from '@playwright/test'

const SHOTS = process.env.SHOTS_DIR

// The native share sheet blocks automation; without it the app falls back to copying.
test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined })
    Object.defineProperty(navigator, 'canShare', { value: undefined })
  })
})

async function playFirst(page: Page) {
  await page.goto('/play/first')
  for (let i = 0; i < 3; i++) {
    await page.getByRole('button', { name: /^(AI|Scam)$/ }).first().click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/It was/)
    await page.getByRole('button', { name: i === 2 ? /See my score/ : /^Next/ }).click()
  }
  await expect(page).toHaveURL(/\/first-done$/)
}

test('friend link: signed-out friend plays the same round and gets a head-to-head', async ({ page, browser }) => {
  test.setTimeout(120_000)
  await playFirst(page)
  const sessionId = await page.evaluate(() => sessionStorage.getItem('aon_first_session'))
  await page.goto(`/share/${sessionId}`)
  await page.getByRole('button', { name: 'Copy link' }).click()
  // Wait for the app to confirm the copy, or the clipboard may still hold a link from an earlier test.
  await expect(page.getByRole('status')).toHaveText('Link copied.')
  const link = await page.evaluate(() => navigator.clipboard.readText())
  const path = new URL(link).pathname
  expect(path).toMatch(/^\/s\//)

  // A brand-new browser profile: no account, no storage.
  const friendCtx = await browser.newContext({ baseURL: 'http://127.0.0.1:5173', timezoneId: 'UTC', storageState: ADULT })
  const friend = await friendCtx.newPage()
  await friend.goto(path)
  await expect(friend.getByRole('heading', { name: /A friend got \d\/3\. Can you beat it\?/ })).toBeVisible()
  if (SHOTS) await friend.screenshot({ path: `${SHOTS}/9-friend-landing.png` })
  await friend.getByRole('link', { name: /Play now/ }).click()
  await expect(friend.getByText('Friend round')).toBeVisible()
  for (let i = 0; i < 3; i++) {
    await friend.getByRole('button', { name: /^(AI|Scam|Nah|Legit)$/ }).first().click()
    await expect(friend.getByRole('heading', { level: 1 })).toHaveText(/It was/)
    await friend.getByRole('button', { name: i === 2 ? /See my score/ : /^Next/ }).click()
  }
  await expect(friend).toHaveURL(/\/result\//)
  await expect(friend.getByText(/You \d\/3 · Your friend \d\/3/)).toBeVisible()
  await expect(friend.getByRole('button', { name: 'Send yours back' })).toBeVisible()
  // The soft email ask follows a friend's first round (spec, Prompt 4).
  await expect(friend.getByRole('heading', { name: 'Save your streak' })).toBeVisible()
  await friendCtx.close()
})

test('groups: create a group, a second player joins by code', async ({ page, browser }) => {
  await page.goto('/groups')
  await page.getByRole('button', { name: 'Start a group' }).click()
  await page.getByPlaceholder('Dorm 4B').fill('Test Dorm')
  await page.getByRole('button', { name: /Make it and share the code/ }).click()
  await expect(page.getByRole('status')).toHaveText(/Code [A-Z0-9]{6} copied\./)
  const code = (await page.getByRole('status').textContent())!.match(/Code ([A-Z0-9]{6})/)![1]
  await expect(page.getByRole('tab', { name: 'Test Dorm', selected: true })).toBeVisible()
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/10-groups.png` })

  const other = await (await browser.newContext({ baseURL: 'http://127.0.0.1:5173', timezoneId: 'UTC', storageState: ADULT })).newPage()
  await other.goto('/groups')
  await other.getByPlaceholder('DORM4B').fill(code.toLowerCase())
  await other.getByRole('button', { name: 'Join' }).click()
  await expect(other.getByRole('status')).toHaveText('You are in.')
  await expect(other.getByRole('tab', { name: 'Test Dorm' })).toBeVisible()

  await other.getByPlaceholder('DORM4B').fill('ZZZZZZ')
  await other.getByRole('button', { name: 'Join' }).click()
  await expect(other.getByRole('status')).toHaveText('No group with that code.')
})

test('sheets can always be closed: X button and backdrop tap (group + report)', async ({ page }) => {
  await page.goto('/groups')
  const sheet = page.getByRole('dialog', { name: 'Name your group' })
  await page.getByRole('button', { name: 'Start a group' }).click()
  await expect(sheet).toBeVisible()
  await sheet.getByRole('button', { name: 'Close' }).click()
  await expect(sheet).toBeHidden()
  // Tap the dimmed area above the sheet.
  await page.getByRole('button', { name: 'Start a group' }).click()
  await expect(sheet).toBeVisible()
  await page.mouse.click(20, 20)
  await expect(sheet).toBeHidden()
  await expect(page.getByRole('status')).not.toHaveText(/Code/) // nothing was created
  await page.getByRole('link', { name: 'Back to home' }).click()
  await expect(page).toHaveURL(/\/home$/)

  await page.goto('/play/first')
  await page.getByRole('button', { name: /^(AI|Scam)$/ }).first().click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/It was/)
  const report = page.getByRole('dialog', { name: 'Report this item' })
  await page.getByRole('button', { name: 'Report' }).click()
  await expect(report).toBeVisible()
  await report.getByRole('button', { name: 'Close' }).click()
  await expect(report).toBeHidden()
})

test('group board updates live when a member finishes the daily', async ({ page }) => {
  test.setTimeout(150_000)
  const { createClient } = await import('@supabase/supabase-js')
  const { execSync } = await import('node:child_process')
  const REF = 'qqhbgjzntveookubeggz'
  const keys = JSON.parse(execSync(`supabase projects api-keys --project-ref ${REF} -o json`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))
  const anonKey = keys.find((k: { name: string }) => k.name === 'anon').api_key

  // Record realtime frames so the test proves the push arrived (not a lucky 20s poll).
  const frames: string[] = []
  page.on('websocket', (ws) => ws.on('framereceived', (f) => { frames.push(String(f.payload)) }))

  // Watcher: makes a group and keeps its board open.
  await page.goto('/groups')
  await page.getByRole('button', { name: 'Start a group' }).click()
  await page.getByPlaceholder('Dorm 4B').fill('Live Board')
  await page.getByRole('button', { name: /Make it and share the code/ }).click()
  await expect(page.getByRole('status')).toHaveText(/Code [A-Z0-9]{6} copied./)
  const code = (await page.getByRole('status').textContent())!.match(/Code ([A-Z0-9]{6})/)![1]
  await expect(page.getByText('Nobody here yet. Share your code.')).toBeVisible()
  await page.waitForTimeout(2000) // let the realtime subscription settle

  // A second player joins and plays today's daily through the API.
  const b = createClient(`https://${REF}.supabase.co`, anonKey, { auth: { persistSession: false } })
  await b.auth.signInAnonymously()
  await b.rpc('join_group', { p_code: code })
  const { data: round } = await b.functions.invoke('get_round', { body: { kind: 'daily' } })
  for (const item of round.items) {
    await b.functions.invoke('submit_swipe', { body: {
      session_id: round.session_id, item_id: item.id, answer: item.question === 'scam_or_legit' ? 'scam' : 'ai', confidence: 60, latency_ms: 900,
    } })
  }
  await b.functions.invoke('finish_session', { body: { session_id: round.session_id } })

  // The board updates, and the realtime ping is what delivered it.
  await expect(page.getByRole('list', { name: 'Leaderboard' }).getByText(/\d+\/10/)).toBeVisible({ timeout: 8000 })
  // Broadcasts arrive in the compact realtime format (event name unquoted), so match loosely.
  const pushed = frames.filter((f) => f.includes('realtime:group:') && f.includes('finished'))
  expect(pushed.length, 'finished broadcast received').toBeGreaterThan(0)
  expect(pushed.join('')).not.toContain('"score"') // the ping carries no scores
})

test('learn and you: learned tells open a sheet, profile shows rank and stats', async ({ page }) => {
  await playFirst(page)
  await page.goto('/learn')
  await expect(page.getByText(/^\d+ of \d+$/)).toBeVisible() // total = verified tells, which tests can change
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/11-learn.png` })
  const chip = page.locator('ul button').first()
  const name = await chip.textContent()
  await chip.click()
  await expect(page.getByRole('dialog').getByRole('heading', { name: name! })).toBeVisible()
  await expect(page.getByRole('dialog').getByText('Do this')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByText('Answer a few more to see this.')).toBeVisible() // < 10 pretty-sure answers

  await page.getByRole('link', { name: 'You' }).click()
  await expect(page.getByRole('img', { name: 'Easy Mark badge' })).toBeVisible()
  await expect(page.getByText('Day streak')).toBeVisible()
  await expect(page.getByRole('img', { name: /Rank ladder/ })).toBeVisible()
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/12-you.png` })
})

test('a share link that fails to load offers a retry; only a missing link says expired', async ({ page }) => {
  await page.route('**/functions/v1/get_share', (r) => r.abort('internetdisconnected'))
  await page.goto('/s/nosuchlink123')
  await expect(page.getByRole('heading', { name: "Couldn't load this." })).toBeVisible()
  await page.unroute('**/functions/v1/get_share')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { name: 'That link has expired.' })).toBeVisible()
})
