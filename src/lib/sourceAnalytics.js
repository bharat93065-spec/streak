// Streaming Source Health & Mirror Analytics Telemetry Module
// Tracks requests, success rates, latency, and degradation states across direct servers and embed mirrors.

export const ANALYTICS_KEY = 'streak.source_analytics'

export const MONITORED_SOURCES = [
  { id: 'castle', name: 'EARTH', label: 'EARTH (Primary Direct)', type: 'direct', badge: 'Primary Direct', speed: 'Ultra Fast' },
  { id: 'hubcloud', name: 'MOON', label: 'MOON (Secondary Direct)', type: 'direct', badge: 'Secondary Direct', speed: 'Ultra Fast' },
  { id: 'mars', name: 'MARS', label: 'MARS (Tertiary Direct)', type: 'direct', badge: 'Tertiary Direct', speed: 'Ultra Fast' },
  { id: 'vidlink', name: 'VidLink', label: 'VidLink (Embed)', type: 'mirror', badge: 'Mirror', speed: 'Ultra Fast' },
  { id: 'smashy', name: 'Smashy', label: 'SmashyStream (Bollywood)', type: 'mirror', badge: 'Bollywood', speed: 'Ultra Fast' },
  { id: 'autoembed', name: 'AutoEmbed', label: 'AutoEmbed (Bollywood)', type: 'mirror', badge: 'Bollywood', speed: 'Fast' },
  { id: 'twoembed', name: '2Embed', label: '2Embed (Bollywood)', type: 'mirror', badge: 'Bollywood', speed: 'Fast' },
  { id: 'vidsrc', name: 'Olympius', label: 'Olympius (Embed)', type: 'mirror', badge: 'Mirror', speed: 'Fast' },
  { id: 'vidy', name: 'Excalibur', label: 'Excalibur (Embed)', type: 'mirror', badge: 'Mirror', speed: 'Fast' },
  { id: 'cinesrc', name: 'Apollo', label: 'Apollo (Embed)', type: 'mirror', badge: 'Mirror', speed: 'Ultra Fast' },
  { id: 'vidsrc_su', name: 'VidSrc SU', label: 'VidSrc SU (Mirror)', type: 'mirror', badge: 'Mirror', speed: 'Fast' },
  { id: 'vidsrc_rip', name: 'VidSrc RIP', label: 'VidSrc RIP (Mirror)', type: 'mirror', badge: 'Mirror', speed: 'Fast' },
]

/**
 * Safely retrieves raw source analytics from localStorage.
 */
export function getRawAnalytics() {
  if (typeof window === 'undefined') {
    return { updatedAt: Date.now(), sources: {} }
  }
  try {
    const raw = localStorage.getItem(ANALYTICS_KEY)
    if (!raw) return { updatedAt: Date.now(), sources: {} }
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object') {
      return {
        updatedAt: parsed.updatedAt || Date.now(),
        sources: parsed.sources || {},
      }
    }
  } catch {
    /* fallback to default */
  }
  return { updatedAt: Date.now(), sources: {} }
}

/**
 * Saves raw analytics and dispatches an update event for reactive UI listeners.
 */
function saveRawAnalytics(data) {
  if (typeof window === 'undefined') return
  try {
    data.updatedAt = Date.now()
    localStorage.setItem(ANALYTICS_KEY, JSON.stringify(data))
    window.dispatchEvent(new CustomEvent('streak:analytics-updated', { detail: data }))
  } catch {
    /* ignore storage quota or private browsing errors */
  }
}

/**
 * Helper to ensure a source entry exists in raw data.
 */
function ensureSourceEntry(sources, sourceId) {
  if (!sources[sourceId]) {
    sources[sourceId] = {
      attempts: 0,
      successes: 0,
      failures: 0,
      totalLatencyMs: 0,
      latencyCount: 0,
      lastAttempt: null,
      lastSuccess: null,
      lastFailure: null,
      lastError: null,
    }
  }
  return sources[sourceId]
}

/**
 * Record an attempt to probe, resolve, or play from a streaming source.
 */
export function recordSourceAttempt(sourceId) {
  if (!sourceId || sourceId === 'auto') return
  const data = getRawAnalytics()
  const entry = ensureSourceEntry(data.sources, sourceId)
  entry.attempts = (entry.attempts || 0) + 1
  entry.lastAttempt = Date.now()
  saveRawAnalytics(data)
}

/**
 * Record a successful stream resolution or playback.
 */
export function recordSourceSuccess(sourceId, latencyMs) {
  if (!sourceId || sourceId === 'auto') return
  const data = getRawAnalytics()
  const entry = ensureSourceEntry(data.sources, sourceId)
  entry.successes = (entry.successes || 0) + 1
  if (typeof latencyMs === 'number' && latencyMs > 0 && latencyMs < 60000) {
    entry.totalLatencyMs = (entry.totalLatencyMs || 0) + Math.round(latencyMs)
    entry.latencyCount = (entry.latencyCount || 0) + 1
  }
  entry.lastSuccess = Date.now()
  saveRawAnalytics(data)
}

/**
 * Record a stream failure, timeout, 404, or playback error.
 */
export function recordSourceFailure(sourceId, reason) {
  if (!sourceId || sourceId === 'auto') return
  const data = getRawAnalytics()
  const entry = ensureSourceEntry(data.sources, sourceId)
  entry.failures = (entry.failures || 0) + 1
  entry.lastFailure = Date.now()
  if (reason) {
    entry.lastError = String(reason).slice(0, 120)
  }
  saveRawAnalytics(data)
}

/**
 * Compute derived analytics and health status for each source.
 * Statuses:
 * - 'healthy'  : success rate >= 80%
 * - 'degraded' : success rate between 50% and 79%
 * - 'dying'    : success rate < 50% (mirror is failing/unstable)
 * - 'untested' : 0 attempts recorded
 */
export function getSourceAnalytics() {
  const raw = getRawAnalytics()
  const sourcesData = raw.sources || {}

  let totalAttempts = 0
  let totalSuccesses = 0
  let totalFailures = 0
  let healthyCount = 0
  let degradedCount = 0
  let dyingCount = 0
  let untestedCount = 0

  const items = MONITORED_SOURCES.map((def) => {
    const rawEntry = sourcesData[def.id] || {}
    const attempts = rawEntry.attempts || 0
    const successes = rawEntry.successes || 0
    const failures = rawEntry.failures || 0
    const latencyCount = rawEntry.latencyCount || 0
    const totalLatencyMs = rawEntry.totalLatencyMs || 0

    totalAttempts += attempts
    totalSuccesses += successes
    totalFailures += failures

    const successRate = attempts > 0 ? Math.round((successes / attempts) * 100) : null
    const avgLatencyMs = latencyCount > 0 ? Math.round(totalLatencyMs / latencyCount) : null

    let status = 'untested'
    if (attempts === 0) {
      status = 'untested'
      untestedCount++
    } else if (successRate >= 80) {
      status = 'healthy'
      healthyCount++
    } else if (successRate >= 50) {
      status = 'degraded'
      degradedCount++
    } else {
      status = 'dying'
      dyingCount++
    }

    return {
      ...def,
      attempts,
      successes,
      failures,
      successRate,
      avgLatencyMs,
      status,
      lastAttempt: rawEntry.lastAttempt || null,
      lastSuccess: rawEntry.lastSuccess || null,
      lastFailure: rawEntry.lastFailure || null,
      lastError: rawEntry.lastError || null,
    }
  })

  const overallRate = totalAttempts > 0 ? Math.round((totalSuccesses / totalAttempts) * 100) : null

  return {
    updatedAt: raw.updatedAt,
    totalAttempts,
    totalSuccesses,
    totalFailures,
    overallRate,
    healthyCount,
    degradedCount,
    dyingCount,
    untestedCount,
    sources: items,
  }
}

/**
 * Resets all stored telemetry data.
 */
export function resetSourceAnalytics() {
  if (typeof window === 'undefined') return
  try {
    localStorage.removeItem(ANALYTICS_KEY)
    window.dispatchEvent(new CustomEvent('streak:analytics-updated', { detail: { updatedAt: Date.now(), sources: {} } }))
  } catch {
    /* ignore */
  }
}

/**
 * Exports the analytics data as a formatted JSON string.
 */
export function exportSourceAnalyticsJSON() {
  const analytics = getSourceAnalytics()
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      summary: {
        totalAttempts: analytics.totalAttempts,
        totalSuccesses: analytics.totalSuccesses,
        totalFailures: analytics.totalFailures,
        overallRate: analytics.overallRate ? `${analytics.overallRate}%` : 'N/A',
        healthyServers: analytics.healthyCount,
        degradedServers: analytics.degradedCount,
        dyingServers: analytics.dyingCount,
      },
      sources: analytics.sources,
    },
    null,
    2
  )
}

/**
 * Returns the real-time health status ('healthy' | 'degraded' | 'dying' | 'untested') for a given source ID.
 */
export function getSourceHealth(sourceId) {
  if (!sourceId || sourceId === 'auto') return 'untested'
  const analytics = getSourceAnalytics()
  const found = (analytics.sources || []).find((s) => s.id === sourceId)
  return found?.status || 'untested'
}

/**
 * Sorts an array of server IDs or server definition objects by real-time health and latency:
 * Healthy (4) > Untested (3) > Degraded (2) > Dying (1).
 * Ties are broken by lowest average latency.
 */
export function sortServersByHealth(serversList) {
  if (!Array.isArray(serversList) || serversList.length <= 1) return serversList || []
  const analytics = getSourceAnalytics()
  const healthMap = new Map()
  for (const s of analytics.sources || []) {
    healthMap.set(s.id, s)
  }

  const statusWeight = {
    healthy: 4,
    untested: 3,
    degraded: 2,
    dying: 1,
  }

  return [...serversList].sort((a, b) => {
    const idA = typeof a === 'string' ? a : a.id
    const idB = typeof b === 'string' ? b : b.id

    const dataA = healthMap.get(idA)
    const dataB = healthMap.get(idB)

    const weightA = statusWeight[dataA?.status || 'untested'] || 3
    const weightB = statusWeight[dataB?.status || 'untested'] || 3

    if (weightA !== weightB) {
      return weightB - weightA // higher health weight first
    }

    const latA = typeof dataA?.avgLatencyMs === 'number' ? dataA.avgLatencyMs : 9999
    const latB = typeof dataB?.avgLatencyMs === 'number' ? dataB.avgLatencyMs : 9999
    return latA - latB
  })
}

