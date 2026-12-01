import { generateShortsPack } from '@/lib/shortsGenerator'
import { isAdminAuthorized } from '@/lib/telegramBot'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export async function GET(request) {
  if (!isAdminAuthorized(request)) {
    return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  }

  const url = new URL(request.url)
  const mode = url.searchParams.get('mode') || 'trending'
  const count = Number(url.searchParams.get('count') || 3)
  const tmdbId = url.searchParams.get('tmdbId') || null
  const kind = url.searchParams.get('kind') || 'movie'

  const packs = await generateShortsPack({ mode, tmdbId, kind, count })
  return Response.json(
    {
      ok: packs.length > 0,
      mode,
      count: packs.length,
      packs,
    },
    {
      headers: { 'Cache-Control': 'no-store' },
    }
  )
}
