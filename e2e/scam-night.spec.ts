import { createClient } from '@supabase/supabase-js'
import { expect, test } from '@playwright/test'
import { execSync } from 'node:child_process'
import { ADULT } from './age'

// A whole Scam Night: a TV-sized host screen and a phone in separate browsers.
const REF = 'qqhbgjzntveookubeggz'
const keys = JSON.parse(execSync(`supabase projects api-keys --project-ref ${REF} -o json`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))
const svc = createClient(`https://${REF}.supabase.co`, keys.find((k: { name: string }) => k.name === 'service_role').api_key, { auth: { persistSession: false } })
const SHOTS = process.env.SHOTS_DIR

test('host mode: the room joins by code, votes on phones, and the screen reveals and scores', async ({ browser }) => {
  test.setTimeout(240_000)
  const tv = await (await browser.newContext({ baseURL: 'http://127.0.0.1:5173', viewport: { width: 1366, height: 768 }, storageState: ADULT })).newPage()

  // Without a pass, hosting points to the kit.
  await tv.goto('/host')
  await expect(tv.getByRole('link', { name: 'Back to home' })).toBeVisible()
  await tv.getByRole('button', { name: 'Start the game' }).click()
  await expect(tv.getByRole('alert')).toContainText('Hosting Scam Night needs Plus, a game night or the kit', { timeout: 20_000 }) // first call: sign-in + a cold function

  const hostId = await tv.evaluate(() => JSON.parse(localStorage.getItem('sb-qqhbgjzntveookubeggz-auth-token')!).user.id)
  await svc.from('players').update({ host_until: new Date(Date.now() + 86_400_000).toISOString() }).eq('id', hostId)
  try {
    await tv.getByRole('button', { name: 'Start the game' }).click()
    await expect(tv).toHaveURL(/\/host\/[0-9a-f-]{36}$/)
    await expect(tv.getByRole('heading', { name: 'Join on your phone' })).toBeVisible()
    const code = (await tv.locator('p[aria-label^="Code"]').textContent())!.trim()
    expect(code).toMatch(/^[A-Z2-9]{6}$/)
    if (SHOTS) await tv.screenshot({ path: `${SHOTS}/30-host-lobby.png` })

    const phone = await (await browser.newContext({ baseURL: 'http://127.0.0.1:5173', storageState: ADULT, viewport: { width: 412, height: 915 } })).newPage()
    await phone.goto('/join')
    await expect(phone.getByRole('link', { name: 'Back to home' })).toBeVisible()
    await phone.getByLabel('Code on the screen').fill(code.toLowerCase())
    await phone.getByRole('button', { name: 'Join' }).click()
    await expect(phone.getByRole('heading', { name: "You're in." })).toBeVisible()
    await expect(tv.getByRole('status')).toHaveText('1 person has joined', { timeout: 10_000 })

    // A clicker sends Space or the right arrow.
    await tv.keyboard.press('Space')
    await expect(tv.getByText(/0 of 1 answered/)).toBeVisible()
    const answer = phone.getByRole('button', { name: /^(AI|Scam)$/ })
    await expect(answer).toBeVisible({ timeout: 10_000 })
    if (SHOTS) await phone.screenshot({ path: `${SHOTS}/31-phone-question.png` })
    await answer.click()
    await expect(phone.getByText(/Locked in/)).toBeVisible()
    await expect(tv.getByText(/1 of 1 answered/)).toBeVisible({ timeout: 10_000 })
    if (SHOTS) await tv.screenshot({ path: `${SHOTS}/32-host-question.png` })

    await tv.keyboard.press('ArrowRight')
    await expect(tv.getByRole('heading', { level: 1 })).toHaveText(/^It was /)
    await expect(phone.getByRole('heading', { name: /^(Right\.|Not this time\.)$/ })).toBeVisible({ timeout: 10_000 })
    if (SHOTS) await tv.screenshot({ path: `${SHOTS}/33-host-reveal.png` })

    // Run through to the end with the on-screen button.
    for (let i = 0; i < 20 && !(await tv.getByRole('heading', { name: /The room got|Thanks for playing/ }).isVisible()); i++) {
      const next = tv.getByRole('button', { name: /^(Reveal|Next item|See the results)$/ })
      const label = await next.textContent()
      await next.click()
      await expect(next).not.toHaveText(label!, { timeout: 10_000 }).catch(() => {})
    }
    await expect(tv.getByRole('heading', { name: /The room got \d+% right\./ })).toBeVisible()
    await expect(phone.getByRole('heading', { name: /^You got \d of \d\.$/ })).toBeVisible({ timeout: 10_000 })
    if (SHOTS) await tv.screenshot({ path: `${SHOTS}/34-host-done.png` })
  } finally {
    await svc.from('live_sessions').delete().eq('host_id', hostId)
    await svc.from('players').update({ host_until: null }).eq('id', hostId)
  }
})

test('the kit page takes an enquiry, and the printables open', async ({ page }) => {
  const email = `e2e-kit-${Date.now()}@example.com`
  await page.goto('/kit')
  await expect(page.getByRole('heading', { name: 'Run a Scam Night' })).toBeVisible()
  await page.getByLabel('Your name').fill('Pat Tester')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Who is it for?').selectOption('library')
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByRole('status')).toContainText('We will email you')
  const { data } = await svc.from('leads').select('name, audience').eq('email', email).single()
  expect(data).toEqual({ name: 'Pat Tester', audience: 'library' })
  await svc.from('leads').delete().eq('email', email)

  await page.getByRole('link', { name: 'Read the host script' }).click()
  await expect(page.getByRole('heading', { name: 'Scam Night: host script' })).toBeVisible()
  await page.goto('/kit/card')
  await expect(page.getByRole('heading', { name: 'Before you send money' })).toBeVisible()
})

test('Party Pack: Last One Standing with named phones; a wrong answer goes out; the survivor wins', async ({ browser }) => {
  test.setTimeout(300_000)
  const ctx = (w: number, h: number) => browser.newContext({ baseURL: 'http://127.0.0.1:5173', viewport: { width: w, height: h }, storageState: ADULT })
  const tv = await (await ctx(1366, 768)).newPage()
  await tv.goto('/host')
  await tv.locator('label', { hasText: 'Last One Standing' }).click()
  await expect(tv.getByText(/one game night/)).toBeVisible()
  await tv.getByRole('button', { name: 'Buy a game night, $4.99' }).click()
  await expect(tv.getByRole('alert')).toHaveText('Purchases open soon.', { timeout: 20_000 }) // Stripe keys not set yet

  const hostId = await tv.evaluate(() => JSON.parse(localStorage.getItem('sb-qqhbgjzntveookubeggz-auth-token')!).user.id)
  await svc.from('players').update({ party_credits: 1 }).eq('id', hostId)
  try {
    await tv.reload()
    await tv.locator('label', { hasText: 'Last One Standing' }).click()
    await expect(tv.getByText(/You have 1 game night/)).toBeVisible()
    await tv.getByRole('button', { name: 'Start the game' }).click()
    await expect(tv.getByText('Last One Standing')).toBeVisible()
    const code = (await tv.locator('p[aria-label^="Code"]').textContent())!.trim()
    const sessionId = tv.url().split('/').pop()!

    const join = async (name: string) => {
      const p = await (await ctx(412, 915)).newPage()
      await p.goto('/join')
      await p.getByLabel('Code on the screen').fill(code)
      await p.getByLabel('Your name on the screen (optional)').fill(name)
      await p.getByRole('button', { name: 'Join' }).click()
      await expect(p.getByText(`You are ${name}`)).toBeVisible()
      return p
    }
    const ann = await join('Ann')
    const bea = await join('Bea')
    await expect(tv.getByRole('list', { name: 'Players' })).toContainText('Bea', { timeout: 10_000 })
    if (SHOTS) await tv.screenshot({ path: `${SHOTS}/35-party-lobby.png` })

    const { data: sess } = await svc.from('live_sessions').select('item_ids').eq('id', sessionId).single()
    const flip: Record<string, string> = { AI: 'Real', Real: 'AI', Scam: 'Legit', Legit: 'Scam' }
    const label: Record<string, string> = { ai: 'AI', real: 'Real', scam: 'Scam', legit: 'Legit' }
    for (let pos = 0; pos < sess!.item_ids.length; pos++) {
      await tv.keyboard.press('Space') // start, or next item
      const { data: a } = await svc.from('item_answers').select('correct_answer').eq('item_id', sess!.item_ids[pos]).single()
      const right = label[a!.correct_answer]
      await ann.getByRole('button', { name: right, exact: true }).click({ timeout: 15_000 })
      if (pos === 0) await bea.getByRole('button', { name: flip[right], exact: true }).click({ timeout: 15_000 })
      await expect(tv.getByText(pos === 0 ? '2 of 2 answered' : /answered/)).toBeVisible({ timeout: 10_000 })
      await tv.keyboard.press('Space') // reveal
      await expect(tv.getByRole('heading', { level: 1 })).toHaveText(/^It was /)
      if (pos === 0) {
        await expect(tv.getByRole('status').filter({ hasText: 'Out this round' })).toContainText('Bea')
        await expect(bea.getByText('You are out. Keep guessing for fun.')).toBeVisible({ timeout: 10_000 })
        if (SHOTS) await tv.screenshot({ path: `${SHOTS}/36-party-reveal.png` })
      }
    }
    await tv.keyboard.press('Space') // results
    await expect(tv.getByText('The last one standing')).toBeVisible()
    await expect(tv.getByRole('heading', { name: 'Ann' })).toBeVisible()
    await expect(ann.getByText('You are still standing. You win.')).toBeVisible({ timeout: 10_000 })
    if (SHOTS) await tv.screenshot({ path: `${SHOTS}/37-party-winner.png` })
  } finally {
    await svc.from('live_sessions').delete().eq('host_id', hostId)
    await svc.from('players').update({ party_credits: 0 }).eq('id', hostId)
  }
})
