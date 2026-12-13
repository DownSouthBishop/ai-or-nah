// Sound, haptics and motion preferences (spec, Prompt 7).
// Sounds are synthesized with Web Audio: no files, volume 0.25, only after a user gesture,
// silent when the tab is hidden or the player turned sound off.
import { api, supabase } from './api'

type Prefs = { sound_on: boolean; haptics_on: boolean; reduce_motion: boolean }
let prefs: Prefs = { sound_on: true, haptics_on: true, reduce_motion: false }
let ctx: AudioContext | null = null

export function setPrefs(p: Partial<Prefs>) {
  prefs = { ...prefs, ...p }
  document.documentElement.dataset.reduceMotion = String(prefs.reduce_motion)
}

// Load the player's saved preferences once, only if they already have a session:
// a signed-out visitor (a friend's shared link) must stay signed out until they choose to play.
export function applyPrefs() {
  supabase.auth.getSession().then(({ data }) => {
    if (data.session) api.getSettings().then((s) => setPrefs(s)).catch(() => {})
  })
}

export const reduceMotion = () =>
  prefs.reduce_motion || matchMedia('(prefers-reduced-motion: reduce)').matches

function audio(): AudioContext | null {
  if (!prefs.sound_on || document.hidden) return null
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

function tone(c: AudioContext, type: OscillatorType, from: number, to: number, start: number, ms: number, filterHz?: number) {
  const osc = c.createOscillator()
  const gain = c.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(from, start)
  if (to !== from) osc.frequency.linearRampToValueAtTime(to, start + ms / 1000)
  gain.gain.setValueAtTime(0.25, start)
  gain.gain.exponentialRampToValueAtTime(0.001, start + ms / 1000)
  let out: AudioNode = osc
  osc.connect(gain)
  out = gain
  if (filterHz) {
    const f = c.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = filterHz
    gain.connect(f)
    out = f
  }
  out.connect(c.destination)
  osc.start(start)
  osc.stop(start + ms / 1000 + 0.02)
}

// right: two sine notes; wrong: a falling triangle; fooled: a sure-and-wrong sting.
export function playResult(result: 'right' | 'wrong' | 'fooled') {
  const c = audio()
  if (c) {
    const t = c.currentTime
    if (result === 'right') {
      tone(c, 'sine', 660, 660, t, 90)
      tone(c, 'sine', 880, 880, t + 0.09, 90)
    } else if (result === 'wrong') {
      tone(c, 'triangle', 220, 165, t, 180)
    } else {
      ;[392, 466, 554].forEach((hz, i) => tone(c, 'sawtooth', hz, hz, t + i * 0.04, 40, 1200))
    }
  }
  if (prefs.haptics_on && 'vibrate' in navigator) navigator.vibrate(result === 'right' ? 12 : [30, 40, 30])
}
