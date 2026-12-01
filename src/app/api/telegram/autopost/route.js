import { isAdminAuthorized, postChannelDrop, postChannelWelcomeAndPin, tgCall } from '@/lib/telegramBot'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

async function handleAutopost(request) {
  if (!isAdminAuthorized(request)) {
    return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  }

  const token = process.env.TELEGRAM_BOT_TOKEN
  const url = new URL(request.url)
  const channelId = url.searchParams.get('channel') || process.env.TELEGRAM_CHANNEL_ID

  if (!token) {
    return Response.json({ ok: false, error: 'TELEGRAM_BOT_TOKEN not configured' }, { status: 503 })
  }
  if (!channelId) {
    return Response.json(
      { ok: false, error: 'TELEGRAM_CHANNEL_ID not configured (or pass ?channel=@channelname)' },
      { status: 400 }
    )
  }

  const action = url.searchParams.get('action') || 'drop'
  const mode = url.searchParams.get('mode') || 'trending'
  const count = url.searchParams.get('count') || '2'
  const tmdbId = url.searchParams.get('tmdbId') || null
  const kind = url.searchParams.get('kind') || 'movie'

  let botUsername = process.env.TELEGRAM_BOT_USERNAME || ''
  if (!botUsername) {
    const me = await tgCall(token, 'getMe').catch(() => null)
    botUsername = me?.result?.username || ''
  }

  if (action === 'pin_welcome') {
    const welcomeRes = await postChannelWelcomeAndPin({ token, channelId, botUsername })
    return Response.json(welcomeRes, { status: welcomeRes.ok ? 200 : 502 })
  }

  const result = await postChannelDrop({
    token,
    channelId,
    mode,
    count,
    tmdbId,
    kind,
    botUsername,
  })

  return Response.json(result, { status: result.ok ? 200 : 502 })
}

export async function GET(request) {
  return handleAutopost(request)
}

export async function POST(request) {
  return handleAutopost(request)
}
