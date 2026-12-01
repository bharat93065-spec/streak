async function triggerAutopost(env, mode, count) {
  const baseUrl = (env.SITE_URL || 'https://4movie.in').replace(/\/+$/, '')
  const secret = env.AUTOPOST_SECRET
  if (!secret) {
    throw new Error('AUTOPOST_SECRET is not configured')
  }

  const endpoint = `${baseUrl}/api/telegram/autopost?mode=${encodeURIComponent(mode)}&count=${encodeURIComponent(count)}`
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${secret}`,
      'User-Agent': '4movie-telegram-cron/1.0',
    },
    signal: AbortSignal.timeout(15000),
  })

  const text = await res.text()
  if (!res.ok) {
    throw new Error(`Autopost failed (${res.status}): ${text}`)
  }
  return text
}

export default {
  async fetch(_request, _env) {
    return Response.json({
      ok: true,
      service: 'fourmovie-telegram-cron',
      schedules: [
        { cron: '30 4 * * *', ist: '10:00 AM IST', mode: 'trending', count: 2 },
        { cron: '30 13 * * *', ist: '07:00 PM IST', mode: 'hindi', count: 1 },
      ],
    })
  },

  async scheduled(event, env, ctx) {
    const isEveningHindi = event.cron === '30 13 * * *'
    const mode = isEveningHindi ? 'hindi' : 'trending'
    const count = isEveningHindi ? 1 : 2

    ctx.waitUntil(
      triggerAutopost(env, mode, count)
        .then((result) => console.log(`[cron:${event.cron}]`, result))
        .catch((err) => console.error(`[cron:${event.cron}] error:`, err?.message || err))
    )
  },
}
