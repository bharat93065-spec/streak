export const runtime = 'edge'
export const dynamic = 'force-dynamic'

import { MONITORED_SOURCES } from '@/lib/sourceAnalytics'

// In-memory telemetry cache for the edge instance
const edgeTelemetry = new Map()

export async function GET() {
  const sources = MONITORED_SOURCES.map((s) => {
    const data = edgeTelemetry.get(s.id) || { attempts: 0, successes: 0, failures: 0, totalMs: 0 }
    const successRate = data.attempts > 0 ? Math.round((data.successes / data.attempts) * 100) : null
    const avgLatencyMs = data.successes > 0 ? Math.round(data.totalMs / data.successes) : null
    return {
      ...s,
      attempts: data.attempts,
      successes: data.successes,
      failures: data.failures,
      successRate,
      avgLatencyMs,
      status: data.attempts === 0 ? 'untested' : successRate >= 80 ? 'healthy' : successRate >= 50 ? 'degraded' : 'dying',
    }
  })

  return Response.json(
    {
      ok: true,
      timestamp: Date.now(),
      sources,
    },
    {
      headers: {
        'Cache-Control': 'no-store, max-age=0',
        'Access-Control-Allow-Origin': '*',
      },
    }
  )
}

export async function POST(request) {
  try {
    const body = await request.json()
    const { sourceId, success, latencyMs, reason } = body || {}

    if (!sourceId || typeof success !== 'boolean') {
      return Response.json({ ok: false, error: 'Invalid payload: sourceId and success (boolean) required' }, { status: 400 })
    }

    const current = edgeTelemetry.get(sourceId) || { attempts: 0, successes: 0, failures: 0, totalMs: 0, lastError: null }
    current.attempts += 1
    if (success) {
      current.successes += 1
      if (typeof latencyMs === 'number' && latencyMs > 0) {
        current.totalMs += Math.round(latencyMs)
      }
    } else {
      current.failures += 1
      if (reason) current.lastError = String(reason).slice(0, 100)
    }
    edgeTelemetry.set(sourceId, current)

    return Response.json({ ok: true, recorded: { sourceId, success } })
  } catch (err) {
    return Response.json({ ok: false, error: 'Failed to process telemetry payload' }, { status: 500 })
  }
}
