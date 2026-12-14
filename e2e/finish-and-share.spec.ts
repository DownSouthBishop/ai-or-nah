import { expect, test, type Page } from '@playwright/test'

const SHOTS = process.env.SHOTS_DIR

async function answerAll(page: Page, n: number) {
  for (let i = 0; i < n; i++) {
    await page.getByRole('button', { name: /^(AI|Scam)$/ }).first().click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/It was/)
    await page.getByRole('button', { name: i === n - 1 ? /See my score/ : /^Next/ }).click()
  }
}

test('first-done shows the score, typed tiles and the email ask; Not now goes home', async ({ page }) => {
  await page.goto('/play/first')
  await answerAll(page, 3)
  await expect(page).toHaveURL(/\/first-done$/)
  await expect(page.getByText('Your first three')).toBeVisible()
  await expect(page.getByRole('img', { name: /Photo (right|wrong), Voice (right|wrong), Text (right|wrong)/ })).toBeVisible()
  await expect(page.getByLabel('Email')).toBeVisible()
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/5-first-done.png` })

  // A refresh keeps the result (finish_session is idempotent).
  await page.reload()
  await expect(page.getByText('Your first three')).toBeVisible()

  await page.getByRole('link', { name: 'Not now, take me to today' }).click()
  await expect(page).toHaveURL(/\/home$/)
  await expect(page.getByText(/Daily \d+/)).toBeVisible()
  await expect(page.getByRole('img', { name: /today is/ })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
  // Parents and hard mode are open before any daily is played.
  await expect(page.getByRole('link', { name: /Protect your parents/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Hard mode/ })).toBeVisible()
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/6-home.png`, fullPage: true })
  await page.getByRole('link', { name: /Hard mode/ }).click()
  await expect(page.getByRole('heading', { name: 'Crack the vault bot.' })).toBeVisible()
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/6b-hard.png` })
  await page.getByRole('link', { name: 'Back' }).click()
  await expect(page).toHaveURL(/\/home$/)
})

test('daily: play ten, see result with rank, open the share card, copy link', async ({ page }) => {
  test.setTimeout(180_000) // ten live round trips to the hosted backend
  await page.goto('/home')
  await page.locator('a[href="/play/daily"]').click() // the daily card, not the Play tab
  await expect(page).toHaveURL(/\/play\/daily$/)
  await expect(page.getByText(/Question 1 of 10/)).toBeVisible()
  // Back goes home mid-round; the daily card then resumes the same round.
  await page.getByRole('link', { name: 'Back to home' }).click()
  await expect(page).toHaveURL(/\/home$/)
  await page.locator('a[href="/play/daily"]').click()
  await expect(page.getByText(/Question 1 of 10/)).toBeVisible()
  await answerAll(page, 10)

  await expect(page).toHaveURL(/\/result\//)
  await expect(page.getByText(/Daily \d+ complete/)).toBeVisible()
  await expect(page.getByText('Easy Mark')).toBeVisible() // under 20 counted answers
  await expect(page.getByRole('img', { name: /\d+ right, \d+ wrong/ })).toBeVisible()
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/7-result.png` })

  // Home now offers the result instead of Play.
  await page.goto('/home')
  await expect(page.getByRole('link', { name: /See today's result/ })).toBeVisible()
  await page.goBack()

  await page.getByRole('link', { name: 'Share my score' }).click()
  await expect(page).toHaveURL(/\/share\//)
  await expect(page.getByText(/[■□]{10}/)).toBeVisible()
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/8-share.png` })

  await page.getByRole('button', { name: 'Copy link' }).click()
  await expect(page.getByRole('status')).toHaveText('Link copied.')
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(copied).toMatch(/\/s\/[A-Za-z0-9_-]{8,}$/)
})
