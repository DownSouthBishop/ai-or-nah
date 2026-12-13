import { expect, test } from '@playwright/test'

const SHOTS = process.env.SHOTS_DIR
// Explicitly empty storage: config defaults (the pre-confirmed adult) apply to newContext too.
const BASE = { baseURL: 'http://127.0.0.1:5173', timezoneId: 'UTC', storageState: { cookies: [], origins: [] } }

test('18+ gate shows once over the first item; Not yet stops play', async ({ browser }) => {
  const ctx = await browser.newContext(BASE) // no stored confirmation
  const page = await ctx.newPage()
  await page.goto('/play/first')
  const gate = page.getByRole('dialog', { name: /You must be 18 or older/ })
  await expect(gate).toBeVisible()
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/13-age-gate.png` })
  await page.keyboard.press('Escape') // must not dismiss the gate
  await expect(gate).toBeVisible()
  const saved = page.waitForResponse((r) => r.url().includes('/rest/v1/players') && r.request().method() === 'PATCH')
  await gate.getByRole('button', { name: 'I am 18 or older' }).click()
  expect((await saved).ok()).toBe(true)
  await expect(gate).toBeHidden()
  await page.evaluate(() => localStorage.removeItem('aon_age_ok')) // the server flag alone must keep it hidden
  await page.reload()
  await expect(page.getByRole('heading', { name: /Real photo, or AI\?/ })).toBeVisible()
  await page.waitForTimeout(1500)
  await expect(gate).toBeHidden()

  const minor = await (await browser.newContext(BASE)).newPage()
  await minor.goto('/play/first')
  await minor.getByRole('button', { name: 'Not yet' }).click()
  await expect(minor).toHaveURL(/\/not-yet$/)
  await ctx.close()
})

test('parents mode: five scam-or-legit items, plain reveals, a final tally', async ({ page }) => {
  await page.goto('/parents')
  for (let i = 0; i < 5; i++) {
    await expect(page.getByRole('heading', { name: 'Does this look like a scam?' })).toBeVisible({ timeout: 20_000 })
    if (i === 0 && SHOTS) await page.screenshot({ path: `${SHOTS}/14-parents.png` })
    await page.getByRole('button', { name: 'Looks like a scam' }).click()
    await expect(page.getByRole('heading', { name: /That one was (a scam|real)\./ })).toBeVisible()
    await page.getByRole('button', { name: i === 4 ? 'See how I did' : 'Next' }).click()
  }
  await expect(page.getByRole('heading', { name: /You spotted \d of 5\./ })).toBeVisible()
})

test('hard mode: input rules run server-side before any model call', async ({ page }) => {
  await page.goto('/hard')
  await expect(page.getByText(/Level 1 of 5/)).toBeVisible()
  await page.getByLabel('Your next move').fill('read this: https://example.com/trick')
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByText('No links or emails in here.')).toBeVisible({ timeout: 20_000 }) // cold start
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/15-hard.png` })
})

test('plus shows the price before any button; settings persist; data downloads; account deletes', async ({ page }) => {
  await page.goto('/you/plus')
  await expect(page.getByText(/\$\d+\.\d\d a month/)).toBeVisible()
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/16-plus.png` })

  await page.goto('/settings')
  const sound = page.getByRole('checkbox', { name: 'Sound' })
  await expect(sound).toBeEnabled() // enabled = loaded from the server
  await expect(sound).toBeChecked()
  const saved = page.waitForResponse((r) => r.url().includes('/rest/v1/players') && r.request().method() === 'PATCH')
  await sound.uncheck()
  expect((await saved).ok()).toBe(true)
  await page.reload()
  await expect(page.getByRole('checkbox', { name: 'Sound' })).toBeEnabled()
  await expect(page.getByRole('checkbox', { name: 'Sound' })).not.toBeChecked()
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/17-settings.png` })

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download my data' }).click()
  const file = await (await download).path()
  const data = JSON.parse(await (await import('node:fs/promises')).readFile(file, 'utf8'))
  expect(data.player.sound_on).toBe(false)
  const oldId = data.player.id

  await page.getByRole('button', { name: 'Delete my account' }).click()
  await page.getByRole('button', { name: 'Delete everything' }).click()
  await expect(page).not.toHaveURL(/\/settings$/)
  // A new anonymous player starts fresh; the old id is gone.
  const fresh = await page.evaluate(async () => {
    const raw = Object.entries(localStorage).find(([k]) => k.includes('auth-token'))?.[1]
    return raw ? JSON.parse(raw).user?.id : null
  })
  expect(fresh).not.toBe(oldId)
})
