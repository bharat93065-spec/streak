async function callProtectedEndpoint(env, pathAndQuery) {
  const baseUrl = (env.SITE_URL || 'https://4movie.in').replace(/\/+$/, '')
  const secret = env.AUTOPOST_SECRET
  if (!secret) {
    throw new Error('AUTOPOST_SECRET is not configured')
  }

  const endpoint = `${baseUrl}${pathAndQuery}`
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
    throw new Error(`Request failed (${res.status}): ${text}`)
  }
  return text
}

export default {
  async fetch(_request, _env) {
    return Response.json({
      ok: true,
      service: 'fourmovie-telegram-cron',
      schedules: [
        { cron: '30 4 * * *', ist: '10:00 AM IST', mode: 'trending', count: 2, indexNow: true },
        { cron: '30 13 * * *', ist: '07:00 PM IST', mode: 'hindi', count: 1, indexNow: false },
      ],
    })
  },

  async scheduled(event, env, ctx) {
    const isEveningHindi = event.cron === '30 13 * * *'
    const mode = isEveningHindi ? 'hindi' : 'trending'
    const count = isEveningHindi ? 1 : 2

    const tasks = [
      callProtectedEndpoint(env, `/api/telegram/autopost?mode=${encodeURIComponent(mode)}&count=${encodeURIComponent(count)}`)
        .then((result) => console.log(`[cron:${event.cron}:tg]`, result))
        .catch((err) => console.error(`[cron:${event.cron}:tg] error:`, err?.message || err)),
    ]

    if (!isEveningHindi) {
      tasks.push(
        callProtectedEndpoint(env, '/api/seo/indexnow?action=submit')
          .then((result) => console.log(`[cron:${event.cron}:indexnow]`, result))
          .catch((err) => console.error(`[cron:${event.cron}:indexnow] error:`, err?.message || err))
      )
    }

    ctx.waitUntil(Promise.all(tasks))
  },
}
