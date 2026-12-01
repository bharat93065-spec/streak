import { getWebhookSecret, isAdminAuthorized, tgCall } from '@/lib/telegramBot'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

const BOT_COMMANDS = [
  { command: 'start', description: 'Welcome & quick search buttons' },
  { command: 'trending', description: 'Today trending movies & TV shows' },
  { command: 'hindi', description: 'Popular Hindi & Dual Audio releases' },
  { command: 'top', description: 'Highest rated movies on 4movie' },
  { command: 'help', description: 'How to search & share inline' },
]

async function registerBot(token, webhookUrl) {
  const secretToken = getWebhookSecret()
  const [me, hook, cmds] = await Promise.all([
    tgCall(token, 'getMe'),
    tgCall(token, 'setWebhook', {
      url: webhookUrl,
      ...(secretToken ? { secret_token: secretToken } : {}),
      allowed_updates: ['message', 'inline_query', 'callback_query'],
      drop_pending_updates: false,
    }),
    tgCall(token, 'setMyCommands', { commands: BOT_COMMANDS }),
  ])
  return {
    ok: Boolean(hook?.ok),
    webhookUrl,
    bot: me?.ok
      ? {
          id: me.result.id,
          username: me.result.username,
          supportsInline: Boolean(me.result.supports_inline_queries),
        }
      : null,
    webhook: hook,
    commands: cmds,
  }
}

export async function GET(request) {
  if (!isAdminAuthorized(request)) {
    return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  }

  const token = process.env.TELEGRAM_BOT_TOKEN
  if (!token) {
    return Response.json(
      {
        ok: false,
        configured: false,
        error: 'Set TELEGRAM_BOT_TOKEN in Cloudflare Pages environment variables first.',
      },
      { status: 503 }
    )
  }

  const url = new URL(request.url)
  const origin = `${url.protocol}//${url.host}`
  const webhookUrl = `${origin}/api/telegram/webhook`

  if (url.searchParams.get('action') === 'register') {
    const result = await registerBot(token, webhookUrl)
    return Response.json(result, { status: result.ok ? 200 : 502 })
  }

  const [me, hookInfo] = await Promise.all([
    tgCall(token, 'getMe'),
    tgCall(token, 'getWebhookInfo'),
  ])

  return Response.json({
    ok: Boolean(me?.ok),
    configured: true,
    channelConfigured: Boolean(process.env.TELEGRAM_CHANNEL_ID),
    bot: me?.ok
      ? {
          id: me.result.id,
          username: me.result.username,
          supportsInline: Boolean(me.result.supports_inline_queries),
        }
      : null,
    webhook: hookInfo?.result || null,
    registerEndpoint: `${origin}/api/telegram/setup?action=register&secret=...`,
  })
}

export async function POST(request) {
  if (!isAdminAuthorized(request)) {
    return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  }

  const token = process.env.TELEGRAM_BOT_TOKEN
  if (!token) {
    return Response.json({ ok: false, error: 'TELEGRAM_BOT_TOKEN not configured' }, { status: 503 })
  }

  const url = new URL(request.url)
  const webhookUrl = `${url.protocol}//${url.host}/api/telegram/webhook`
  const result = await registerBot(token, webhookUrl)
  return Response.json(result, { status: result.ok ? 200 : 502 })
}
