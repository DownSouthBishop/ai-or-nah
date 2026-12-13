export type ShareOutcome = 'shared' | 'copied' | 'cancelled'

// Web Share with an image where supported, then link-only share, then copy to clipboard.
export async function shareOut({ text, url, node }: { text: string; url: string; node?: HTMLElement | null }): Promise<ShareOutcome> {
  try {
    if (node && navigator.canShare) {
      // The export frame is 4:5; pixelRatio scales it to a 1080x1350 PNG. Loaded only when sharing an image.
      const { toBlob } = await import('html-to-image')
      const blob = await toBlob(node, { pixelRatio: 1080 / node.offsetWidth, cacheBust: true })
      const file = blob && new File([blob], 'ai-or-nah.png', { type: 'image/png' })
      if (file && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], text, url })
        return 'shared'
      }
    }
    if (navigator.share) {
      await navigator.share({ text, url })
      return 'shared'
    }
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled'
  }
  await navigator.clipboard.writeText(`${text} ${url}`)
  return 'copied'
}
