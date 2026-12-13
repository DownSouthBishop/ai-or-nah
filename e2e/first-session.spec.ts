import { expect, test } from '@playwright/test'

const SHOTS = process.env.SHOTS_DIR

// Spec launch check: "a first-time visitor can finish three items with no sign-up",
// and no answer reaches the browser before a swipe.
test('first visit: three items, reveals, no answers before swiping', async ({ page }) => {
  const roundBodies: string[] = []
  page.on('response', async (res) => {
    if (res.url().includes('/functions/v1/get_round')) roundBodies.push(await res.text())
  })

  await page.goto('/')
  await expect(page).toHaveURL(/\/play\/first$/)
  await expect(page.getByRole('heading', { name: /Real photo, or AI\?/ })).toBeVisible()
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/1-photo.png` })

  for (let i = 0; i < 3; i++) {
    // Alternate input methods: button tap, keyboard, button tap.
    if (i === 1) await page.keyboard.press('ArrowRight')
    else await page.getByRole('button', { name: /^(AI|Scam)$/ }).first().click()

    const headline = page.getByRole('heading', { level: 1 })
    await expect(headline).toHaveText(/It was (AI|real|a scam|legit)\./)
    await expect(headline).toBeFocused()
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${i + 2}-reveal.png`, fullPage: true })

    await page.getByRole('button', { name: i === 2 ? /See my score/ : /^Next/ }).click()
  }

  await expect(page).toHaveURL(/\/first-done$/)

  expect(roundBodies.length).toBeGreaterThan(0)
  for (const body of roundBodies) {
    for (const secret of ['correct_answer', '"tell', 'transcript', 'annotation']) expect(body).not.toContain(secret)
  }
})

test('a refresh mid-round resumes the same session', async ({ page }) => {
  await page.goto('/play/first')
  await page.getByRole('button', { name: /^(AI|Scam)$/ }).first().click()
  await page.getByRole('button', { name: /^Next/ }).click()
  await expect(page.getByText('2 of 3')).toBeVisible()
  await page.reload()
  await expect(page.getByText('2 of 3')).toBeVisible()
})

test('dragging far commits with high confidence', async ({ page }) => {
  await page.goto('/play/first')
  const card = page.locator('[draggable="false"], .cursor-grab').first()
  const box = (await card.boundingBox())!
  const y = box.y + box.height / 2
  await page.mouse.move(box.x + box.width / 2, y)
  await page.mouse.down()
  for (let dx = 0; dx <= 220; dx += 20) await page.mouse.move(box.x + box.width / 2 + dx, y)
  await page.mouse.up()
  await expect(page.getByText(/You said AI, certain/i)).toBeVisible()
})
