// "Add to home screen": captured at startup, offered once, after the first finished daily.
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

let deferred: InstallEvent | null = null
const KEY = 'aon_install_offered'

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault() // hold it until the moment we choose
  deferred = e as InstallEvent
})

export function canOfferInstall(): boolean {
  try { return !!deferred && localStorage.getItem(KEY) !== '1' } catch { return false }
}

export async function offerInstall(): Promise<boolean> {
  try { localStorage.setItem(KEY, '1') } catch { /* storage blocked */ }
  if (!deferred) return false
  await deferred.prompt()
  const { outcome } = await deferred.userChoice
  deferred = null
  return outcome === 'accepted'
}

export function dismissInstall() {
  try { localStorage.setItem(KEY, '1') } catch { /* storage blocked */ }
}
