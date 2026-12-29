const TMDB_BASE = 'https://api.themoviedb.org/3'
const IMG_W1280 = 'https://image.tmdb.org/t/p/w1280'
const IMG_W500 = 'https://image.tmdb.org/t/p/w500'

const GENRE_MAP = {
  28: 'Action',
  12: 'Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  14: 'Fantasy',
  36: 'History',
  27: 'Horror',
  10402: 'Music',
  9648: 'Mystery',
  10749: 'Romance',
  878: 'Sci-Fi',
  53: 'Thriller',
  10752: 'War',
  37: 'Western',
  10759: 'Action & Adventure',
  10765: 'Sci-Fi & Fantasy',
}

function cleanSnippet(str, maxLen = 140) {
  const txt = String(str || '').replace(/\s+/g, ' ').trim()
  if (txt.length <= maxLen) return txt
  const cut = txt.slice(0, maxLen)
  const lastSpace = cut.lastIndexOf(' ')
  return `${(lastSpace > 80 ? cut.slice(0, lastSpace) : cut).trimEnd()}...`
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
      headers: { Accept: 'application/json', 'User-Agent': '4movie-shorts/1.0' },
      signal: AbortSignal.timeout(6000),
    })
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  }
}

function mapShortItem(raw, forcedKind = null) {
  if (!raw || !raw.id || raw.adult) return null
  const kind = forcedKind || raw.media_type
  if (kind !== 'movie' && kind !== 'tv') return null
  if (!raw.backdrop_path && !raw.poster_path) return null

  const title = raw.title || raw.name || 'Untitled'
  const year = String(raw.release_date || raw.first_air_date || '').slice(0, 4)
  const rating =
    typeof raw.vote_average === 'number' && raw.vote_average > 0
      ? raw.vote_average.toFixed(1)
      : '8.0'
  const genres = Array.isArray(raw.genres)
    ? raw.genres.map((g) => g.name).filter(Boolean).slice(0, 3)
    : Array.isArray(raw.genre_ids)
    ? raw.genre_ids.map((id) => GENRE_MAP[id]).filter(Boolean).slice(0, 3)
    : []

  return {
    id: String(raw.id),
    kind,
    title,
    year,
    rating,
    genres,
    overview: raw.overview || '',
    backdropUrl: raw.backdrop_path ? `${IMG_W1280}${raw.backdrop_path}` : `${IMG_W1280}${raw.poster_path}`,
    posterUrl: raw.poster_path ? `${IMG_W500}${raw.poster_path}` : `${IMG_W500}${raw.backdrop_path}`,
    sitePath: `/${kind}/${raw.id}`,
  }
}

function pickHook(item, mode) {
  const genre = item.genres[0] || (item.kind === 'tv' ? 'Series' : 'Movie')
  if (mode === 'hindi') return `DON'T MISS THIS HINDI PICK`
  if (mode === 'kdrama') return `ADDICTIVE K-DRAMA YOU MISSED`
  if (mode === 'anime') return `MUST-WATCH ANIME IN HD`
  if (Number(item.rating) >= 8.0) return `RATED ${item.rating}/10 — WATCH TONIGHT`
  return `STOP SCROLLING — ${genre.toUpperCase()} PICK`
}

export function formatShortsPack(item, mode = 'trending') {
  const hook = pickHook(item, mode)
  const yr = item.year ? ` (${item.year})` : ''
  const genreTag = item.genres.slice(0, 2).join(' · ') || (item.kind === 'tv' ? 'Series' : 'Movie')
  const plotLine = cleanSnippet(item.overview || 'Stream it tonight in crisp HD and 4K.', 135)

  const ytTitleRaw = `${item.title}${yr} — ${genreTag} You Shouldn't Miss #shorts`
  const youtubeTitle = ytTitleRaw.length <= 95 ? ytTitleRaw : `${item.title}${yr} #shorts #movies`

  const hashtags = [
    '#movies',
    '#movierecommendations',
    '#cinema',
    item.kind === 'tv' ? '#tvshows' : '#movienight',
    mode === 'hindi' ? '#bollywood' : mode === 'kdrama' ? '#kdrama' : mode === 'anime' ? '#anime' : '#film',
    '#4movie',
  ].join(' ')

  const pinnedComment =
    `Movie: ${item.title}${yr} (⭐ ${item.rating}/10)\n` +
    `Watch in HD / 4K (Dual Audio) — search "4movie.sbs" on Google or ask @fourmoviesearch_bot on Telegram.`

  const reelsCaption =
    `${hook}\n\n` +
    `🎬 ${item.title}${yr}\n` +
    `⭐ ${item.rating}/10 · ${genreTag}\n\n` +
    `${plotLine}\n\n` +
    `Save this for tonight & check the pinned comment to watch.\n\n` +
    hashtags

  const voiceoverScript =
    `Stop scrolling. If you want a ${genreTag} pick rated ${item.rating} out of 10, watch ${item.title}. ` +
    `${plotLine} Search 4movie dot in on Google or open fourmoviesearch bot on Telegram to stream it in HD and 4K.`

  return {
    item,
    mode,
    hook,
    scenes: [
      { at: '0s - 3s', label: 'Hook', overlay: hook },
      { at: '3s - 11s', label: 'Showcase', overlay: `${item.title}${yr} · ⭐ ${item.rating}`, subtext: plotLine },
      { at: '11s - 15s', label: 'Branded Search CTA', overlay: 'Search "4movie.sbs" on Google', subtext: 'Telegram: @fourmoviesearch_bot' },
    ],
    youtubeTitle,
    reelsCaption,
    pinnedComment,
    hashtags,
    voiceoverScript,
  }
}

export async function generateShortsPack({ mode = 'trending', tmdbId = null, kind = 'movie', count = 1 } = {}) {
  if (tmdbId) {
    const raw = await tmdbFetch(`${kind}/${String(tmdbId).replace(/[^0-9]/g, '')}`)
    const item = mapShortItem(raw, kind)
    return item ? [formatShortsPack(item, mode)] : []
  }

  let data = null
  let forcedKind = null
  if (mode === 'hindi') {
    forcedKind = 'movie'
    data = await tmdbFetch('discover/movie', {
      with_original_language: 'hi',
      sort_by: 'popularity.desc',
      'vote_count.gte': '50',
      page: 1,
    })
  } else if (mode === 'kdrama') {
    forcedKind = 'tv'
    data = await tmdbFetch('discover/tv', {
      with_original_language: 'ko',
      with_genres: '18',
      without_genres: '10764,10767,99',
      'vote_count.gte': '30',
      sort_by: 'popularity.desc',
      page: 1,
    })
  } else if (mode === 'anime') {
    forcedKind = 'tv'
    data = await tmdbFetch('discover/tv', {
      with_genres: '16',
      with_original_language: 'ja',
      'vote_count.gte': '50',
      sort_by: 'popularity.desc',
      page: 1,
    })
  } else {
    data = await tmdbFetch('trending/all/day', { page: 1 })
  }

  const items = (data?.results || [])
    .map((r) => mapShortItem(r, forcedKind))
    .filter(Boolean)

  if (!items.length) return []

  const safeCount = Math.min(Math.max(Number(count) || 1, 1), 5)
  const day = Math.floor((Date.now() - new Date(new Date().getUTCFullYear(), 0, 0)) / 86400000)
  const start = day % items.length
  const out = []
  for (let i = 0; i < safeCount && i < items.length; i++) {
    out.push(formatShortsPack(items[(start + i) % items.length], mode))
  }
  return out
}
