import { INDEXNOW_KEY_LOCATION, submitIndexNow } from '@/lib/indexNow'
import { isAdminAuthorized } from '@/lib/telegramBot'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export async function GET(request) {
  if (!isAdminAuthorized(request)) {
    return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  }

  const url = new URL(request.url)
  if (url.searchParams.get('action') === 'submit') {
    const rawUrls = url.searchParams.get('urls')
    const explicitUrls = rawUrls ? rawUrls.split(',').map((s) => s.trim()).filter(Boolean) : []
    const result = await submitIndexNow(explicitUrls)
    return Response.json(result, { status: result.ok ? 200 : 502 })
  }

  return Response.json({
    ok: true,
    service: '4movie-indexnow',
    keyLocation: INDEXNOW_KEY_LOCATION,
    submitEndpoint: 'https://4movie.sbs/api/seo/indexnow?action=submit&secret=...',
  })
}

export async function POST(request) {
  if (!isAdminAuthorized(request)) {
    return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  }

  let explicitUrls = []
  try {
    const body = await request.json()
    if (Array.isArray(body?.urls)) explicitUrls = body.urls
  } catch {}

  const url = new URL(request.url)
  const rawUrls = url.searchParams.get('urls')
  if (!explicitUrls.length && rawUrls) {
    explicitUrls = rawUrls.split(',').map((s) => s.trim()).filter(Boolean)
  }

  const result = await submitIndexNow(explicitUrls)
  return Response.json(result, { status: result.ok ? 200 : 502 })
}
