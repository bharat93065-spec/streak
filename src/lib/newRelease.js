const NEW_RELEASE_WINDOW_DAYS = 45
const NEW_RELEASE_FUTURE_GRACE_DAYS = 7

/**
 * Returns true when a TMDB YYYY-MM-DD release/air date is within the recent
 * release window (-7d grace for current-week drops up to 45d old).
 */
export function isNewRelease(releaseDate) {
  if (!releaseDate || typeof releaseDate !== 'string') return false
  const m = releaseDate.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return false
  const ts = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  if (!Number.isFinite(ts)) return false
  const now = new Date()
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  const ageDays = (todayUtc - ts) / 86400000
  return ageDays >= -NEW_RELEASE_FUTURE_GRACE_DAYS && ageDays <= NEW_RELEASE_WINDOW_DAYS
}
