import { getWebhookSecret, processTelegramUpdate } from '@/lib/telegramBot'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export async function GET() {
  return Response.json({
    ok: true,
    configured: Boolean(process.env.TELEGRAM_BOT_TOKEN),
    service: '4movie-telegram-webhook',
  })
}

export async function POST(request) {
  const token = process.env.TELEGRAM_BOT_TOKEN
  if (!token) {
    return Response.json({ ok: false, error: 'TELEGRAM_BOT_TOKEN not configured' }, { status: 503 })
  }

  const expectedSecret = getWebhookSecret()
  if (expectedSecret) {
    const incomingSecret = request.headers.get('x-telegram-bot-api-secret-token') || ''
    if (incomingSecret !== expectedSecret) {
      return Response.json({ ok: false, error: 'Unauthorized webhook token' }, { status: 401 })
    }
  }

  try {
    const update = await request.json()
    await processTelegramUpdate(token, update)
  } catch (err) {
    console.error('[telegram-webhook] error:', err?.message || err)
  }

  // Always return 200 after verified processing so Telegram does not retry transient errors
  return Response.json({ ok: true })
}
