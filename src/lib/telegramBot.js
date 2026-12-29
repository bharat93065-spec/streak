import { generateShortsPack } from './shortsGenerator'

const SITE_URL = 'https://4movie.sbs'
const TMDB_BASE = 'https://api.themoviedb.org/3'
const IMG_POSTER = 'https://image.tmdb.org/t/p/w500'
const IMG_THUMB = 'https://image.tmdb.org/t/p/w300'

export function getWebhookSecret() {
  const raw = process.env.TELEGRAM_WEBHOOK_SECRET || process.env.WORKER_API_KEY || ''
  return raw.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 256)
}

export function isAdminAuthorized(request) {
  const expected = process.env.TELEGRAM_ADMIN_SECRET || process.env.WORKER_API_KEY || ''
  if (!expected) return false
  const url = new URL(request.url)
  const querySecret = url.searchParams.get('secret') || ''
  const auth = request.headers.get('authorization') || ''
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''
  const headerSecret = request.headers.get('x-admin-secret') || ''
  return querySecret === expected || bearer === expected || headerSecret === expected
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function truncateText(str, maxLen = 220) {
  const clean = String(str || '').replace(/\s+/g, ' ').trim()
  if (clean.length <= maxLen) return clean
  return `${clean.slice(0, Math.max(0, maxLen - 1)).trimEnd()}…`
}

function normalizeItem(raw, forcedKind = null) {
  if (!raw || !raw.id || raw.adult) return null
  const kind = forcedKind || raw.media_type
  if (kind !== 'movie' && kind !== 'tv') return null
  const title = raw.title || raw.name || 'Untitled'
  const date = raw.release_date || raw.first_air_date || ''
  const year = date ? String(date).slice(0, 4) : ''
  const rating =
    typeof raw.vote_average === 'number' && raw.vote_average > 0
      ? raw.vote_average.toFixed(1)
      : null
  return {
    id: String(raw.id),
    kind,
    title,
    year,
    rating,
    overview: raw.overview || '',
    poster: raw.poster_path ? `${IMG_POSTER}${raw.poster_path}` : `${SITE_URL}/icon-512.png`,
    thumb: raw.poster_path ? `${IMG_THUMB}${raw.poster_path}` : `${SITE_URL}/icon-512.png`,
    hasPoster: Boolean(raw.poster_path),
    genres: Array.isArray(raw.genres) ? raw.genres.map((g) => g.name).filter(Boolean).slice(0, 3) : [],
    watchUrl: `${SITE_URL}/${kind}/${raw.id}?play=1`,
    detailUrl: `${SITE_URL}/${kind}/${raw.id}`,
  }
}

async function tmdbFetch(path, params = {}) {
  const apiKey = process.env.TMDB_API_KEY
  if (!apiKey) return null
  try {
    const url = new URL(`${TMDB_BASE}/${path.replace(/^\/+/, '')}`)
    url.searchParams.set('api_key', apiKey)
    url.searchParams.set('include_adult', 'false')
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v))
    }
    const res = await fetch(url.href, {
      headers: { Accept: 'application/json', 'User-Agent': '4movie-tg-bot/1.0' },
      signal: AbortSignal.timeout(6000),
    })
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  }
}

export async function searchTmdbTitles(query, limit = 12) {
  const q = String(query || '').trim()
  if (!q) return fetchTmdbFeed('trending/all/day', null, limit)
  const data = await tmdbFetch('search/multi', { query: q, page: 1 })
  return (data?.results || [])
    .map((r) => normalizeItem(r))
    .filter(Boolean)
    .slice(0, limit)
}

export async function fetchTmdbFeed(endpoint, forcedKind = null, limit = 10, extraParams = {}) {
  const data = await tmdbFetch(endpoint, { page: 1, ...extraParams })
  return (data?.results || [])
    .map((r) => normalizeItem(r, forcedKind))
    .filter(Boolean)
    .slice(0, limit)
}

export async function fetchTmdbSingle(kind, id) {
  if (kind !== 'movie' && kind !== 'tv') return null
  const cleanId = String(id || '').replace(/[^0-9]/g, '')
  if (!cleanId) return null
  const data = await tmdbFetch(`${kind}/${cleanId}`)
  return normalizeItem(data, kind)
}

export async function tgCall(token, method, payload = {}) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(8000),
  })
  return res.json()
}

function formatTitleCaption(item, { heading = '' } = {}) {
  const kindLabel = item.kind === 'tv' ? 'TV Series' : 'Movie'
  const header = heading ? `${escapeHtml(heading)}\n\n` : ''
  const titleLine = `<b>${escapeHtml(item.title)}</b>${item.year ? ` (${escapeHtml(item.year)})` : ''}`
  const metaParts = [
    kindLabel,
    item.rating ? `⭐ ${item.rating}/10` : null,
    '🎬 HD / 4K · Dual Audio',
  ].filter(Boolean)
  const genreLine = item.genres?.length ? `\n🏷 ${escapeHtml(item.genres.join(' · '))}` : ''
  const syn = truncateText(item.overview, 280)
  const body = syn ? `\n\n${escapeHtml(syn)}` : ''
  const footer = `\n\n🌐 <a href="${item.detailUrl}">Watch Free on 4movie.sbs</a>`
  return `${header}${titleLine}\n${escapeHtml(metaParts.join(' · '))}${genreLine}${body}${footer}`
}

function buildShareUrl(item) {
  const text = `Watch ${item.title}${item.year ? ` (${item.year})` : ''} free in HD/4K on 4movie.sbs`
  return `https://t.me/share/url?url=${encodeURIComponent(item.detailUrl)}&text=${encodeURIComponent(text)}`
}

function buildTitleKeyboard(item, alternatives = []) {
  const rows = [
    [{ text: '▶ Watch Free (HD / 4K)', url: item.watchUrl }],
    [
      { text: '📄 Details & Cast', url: item.detailUrl },
      { text: '📤 Share', url: buildShareUrl(item) },
    ],
  ]

  if (alternatives.length > 0) {
    const pickButtons = alternatives.slice(0, 3).map((alt) => ({
      text: truncateText(`${alt.title}${alt.year ? ` (${alt.year})` : ''}`, 26),
      callback_data: `pick:${alt.kind}:${alt.id}`,
    }))
    rows.push(pickButtons)
  }

  rows.push([{ text: '🔍 Search Another Title', switch_inline_query_current_chat: '' }])
  return { inline_keyboard: rows }
}

async function sendItemCard(token, chatId, item, options = {}) {
  const caption = formatTitleCaption(item, { heading: options.heading || '' })
  const replyMarkup = options.replyMarkup || buildTitleKeyboard(item, options.alternatives || [])

  if (item.hasPoster) {
    const res = await tgCall(token, 'sendPhoto', {
      chat_id: chatId,
      photo: item.poster,
      caption,
      parse_mode: 'HTML',
      reply_markup: replyMarkup,
    })
    if (res?.ok) return res
  }

  return tgCall(token, 'sendMessage', {
    chat_id: chatId,
    text: caption,
    parse_mode: 'HTML',
    disable_web_page_preview: false,
    reply_markup: replyMarkup,
  })
}

async function handleInlineQuery(token, inlineQuery) {
  const items = await searchTmdbTitles(inlineQuery.query, 15)
  const results = items.map((item) => {
    const badge = item.kind === 'tv' ? 'TV' : 'Movie'
    const meta = [badge, item.year || null, item.rating ? `⭐ ${item.rating}` : null]
      .filter(Boolean)
      .join(' · ')
    return {
      type: 'article',
      id: `${item.kind}_${item.id}`,
      title: `${item.title}${item.year ? ` (${item.year})` : ''}`,
      description: `${meta}${item.overview ? ` — ${truncateText(item.overview, 80)}` : ''}`,
      thumbnail_url: item.thumb,
      input_message_content: {
        message_text: formatTitleCaption(item),
        parse_mode: 'HTML',
        disable_web_page_preview: false,
      },
      reply_markup: {
        inline_keyboard: [
          [{ text: '▶ Watch Free (HD / 4K)', url: item.watchUrl }],
          [
            { text: '📄 Open on 4movie.sbs', url: item.detailUrl },
            { text: '🔍 Search Movies', switch_inline_query_current_chat: '' },
          ],
        ],
      },
    }
  })

  await tgCall(token, 'answerInlineQuery', {
    inline_query_id: inlineQuery.id,
    results,
    cache_time: inlineQuery.query ? 300 : 120,
    is_personal: false,
    button: {
      text: '🌐 Browse 4movie.sbs',
      start_parameter: 'browse',
    },
  }).catch(async () => {
    await tgCall(token, 'answerInlineQuery', {
      inline_query_id: inlineQuery.id,
      results,
      cache_time: 120,
    })
  })
}

async function sendFeedDigest(token, chatId, feedType) {
  let items = []
  let heading = '🔥 Trending Today on 4movie.sbs'

  if (feedType === 'hindi') {
    heading = '🇮🇳 Popular Hindi & Dual-Audio Releases'
    items = await fetchTmdbFeed('discover/movie', 'movie', 6, {
      with_original_language: 'hi',
      sort_by: 'popularity.desc',
    })
  } else if (feedType === 'top') {
    heading = '🏆 Top Rated Movies on 4movie.sbs'
    items = await fetchTmdbFeed('movie/top_rated', 'movie', 6)
  } else {
    items = await fetchTmdbFeed('trending/all/day', null, 6)
  }

  if (!items.length) {
    return tgCall(token, 'sendMessage', {
      chat_id: chatId,
      text: 'Could not load titles right now. Browse anytime at https://4movie.sbs',
    })
  }

  const lines = items.map((it, idx) => {
    const rating = it.rating ? ` · ⭐ ${it.rating}` : ''
    const yr = it.year ? ` (${it.year})` : ''
    return `${idx + 1}. <a href="${it.detailUrl}"><b>${escapeHtml(it.title)}</b>${escapeHtml(yr)}</a>${escapeHtml(rating)}`
  })

  const keyboardRows = items.slice(0, 6).map((it) => [
    {
      text: `▶ ${truncateText(it.title, 28)}${it.year ? ` (${it.year})` : ''}`,
      callback_data: `pick:${it.kind}:${it.id}`,
    },
  ])
  keyboardRows.push([{ text: '🔍 Search Any Title Inline', switch_inline_query_current_chat: '' }])

  return tgCall(token, 'sendMessage', {
    chat_id: chatId,
    text: `<b>${escapeHtml(heading)}</b>\n\n${lines.join('\n')}\n\n👇 Tap any title for instant HD / 4K links:`,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    reply_markup: { inline_keyboard: keyboardRows },
  })
}

async function handleMessage(token, message) {
  const chatId = message?.chat?.id
  const text = String(message?.text || '').trim()
  if (!chatId || !text) return

  const startMatch = text.match(/^\/start(?:@\w+)?(?:\s+(\S+))?/i)
  if (startMatch) {
    const payload = startMatch[1] || ''
    const deepMatch = payload.match(/^(movie|tv)_(\d+)$/)
    if (deepMatch) {
      const item = await fetchTmdbSingle(deepMatch[1], deepMatch[2])
      if (item) return sendItemCard(token, chatId, item)
    }

    return tgCall(token, 'sendMessage', {
      chat_id: chatId,
      text:
        '<b>Welcome to 4movie.sbs Bot</b> 🎬\n\n' +
        'Send me any <b>movie or TV show name</b> (e.g. <code>Oppenheimer</code>, <code>Pushpa 2</code>, <code>Breaking Bad</code>) and I will fetch instant free HD/4K streaming links.\n\n' +
        '💡 <b>Pro Tip:</b> Type my username inside <i>any</i> chat or group to search inline!',
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [{ text: '🔍 Search Any Movie Inline', switch_inline_query_current_chat: '' }],
          [
            { text: '🔥 Trending', callback_data: 'cmd:trending' },
            { text: '🇮🇳 Hindi / Dual Audio', callback_data: 'cmd:hindi' },
          ],
          [
            { text: '🏆 Top Rated', callback_data: 'cmd:top' },
            { text: '🌐 Open 4movie.sbs', url: SITE_URL },
          ],
        ],
      },
    })
  }

  if (/^\/trending(?:@\w+)?/i.test(text)) return sendFeedDigest(token, chatId, 'trending')
  if (/^\/hindi(?:@\w+)?/i.test(text)) return sendFeedDigest(token, chatId, 'hindi')
  if (/^\/top(?:@\w+)?/i.test(text)) return sendFeedDigest(token, chatId, 'top')

  if (/^\/whoami(?:@\w+)?/i.test(text)) {
    const uid = message?.from?.id
    return tgCall(token, 'sendMessage', {
      chat_id: chatId,
      text: `Your Telegram User ID: <code>${escapeHtml(String(uid || 'unknown'))}</code>`,
      parse_mode: 'HTML',
    })
  }

  const isTelegramAdminUser = (uid) => {
    const allowedAdmins = String(process.env.TELEGRAM_ADMIN_IDS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    return Boolean(uid && allowedAdmins.length && allowedAdmins.includes(String(uid)))
  }

  const dropMatch = text.match(/^\/drop(?:@\w+)?(?:\s+(.+))?$/i)
  if (dropMatch && message.chat.type === 'private') {
    const channelId = process.env.TELEGRAM_CHANNEL_ID || ''
    if (!isTelegramAdminUser(message?.from?.id)) {
      return tgCall(token, 'sendMessage', {
        chat_id: chatId,
        text: '⛔ Admin access required (`TELEGRAM_ADMIN_IDS`). Run /whoami to check your User ID.',
      })
    }
    if (!channelId) {
      return tgCall(token, 'sendMessage', { chat_id: chatId, text: '⚠️ TELEGRAM_CHANNEL_ID is not configured.' })
    }
    const arg = String(dropMatch[1] || '').trim()
    if (!arg) {
      return tgCall(token, 'sendMessage', {
        chat_id: chatId,
        text: 'Usage: <code>/drop Oppenheimer</code> or <code>/drop 872585</code> or <code>/drop tv:1399</code>',
        parse_mode: 'HTML',
      })
    }
    const idSpec = arg.match(/^(?:(movie|tv):)?(\d+)$/i)
    let picked = null
    if (idSpec) {
      picked = await fetchTmdbSingle((idSpec[1] || 'movie').toLowerCase(), idSpec[2])
    } else {
      const found = await searchTmdbTitles(arg, 1)
      picked = found[0] || null
    }
    if (!picked) {
      return tgCall(token, 'sendMessage', { chat_id: chatId, text: `No TMDB match for "${arg}".` })
    }
    const me = await tgCall(token, 'getMe').catch(() => null)
    const botUsername = process.env.TELEGRAM_BOT_USERNAME || me?.result?.username || ''
    const dropRes = await postChannelDrop({
      token,
      channelId,
      tmdbId: picked.id,
      kind: picked.kind,
      botUsername,
    })
    return tgCall(token, 'sendMessage', {
      chat_id: chatId,
      text: dropRes.ok
        ? `✅ Posted <b>${escapeHtml(picked.title)}</b> (${escapeHtml(picked.year || 'N/A')}) to ${escapeHtml(channelId)}`
        : `❌ Failed: ${escapeHtml(dropRes.telegramError || dropRes.error || 'Unknown error')}`,
      parse_mode: 'HTML',
    })
  }

  const shortsMatch = text.match(/^\/shorts(?:@\w+)?(?:\s+(.+))?$/i)
  if (shortsMatch && message.chat.type === 'private') {
    if (!isTelegramAdminUser(message?.from?.id)) {
      return tgCall(token, 'sendMessage', {
        chat_id: chatId,
        text: '⛔ Admin access required (`TELEGRAM_ADMIN_IDS`). Run /whoami to check your User ID.',
      })
    }
    const arg = String(shortsMatch[1] || 'trending').trim().toLowerCase()
    const validModes = new Set(['trending', 'hindi', 'kdrama', 'anime'])
    const idSpec = arg.match(/^(?:(movie|tv):)?(\d+)$/)
    const packs = idSpec
      ? await generateShortsPack({ kind: idSpec[1] || 'movie', tmdbId: idSpec[2], count: 1 })
      : await generateShortsPack({ mode: validModes.has(arg) ? arg : 'trending', count: 1 })

    const p = packs[0]
    if (!p) {
      return tgCall(token, 'sendMessage', { chat_id: chatId, text: 'Could not generate Shorts pack.' })
    }
    const msgText =
      `🎥 <b>Shorts / Reels Pack (${escapeHtml(p.item.title)})</b>\n\n` +
      `<b>Hook Overlay:</b> <code>${escapeHtml(p.hook)}</code>\n\n` +
      `<b>YouTube Title:</b>\n<code>${escapeHtml(p.youtubeTitle)}</code>\n\n` +
      `<b>Reels Caption:</b>\n<pre>${escapeHtml(p.reelsCaption)}</pre>\n\n` +
      `<b>Pinned Comment:</b>\n<pre>${escapeHtml(p.pinnedComment)}</pre>`

    return tgCall(token, 'sendMessage', {
      chat_id: chatId,
      text: msgText,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    })
  }

  if (/^\/help(?:@\w+)?/i.test(text)) {
    return tgCall(token, 'sendMessage', {
      chat_id: chatId,
      text:
        '<b>How to use 4movie Bot:</b>\n' +
        '• Send any movie/series title to get Watch links\n' +
        '• Use /trending for today’s hot picks\n' +
        '• Use /hindi for popular Hindi / Dual Audio titles\n' +
        '• Use /top for highest rated classics\n' +
        '• Mention the bot inline in any Telegram chat to share movie cards',
      parse_mode: 'HTML',
    })
  }

  if (text.startsWith('/')) return
  if (message.chat.type !== 'private') return

  const results = await searchTmdbTitles(text, 5)
  if (!results.length) {
    return tgCall(token, 'sendMessage', {
      chat_id: chatId,
      text: `No matches found for "<b>${escapeHtml(text)}</b>". Try another spelling or browse ${SITE_URL}/search`,
      parse_mode: 'HTML',
    })
  }

  const [top, ...rest] = results
  return sendItemCard(token, chatId, top, { alternatives: rest })
}

async function handleCallbackQuery(token, cb) {
  const data = String(cb?.data || '')
  const chatId = cb?.message?.chat?.id
  await tgCall(token, 'answerCallbackQuery', { callback_query_id: cb.id }).catch(() => {})
  if (!chatId) return

  if (data.startsWith('cmd:')) {
    const feed = data.slice(4)
    return sendFeedDigest(token, chatId, feed)
  }

  const pickMatch = data.match(/^pick:(movie|tv):(\d+)$/)
  if (pickMatch) {
    const item = await fetchTmdbSingle(pickMatch[1], pickMatch[2])
    if (item) return sendItemCard(token, chatId, item)
  }
}

export async function processTelegramUpdate(token, update) {
  if (!update || typeof update !== 'object') return
  if (update.inline_query) {
    await handleInlineQuery(token, update.inline_query)
  } else if (update.callback_query) {
    await handleCallbackQuery(token, update.callback_query)
  } else if (update.message) {
    await handleMessage(token, update.message)
  }
}

function buildChannelKeyboard(item, botUsername = '') {
  const rows = [
    [{ text: '▶ Watch Free (HD / 4K)', url: item.watchUrl }],
    [
      { text: '📄 Full Info & Cast', url: item.detailUrl },
      { text: '📤 Share Movie', url: buildShareUrl(item) },
    ],
  ]
  if (botUsername) {
    const cleanUser = botUsername.replace(/^@/, '')
    rows.push([{ text: '🔍 Search Any Movie via Bot', url: `https://t.me/${cleanUser}` }])
  } else {
    rows.push([{ text: '🌐 Browse All Movies', url: SITE_URL }])
  }
  return { inline_keyboard: rows }
}

async function wasRecentlyPosted(kind, id) {
  const cache = typeof caches !== 'undefined' ? caches.default : null
  if (!cache) return false
  try {
    const key = new Request(`https://4movie.sbs/__tg_posted/${kind}/${id}`, { method: 'GET' })
    return Boolean(await cache.match(key))
  } catch {
    return false
  }
}

async function markRecentlyPosted(kind, id) {
  const cache = typeof caches !== 'undefined' ? caches.default : null
  if (!cache) return
  try {
    const key = new Request(`https://4movie.sbs/__tg_posted/${kind}/${id}`, { method: 'GET' })
    await cache.put(
      key,
      new Response('1', {
        status: 200,
        headers: { 'Cache-Control': 'public, max-age=1209600' },
      })
    )
  } catch {}
}

async function fetchFreshReleasePool() {
  const now = new Date()
  const ago = new Date(now.getTime() - 45 * 86400000).toISOString().slice(0, 10)
  const today = now.toISOString().slice(0, 10)

  const [nowPlaying, recentGlobal, recentHindi, freshTv] = await Promise.all([
    fetchTmdbFeed('movie/now_playing', 'movie', 15),
    fetchTmdbFeed('discover/movie', 'movie', 15, {
      'primary_release_date.gte': ago,
      'primary_release_date.lte': today,
      'vote_count.gte': '20',
      sort_by: 'popularity.desc',
    }),
    fetchTmdbFeed('discover/movie', 'movie', 10, {
      with_original_language: 'hi',
      'primary_release_date.gte': ago,
      'primary_release_date.lte': today,
      sort_by: 'popularity.desc',
    }),
    fetchTmdbFeed('tv/on_the_air', 'tv', 10),
  ])

  const seen = new Set()
  const merged = []
  for (const item of [...nowPlaying, ...recentHindi, ...recentGlobal, ...freshTv]) {
    const key = `${item.kind}:${item.id}`
    if (seen.has(key)) continue
    seen.add(key)
    merged.push(item)
  }
  return merged
}

export async function postChannelWelcomeAndPin({ token, channelId, botUsername = '' }) {
  const cleanBot = (botUsername || 'fourmoviesearch_bot').replace(/^@/, '')
  const msg = await tgCall(token, 'sendMessage', {
    chat_id: channelId,
    text:
      '🎬 <b>Welcome to Official 4movie.sbs Updates</b>\n\n' +
      'Stream the latest Hollywood, Bollywood, K-Dramas, and Anime free in <b>HD &amp; 4K</b> with Dual Audio &amp; zero signup.\n\n' +
      '🌐 <b>Primary Site:</b> https://4movie.sbs\n' +
      '🛡 <b>Backup Mirror:</b> https://streak-app.pages.dev\n' +
      `🤖 <b>24/7 Movie Bot:</b> @${escapeHtml(cleanBot)}\n\n` +
      '👇 <b>Bookmark or share this channel with friends!</b>',
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    reply_markup: {
      inline_keyboard: [
        [
          { text: '🌐 Watch Now (4movie.sbs)', url: SITE_URL },
          { text: '🔍 Search via Bot', url: `https://t.me/${cleanBot}` },
        ],
        [
          { text: '🇮🇳 Hindi Movies', url: `${SITE_URL}/movies/hindi` },
          { text: '🇰🇷 K-Drama', url: `${SITE_URL}/shows/kdrama` },
          { text: '🐉 Anime', url: `${SITE_URL}/shows/anime` },
        ],
      ],
    },
  })

  if (!msg?.ok) {
    return { ok: false, error: msg?.description || 'Failed to send welcome message' }
  }

  let pinned = false
  let pinError = null
  const pinRes = await tgCall(token, 'pinChatMessage', {
    chat_id: channelId,
    message_id: msg.result.message_id,
    disable_notification: true,
  }).catch((e) => ({ ok: false, description: e?.message || 'Pin failed' }))

  if (pinRes?.ok) {
    pinned = true
  } else {
    pinError = pinRes?.description || 'Unable to pin (grant Pin Messages permission to bot)'
  }

  return { ok: true, messageId: msg.result.message_id, pinned, pinError }
}

export async function postChannelDrop({
  token,
  channelId,
  mode = 'trending',
  count = 1,
  tmdbId = null,
  kind = 'movie',
  botUsername = '',
}) {
  if (tmdbId) {
    const single = await fetchTmdbSingle(kind, tmdbId)
    if (!single) return { ok: false, error: 'Title not found on TMDB', posted: [] }
    const res = await sendItemCard(token, channelId, single, {
      heading: '🚨 New Drop on 4movie.sbs',
      replyMarkup: buildChannelKeyboard(single, botUsername),
    })
    if (res?.ok) await markRecentlyPosted(single.kind, single.id)
    return {
      ok: Boolean(res?.ok),
      posted: res?.ok ? [{ id: single.id, kind: single.kind, title: single.title, year: single.year }] : [],
      telegramError: res?.ok ? null : res?.description,
    }
  }

  const safeCount = Math.min(Math.max(Number(count) || 1, 1), 5)
  let pool = []
  let heading = '🔥 Trending Today on 4movie.sbs'

  if (mode === 'fresh') {
    heading = '🚨 New Release Drop on 4movie.sbs'
    pool = await fetchFreshReleasePool()
  } else if (mode === 'hindi') {
    heading = '🇮🇳 Hindi & Dual Audio Pick'
    pool = await fetchTmdbFeed('discover/movie', 'movie', 20, {
      with_original_language: 'hi',
      sort_by: 'popularity.desc',
    })
  } else if (mode === 'movies') {
    heading = '🎬 Trending Movie on 4movie.sbs'
    pool = await fetchTmdbFeed('trending/movie/day', 'movie', 20)
  } else if (mode === 'tv') {
    heading = '📺 Trending Series on 4movie.sbs'
    pool = await fetchTmdbFeed('trending/tv/day', 'tv', 20)
  } else {
    pool = await fetchTmdbFeed('trending/all/day', null, 20)
  }

  if (!pool.length) return { ok: false, error: 'No TMDB titles fetched', posted: [] }

  // Prefer titles not posted in the last 14 days
  const checks = await Promise.all(pool.map((item) => wasRecentlyPosted(item.kind, item.id)))
  const freshPool = pool.filter((_, idx) => !checks[idx])

  let picks = freshPool.slice(0, safeCount)
  if (picks.length < safeCount) {
    const now = new Date()
    const dayOfYear = Math.floor((now - new Date(now.getUTCFullYear(), 0, 0)) / 86400000)
    const start = (dayOfYear * safeCount) % pool.length
    const seenPick = new Set(picks.map((p) => `${p.kind}:${p.id}`))
    for (let i = 0; i < pool.length && picks.length < safeCount; i++) {
      const candidate = pool[(start + i) % pool.length]
      const key = `${candidate.kind}:${candidate.id}`
      if (!seenPick.has(key)) {
        seenPick.add(key)
        picks.push(candidate)
      }
    }
  }

  const posted = []
  let lastErr = null
  for (const item of picks) {
    const res = await sendItemCard(token, channelId, item, {
      heading,
      replyMarkup: buildChannelKeyboard(item, botUsername),
    })
    if (res?.ok) {
      await markRecentlyPosted(item.kind, item.id)
      posted.push({ id: item.id, kind: item.kind, title: item.title, year: item.year })
    } else {
      lastErr = res?.description || 'Telegram API error'
    }
  }

  return { ok: posted.length > 0, posted, dedupedPoolSize: freshPool.length, telegramError: lastErr }
}
