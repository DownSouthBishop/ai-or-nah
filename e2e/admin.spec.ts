import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { expect, test, type Browser } from '@playwright/test'
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { crc32 } from 'node:zlib'

// Two throwaway admins prove the two-person publish rule end to end. Removed afterwards.
const REF = 'qqhbgjzntveookubeggz'
const URL = `https://${REF}.supabase.co`
const keys = JSON.parse(execSync(`supabase projects api-keys --project-ref ${REF} -o json`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))
const ANON = keys.find((k: { name: string }) => k.name === 'anon').api_key
const SERVICE = keys.find((k: { name: string }) => k.name === 'service_role').api_key
const opts = { auth: { persistSession: false, autoRefreshToken: false } }

let svc: SupabaseClient
const admins: { id: string; email: string; password: string }[] = []

test.beforeAll(async () => {
  svc = createClient(URL, SERVICE, opts)
  for (const n of [1, 2]) {
    const email = `e2e-admin-${n}-${Date.now()}@example.com`
    const password = `pw-${crypto.randomUUID()}`
    const { data, error } = await svc.auth.admin.createUser({ email, password, email_confirm: true })
    if (error) throw error
    await svc.from('user_roles').insert({ user_id: data.user.id, role: 'admin' })
    admins.push({ id: data.user.id, email, password })
  }
})

// Items reference their creator/reviewer, so they go first; a failed cleanup fails the run
// instead of silently leaving admin accounts behind.
test.afterAll(async () => {
  const ids = admins.map((a) => a.id)
  const items = await svc.from('items').delete().or(`created_by.in.(${ids}),reviewed_by.in.(${ids})`)
  if (items.error) throw items.error
  for (const a of admins) {
    const { error } = await svc.auth.admin.deleteUser(a.id)
    if (error) throw error
  }
})

// Signs the browser in as an admin by placing a real session where supabase-js keeps it.
async function adminPage(browser: Browser, i: number) {
  const c = createClient(URL, ANON, opts)
  const { data, error } = await c.auth.signInWithPassword({ email: admins[i].email, password: admins[i].password })
  if (error) throw error
  const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:5173', viewport: { width: 1280, height: 900 } })
  await ctx.addInitScript(([k, v]) => localStorage.setItem(k, v), [`sb-${REF}-auth-token`, JSON.stringify(data.session)])
  return ctx.newPage()
}

test('players are kept out of the admin console', async ({ page }) => {
  await page.goto('/home') // become an anonymous player first
  await expect(page.getByText(/Daily|No daily yet/).first()).toBeVisible({ timeout: 15_000 })
  await page.goto('/admin/items')
  await expect(page.getByLabel('Admin email')).toBeVisible()
})

test('an item needs a second admin to publish', async ({ browser }) => {
  test.setTimeout(120_000)
  const caption = `E2E text ${Date.now()}`
  const a = await adminPage(browser, 0)
  await a.goto('/admin/items')
  await a.getByRole('button', { name: 'New item' }).click()
  await a.getByLabel('Type').selectOption('text')
  await a.getByLabel('Question').selectOption('scam_or_legit')
  await a.getByLabel(/Correct answer/).selectOption('scam')
  await a.getByLabel('Caption').fill(caption)
  await a.getByRole('combobox', { name: /^Tell/ }).selectOption({ index: 1 })
  await a.getByLabel('Message').fill('Your parcel is held. Pay the 1.99 fee at the link today.')
  for (const k of ['source', 'verified_by', 'license', 'consent', 'created_on']) await a.getByLabel(k, { exact: true }).fill('e2e')
  await a.getByLabel(/^generator/).fill('authentic capture')
  for (const box of await a.getByRole('checkbox').all()) if (!(await box.isChecked()) && (await box.locator('xpath=..').textContent())?.trim().startsWith('No ')) await box.check()

  // The creator cannot publish their own item, and the page says why.
  await expect(a.getByText(/a second admin \(you created this item\)/)).toBeHidden() // new items have no creator yet
  await a.getByRole('button', { name: 'Send to review' }).click()
  await expect(a.getByRole('cell', { name: caption })).toBeVisible()
  await a.getByRole('cell', { name: caption }).click()
  await expect(a.getByText(/a second admin \(you created this item\)/)).toBeVisible()
  await expect(a.getByRole('button', { name: 'Publish' })).toBeDisabled()

  // A second admin can.
  const b = await adminPage(browser, 1)
  await b.goto('/admin/items')
  await b.getByRole('cell', { name: caption }).click()
  await expect(b.getByRole('button', { name: 'Publish' })).toBeEnabled()
  await b.getByRole('button', { name: 'Publish' }).click()
  await expect(b.getByRole('row', { name: new RegExp(caption) })).toContainText('live')

  // Clean up: retire the test item so it never reaches players' dailies.
  const { data } = await svc.from('items').select('id').eq('caption', caption).single()
  await svc.from('items').update({ status: 'retired' }).eq('id', data!.id)
})

// A PNG carrying an AI-tool tag in a tEXt chunk, the kind of metadata real generators write.
function pngWithSoftwareTag(tag: string): Buffer {
  const png = readFileSync('public/icons/icon-any-192.png')
  const data = Buffer.from(`Software\0${tag}`, 'latin1')
  const chunk = Buffer.alloc(12 + data.length)
  chunk.writeUInt32BE(data.length, 0)
  chunk.write('tEXt', 4, 'latin1')
  data.copy(chunk, 8)
  chunk.writeUInt32BE(crc32(Buffer.concat([Buffer.from('tEXt', 'latin1'), data])), 8 + data.length)
  return Buffer.concat([png.subarray(0, 33), chunk, png.subarray(33)]) // right after IHDR
}

test('uploaded media reaches players with no metadata (no answer leak)', async ({ browser }) => {
  test.setTimeout(90_000)
  const tagged = pngWithSoftwareTag('Midjourney v7 (AI generated)')
  expect(tagged.includes('Midjourney')).toBe(true)

  const a = await adminPage(browser, 0)
  await a.goto('/admin/items')
  await a.getByRole('button', { name: 'New item' }).click()
  await a.getByLabel('Caption').fill(`E2E photo ${Date.now()}`)
  await a.locator('input[type=file]').setInputFiles({ name: 'midjourney-render.png', mimeType: 'image/png', buffer: tagged })
  await expect(a.getByAltText('Item preview')).toBeVisible({ timeout: 20_000 })
  await a.getByRole('button', { name: 'Save draft' }).click()
  await expect(a.getByRole('button', { name: 'New item' })).toBeVisible()

  const { data: item } = await svc.from('items').select('id, media_path, media_blur_path').like('caption', 'E2E photo %').order('created_at', { ascending: false }).limit(1).single()
  expect(item!.media_path).toMatch(/\/media\.webp$/) // normalized name and type: the filename tells nothing
  for (const path of [item!.media_path, item!.media_blur_path]) {
    const { data: blob } = await svc.storage.from('media').download(path!)
    const bytes = Buffer.from(await blob!.arrayBuffer())
    expect(bytes.subarray(0, 4).toString('latin1')).toBe('RIFF') // WebP
    expect(bytes.includes('Midjourney'), path!).toBe(false)
    expect(bytes.includes('tEXt'), path!).toBe(false)
  }
  await svc.storage.from('media').remove([item!.media_path!, item!.media_blur_path!])
})

test('stats, moderation and daily pages load for an admin', async ({ browser }) => {
  const a = await adminPage(browser, 0)
  await a.goto('/admin/stats')
  await expect(a.getByText('First session completion')).toBeVisible()
  await expect(a.getByText('Crowd versus detector')).toBeVisible()
  await a.getByRole('link', { name: 'Moderation' }).click()
  await expect(a.getByRole('heading', { name: 'Reports' })).toBeVisible()
  await a.getByRole('link', { name: 'Daily' }).click()
  await expect(a.getByRole('heading', { name: /Daily sets/ })).toBeVisible()
  await a.getByRole('link', { name: 'Tells' }).click()
  await expect(a.getByRole('cell', { name: 'Urgency' })).toBeVisible()
})

test('preview as player shows the real card and reveal from unsaved values, writing nothing', async ({ browser }) => {
  const a = await adminPage(browser, 0)
  await a.goto('/admin/items')
  await a.getByRole('button', { name: 'New item' }).click()
  await a.getByLabel('Type').selectOption('text')
  await a.getByLabel('Question').selectOption('scam_or_legit')
  await a.getByLabel(/^Correct answer/).selectOption('scam')
  await a.getByLabel(/^Tell(?! phrases)/).selectOption({ index: 1 })
  await a.getByLabel('Message').fill('Your parcel is held. Pay $1.99 within 1 hour: bit.ly/x')
  await a.getByLabel(/^Tell phrases/).fill('within 1 hour')
  await a.getByRole('button', { name: 'Preview as player' }).click()

  const phone = a.getByRole('region', { name: 'Player preview' })
  await expect(phone.getByText('Scam, or legit?')).toBeVisible()
  await expect(phone.getByText(/Your parcel is held/)).toBeVisible()
  await phone.getByRole('button', { name: /^Scam/ }).first().click() // answering works like a round
  await expect(phone.getByRole('heading', { level: 1 })).toHaveText(/It was/)
  await expect(phone.getByText(/^The tell ·/)).toBeVisible()
  await expect(phone.locator('mark, .anim-highlight').filter({ hasText: 'within 1 hour' })).toBeVisible() // tell marker
  await expect(phone.getByRole('button', { name: /Report/ })).toHaveCount(0)
  await a.getByRole('button', { name: 'Answer', exact: true }).click()
  await expect(phone.getByText('Scam, or legit?')).toBeVisible()

  const { count } = await svc.from('items').select('id', { count: 'exact', head: true }).eq('created_by', admins[0].id).eq('text_body', 'Your parcel is held. Pay $1.99 within 1 hour: bit.ly/x')
  expect(count).toBe(0)
})
