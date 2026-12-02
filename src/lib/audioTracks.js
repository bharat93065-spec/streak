/**
 * Deduplicates multi-mirror / multi-quality track arrays down to one entry per distinct audio language.
 * Keeps `currentTrack` as the representative entry for its language when present so selection state stays accurate.
 */
export function getDistinctAudioTracks(tracks = [], currentTrack = null) {
  if (!Array.isArray(tracks) || tracks.length === 0) return []
  const byLang = new Map()
  for (const t of tracks) {
    if (!t) continue
    const label = String(t.languageName || t.name || 'Original').trim()
    const key = label.toLowerCase()
    const isCurrent = Boolean(
      currentTrack &&
      ((currentTrack.id && t.id && currentTrack.id === t.id) ||
        (currentTrack.url && t.url && currentTrack.url === t.url))
    )
    if (!byLang.has(key) || isCurrent) {
      byLang.set(key, t)
    }
  }
  return Array.from(byLang.values())
}
