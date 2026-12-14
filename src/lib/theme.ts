// Appearance: dark (the brand default), light, or follow the system. Saved per device.
// index.html applies the same choice before first paint, so there is no flash of the wrong mode.
export type Appearance = 'dark' | 'light' | 'system'
const KEY = 'aon_appearance'
const system = matchMedia('(prefers-color-scheme: light)')

export function getAppearance(): Appearance {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'system' ? v : 'dark'
  } catch {
    return 'dark'
  }
}

function apply(a: Appearance) {
  const mode = a === 'system' ? (system.matches ? 'light' : 'dark') : a
  document.documentElement.dataset.mode = mode
  // Browser chrome (status bar, address bar) follows the page.
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', mode === 'light' ? '#F6F5F1' : '#0F0F13')
  document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', mode)
}

export function setAppearance(a: Appearance) {
  try { localStorage.setItem(KEY, a) } catch { /* storage blocked: applies for this visit only */ }
  apply(a)
}

// Keep "system" in step when the phone switches between light and dark.
system.addEventListener('change', () => { if (getAppearance() === 'system') apply('system') })
apply(getAppearance())
