// Browser-side media prep for the item editor.

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const VOICE_TYPES = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/wave']
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024
export const MAX_VOICE_SECONDS = 60

// Heavily blurred, 480px-wide derivative for share cards and teasers. Never the original.
export async function blurDerivative(file: File): Promise<Blob> {
  const img = await createImageBitmap(file)
  const w = 480
  const h = Math.round((img.height / img.width) * w)
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h })
  const ctx = canvas.getContext('2d')!
  ctx.filter = 'blur(18px)'
  // Draw oversized so the blur does not leave soft transparent edges.
  ctx.drawImage(img, -24, -24, w + 48, h + 48)
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('blur failed'))), 'image/webp', 0.7))
}

// 64 peak values (0..1) for the waveform, plus duration, via the Web Audio API.
export async function audioPeaks(file: File, n = 64): Promise<{ peaks: number[]; durationMs: number }> {
  const ctx = new AudioContext()
  try {
    const buf = await ctx.decodeAudioData(await file.arrayBuffer())
    const data = buf.getChannelData(0)
    const size = Math.floor(data.length / n)
    const peaks = Array.from({ length: n }, (_, i) => {
      let max = 0
      for (let j = i * size; j < (i + 1) * size; j++) max = Math.max(max, Math.abs(data[j]))
      return max
    })
    const top = Math.max(...peaks) || 1
    return { peaks: peaks.map((p) => Math.round((p / top) * 100) / 100), durationMs: Math.round(buf.duration * 1000) }
  } finally {
    ctx.close()
  }
}
