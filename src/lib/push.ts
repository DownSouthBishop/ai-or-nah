// Daily reminder via web push: asked once, after the first finished daily, or from Settings.
// On iPhone this works only once the app is added to the home screen (iOS 16.4+).
import { supabase } from './api'

const VAPID_PUBLIC_KEY = 'BLHvTOtFB0Z3FzsAeoeQ664ZVvNdvl35bvbUvCJ8OugVmsEvEdV6Nk776OtkvXP5XKPxB0Biafm-yoV10A7CU9o' // public by design; the private half is a Supabase secret
const KEY = 'aon_push_asked'

export function canAskPush(): boolean {
  try {
    return 'PushManager' in window && 'serviceWorker' in navigator && Notification.permission === 'default' && localStorage.getItem(KEY) !== '1'
  } catch {
    return false
  }
}

export function dismissPush() {
  try { localStorage.setItem(KEY, '1') } catch { /* storage blocked */ }
}

// Must run from a tap: browsers only show the permission prompt for a user gesture.
export async function enablePush(): Promise<boolean> {
  dismissPush()
  if (!('PushManager' in window) || (await Notification.requestPermission()) !== 'granted') return false
  const reg = await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: VAPID_PUBLIC_KEY })
  const { endpoint, keys } = sub.toJSON()
  const { error } = await supabase.rpc('save_push', { p_endpoint: endpoint, p_p256dh: keys?.p256dh, p_auth: keys?.auth })
  if (error) throw error
  return true
}
