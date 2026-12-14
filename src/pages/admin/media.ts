// Browser-side media prep for the item editor.
//
// SECURITY: players get the media file before they answer, so it must carry no clue to the answer.
// Originals are never uploaded. Photos are redrawn through a canvas and audio is decoded and
// re-encoded, which drops all metadata (camera EXIF, XMP "Made with ..." tags, C2PA manifests,
// PNG text chunks, ID3/encoder tags) and normalizes the file type so .png vs .jpg tells nothing.

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const VOICE_TYPES = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/wave']
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024
export const MAX_VOICE_SECONDS = 60
const MAX_PHOTO_EDGE = 1600 // px; plenty for a phone card, and resizing also normalizes dimensions

function canvasBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('encode failed'))), type, quality))
}

// The photo players see: pixels only, re-encoded as WebP.
export async function cleanPhoto(file: File): Promise<Blob> {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' }) // bake in rotation, then drop EXIF
  const scale = Math.min(1, MAX_PHOTO_EDGE / Math.max(img.width, img.height))
  const canvas = Object.assign(document.createElement('canvas'), {
    width: Math.round(img.width * scale),
    height: Math.round(img.height * scale),
  })
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvasBlob(canvas, 'image/webp', 0.9)
}

// Heavily blurred, 480px-wide derivative for share cards and teasers. Never the original.
export async function blurDerivative(file: File): Promise<Blob> {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const w = 480
  const h = Math.round((img.height / img.width) * w)
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h })
  const ctx = canvas.getContext('2d')!
  ctx.filter = 'blur(18px)'
  // Draw oversized so the blur does not leave soft transparent edges.
  ctx.drawImage(img, -24, -24, w + 48, h + 48)
  return canvasBlob(canvas, 'image/webp', 0.7)
}

// 16-bit mono PCM WAV: a container with no metadata fields at all.
function encodeWav(samples: Float32Array, rate: number): Blob {
  const buf = new ArrayBuffer(44 + samples.length * 2)
  const v = new DataView(buf)
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  str(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVE')
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true)
  str(36, 'data'); v.setUint32(40, samples.length * 2, true)
  samples.forEach((s, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 0x7fff, true))
  return new Blob([buf], { type: 'audio/wav' })
}

// The clip players hear: decoded, downmixed to mono, re-encoded. Plus 64 peaks for the waveform.
export async function cleanAudio(file: File, n = 64): Promise<{ blob: Blob; peaks: number[]; durationMs: number }> {
  const ctx = new AudioContext()
  try {
    const buf = await ctx.decodeAudioData(await file.arrayBuffer())
    const mono = new Float32Array(buf.length)
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const ch = buf.getChannelData(c)
      for (let i = 0; i < buf.length; i++) mono[i] += ch[i] / buf.numberOfChannels
    }
    const size = Math.floor(mono.length / n)
    const raw = Array.from({ length: n }, (_, i) => {
      let max = 0
      for (let j = i * size; j < (i + 1) * size; j++) max = Math.max(max, Math.abs(mono[j]))
      return max
    })
    const top = Math.max(...raw) || 1
    return {
      blob: encodeWav(mono, buf.sampleRate),
      peaks: raw.map((p) => Math.round((p / top) * 100) / 100),
      durationMs: Math.round(buf.duration * 1000),
    }
  } finally {
    ctx.close()
  }
}
