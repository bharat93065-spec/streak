const SUBTITLE_AD_RE =
  /(?:opensubtitles\.(?:org|com)|ai\.opensubtitles|api\.opensubtitles|subscene\.com|yifysubtitles\.|yts\.(?:mx|lt|ag|am)|addic7ed\.com|podnapisi\.net|do\s+you\s+want\s+subtitles\s+for\s+any\s+video|support\s+us\s+and\s+become\s+vip|advertise\s+your\s+product\s+or\s+brand\s+here|best\s+subtitles?\s+at|subtitles?\s+downloaded\s+from|synced\s+(?:&|and)\s+corrected\s+by|subtitles?\s+by\s+@|watch\s+free\s+movies\s+online|download\s+free\s+subtitles)/i

export function stripSubtitleAds(vtt) {
  const raw = String(vtt || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim()
  if (!raw) return ''
  const hasHeader = raw.startsWith('WEBVTT')
  const blocks = raw.split(/\n{2,}/)
  const kept = []
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i].trim()
    if (!block) continue
    if (i === 0 && block.startsWith('WEBVTT')) {
      kept.push(block)
      continue
    }
    const lines = block.split('\n')
    const arrowIdx = lines.findIndex((l) => l.includes('-->'))
    if (arrowIdx === -1) {
      // Non-cue metadata (e.g. NOTE / STYLE)
      kept.push(block)
      continue
    }
    const cueText = lines.slice(arrowIdx + 1).join(' ').replace(/<[^>]+>/g, '').trim()
    if (!cueText || SUBTITLE_AD_RE.test(cueText)) {
      continue
    }
    kept.push(block)
  }
  const out = kept.join('\n\n')
  return hasHeader ? `${out}\n` : `WEBVTT\n\n${out}\n`
}
