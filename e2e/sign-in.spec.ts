import { createClient } from '@supabase/supabase-js'
import { expect, test } from '@playwright/test'
import { execSync } from 'node:child_process'

// Signing in on a new device with a saved email: the email step is intercepted (nothing is sent),
// the code comes from the admin API, and the real server checks it.
const REF = 'qqhbgjzntveookubeggz'
const keys = JSON.parse(execSync(`supabase projects api-keys --project-ref ${REF} -o json`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))
const svc = createClient(`https://${REF}.supabase.co`, keys.find((k: { name: string }) => k.name === 'service_role').api_key, { auth: { persistSession: false } })

test('a returning player signs in with an emailed code from the first screen, and can sign out', async ({ page }) => {
  test.setTimeout(90_000)
  const email = `e2e-signin-${Date.now()}@example.com`
  const { data: created, error } = await svc.auth.admin.createUser({ email, email_confirm: true })
  if (error) throw error
  try {
    await page.route('**/auth/v1/otp**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }))
    await page.goto('/play/first')
    await page.getByRole('button', { name: 'Have an account? Sign in' }).click()
    const sheet = page.getByRole('dialog', { name: 'Sign in' })
    await sheet.getByLabel('Email').fill(email)
    await sheet.getByRole('button', { name: 'Send code' }).click()
    await expect(sheet.getByText(`We sent a code to ${email}`)).toBeVisible()

    await sheet.getByLabel('Code').fill('00000000')
    await sheet.getByRole('button', { name: 'Sign in' }).click()
    await expect(sheet.getByRole('alert')).toHaveText(/wrong or expired/)

    const { data: link } = await svc.auth.admin.generateLink({ type: 'magiclink', email })
    await sheet.getByLabel('Code').fill(link.properties!.email_otp)
    await sheet.getByRole('button', { name: 'Sign in' }).click()
    await expect(page).toHaveURL(/\/home$/, { timeout: 15_000 })

    await page.goto('/settings')
    await expect(page.getByText(`Signed in as ${email}`)).toBeVisible({ timeout: 15_000 })
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page).toHaveURL(/\/home$/)
    await page.goto('/settings')
    await expect(page.getByText('Not signed in. Your progress is saved on this device only.')).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
  } finally {
    await svc.auth.admin.deleteUser(created.user.id)
  }
})

test('an email with no account gets a clear message, and no account is created', async ({ page }) => {
  const email = `e2e-nobody-${Date.now()}@example.com`
  await page.goto('/you')
  await page.getByRole('button', { name: 'Sign in' }).click()
  const sheet = page.getByRole('dialog', { name: 'Sign in' })
  await sheet.getByLabel('Email').fill(email)
  await sheet.getByRole('button', { name: 'Send code' }).click()
  await expect(sheet.getByRole('alert')).toHaveText(/No account uses that email/)
  const { data } = await svc.auth.admin.listUsers({ perPage: 1000 })
  expect(data.users.some((u) => u.email === email)).toBe(false)
})
