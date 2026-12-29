import { getAllCollectionPaths } from './seoCollections'

const SITE = 'https://4movie.sbs'
const TMDB = 'https://api.themoviedb.org/3'

export const MOVIE_SHARDS = 20 // 20 shards * 25 pages * 20 items = 10,000 movies
export const TV_SHARDS = 15 // 15 shards * 25 pages * 20 items = 7,500 TV shows
const PAGES_PER_SHARD = 25

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

export function buildUrlSetXml(entries) {
  const rows = entries
    .map((e) => {
      const lines = [
        '<url>',
        `<loc>${escapeXml(e.url)}</loc>`,
        e.lastmod ? `<lastmod>${escapeXml(e.lastmod)}</lastmod>` : null,
        e.changefreq ? `<changefreq>${escapeXml(e.changefreq)}</changefreq>` : null,
        e.priority != null ? `<priority>${e.priority}</priority>` : null,
        '</url>',
      ]
      return lines.filter(Boolean).join('')
    })
    .join('\n')

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows}\n</urlset>`
}

export function buildSitemapIndexXml() {
  const today = new Date().toISOString().slice(0, 10)
  const feeds = [
    'static.xml',
    'fresh.xml',
    ...Array.from({ length: MOVIE_SHARDS }, (_, i) => `movies-${i + 1}.xml`),
    ...Array.from({ length: TV_SHARDS }, (_, i) => `tv-${i + 1}.xml`),
  ]

  const body = feeds
    .map(
      (feed) =>
        `<sitemap><loc>${SITE}/sitemaps/${feed}</loc><lastmod>${today}</lastmod></sitemap>`
    )
    .join('\n')

  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</sitemapindex>`
}

export function getStaticEntries() {
  const today = new Date().toISOString().slice(0, 10)
  const paths = [
    { path: '/', priority: '1.0', changefreq: 'daily' },
    { path: '/movies', priority: '0.9', changefreq: 'daily' },
    { path: '/shows', priority: '0.9', changefreq: 'daily' },
    { path: '/tv', priority: '0.8', changefreq: 'daily' },
    { path: '/discover', priority: '0.8', changefreq: 'daily' },
    { path: '/browse', priority: '0.8', changefreq: 'daily' },
    { path: '/browse?type=movie', priority: '0.8', changefreq: 'daily' },
    { path: '/browse?type=tv', priority: '0.8', changefreq: 'daily' },
    { path: '/browse?type=movie&sort=vote_average.desc', priority: '0.7', changefreq: 'weekly' },
    { path: '/browse?type=tv&sort=vote_average.desc', priority: '0.7', changefreq: 'weekly' },
    { path: '/search', priority: '0.7', changefreq: 'daily' },
    { path: '/embed', priority: '0.7', changefreq: 'weekly' },
    { path: '/list', priority: '0.5', changefreq: 'weekly' },
    { path: '/settings', priority: '0.5', changefreq: 'monthly' },
    { path: '/modules', priority: '0.5', changefreq: 'monthly' },
    { path: '/terms', priority: '0.3', changefreq: 'monthly' },
    { path: '/privacy', priority: '0.3', changefreq: 'monthly' },
    { path: '/dmca', priority: '0.3', changefreq: 'monthly' },
    ...getAllCollectionPaths().map((path) => ({
      path,
      priority: '0.9',
      changefreq: 'daily',
    })),
  ]

  return paths.map((p) => ({
    url: `${SITE}${p.path}`,
    lastmod: today,
    changefreq: p.changefreq,
    priority: p.priority,
  }))
}

async function fetchTmdbList(endpoint, extraParams = {}) {
  const apiKey = process.env.TMDB_API_KEY
  if (!apiKey) return []
  try {
    const url = new URL(`${TMDB}/${endpoint}`)
    url.searchParams.set('api_key', apiKey)
    url.searchParams.set('include_adult', 'false')
    for (const [k, v] of Object.entries(extraParams)) {
      if (v !== undefined && v !== null) url.searchParams.set(k, String(v))
    }
    const res = await fetch(url.href, {
      headers: { Accept: 'application/json', 'User-Agent': '4movie-sitemap/1.0' },
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) return []
    const data = await res.json()
    return (data.results || []).filter((r) => r && r.id && !r.adult)
  } catch {
    return []
  }
}

function normalizeLastmod(dateStr, fallback) {
  if (typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
    return dateStr.slice(0, 10)
  }
  return fallback
}

export async function getFreshEntries() {
  const today = new Date().toISOString().slice(0, 10)
  const sources = [
    { kind: 'movie', endpoint: 'trending/movie/day', page: 1 },
    { kind: 'movie', endpoint: 'trending/movie/week', page: 1 },
    { kind: 'movie', endpoint: 'trending/movie/week', page: 2 },
    { kind: 'movie', endpoint: 'movie/now_playing', page: 1 },
    { kind: 'movie', endpoint: 'movie/now_playing', page: 2 },
    { kind: 'movie', endpoint: 'movie/upcoming', page: 1 },
    { kind: 'movie', endpoint: 'movie/top_rated', page: 1 },
    { kind: 'movie', endpoint: 'movie/top_rated', page: 2 },
    { kind: 'movie', endpoint: 'discover/movie', page: 1, extra: { with_original_language: 'hi', sort_by: 'popularity.desc' } },
    { kind: 'movie', endpoint: 'discover/movie', page: 2, extra: { with_original_language: 'hi', sort_by: 'popularity.desc' } },
    { kind: 'movie', endpoint: 'discover/movie', page: 3, extra: { with_original_language: 'hi', sort_by: 'popularity.desc' } },
    { kind: 'tv', endpoint: 'trending/tv/day', page: 1 },
    { kind: 'tv', endpoint: 'trending/tv/week', page: 1 },
    { kind: 'tv', endpoint: 'trending/tv/week', page: 2 },
    { kind: 'tv', endpoint: 'tv/on_the_air', page: 1 },
    { kind: 'tv', endpoint: 'tv/top_rated', page: 1 },
    { kind: 'tv', endpoint: 'tv/top_rated', page: 2 },
    { kind: 'tv', endpoint: 'discover/tv', page: 1, extra: { with_original_language: 'hi', sort_by: 'popularity.desc' } },
    { kind: 'tv', endpoint: 'discover/tv', page: 2, extra: { with_original_language: 'hi', sort_by: 'popularity.desc' } },
    { kind: 'tv', endpoint: 'discover/tv', page: 1, extra: { with_original_language: 'ko', sort_by: 'popularity.desc' } },
    { kind: 'tv', endpoint: 'discover/tv', page: 1, extra: { with_genres: '16', with_original_language: 'ja', sort_by: 'popularity.desc' } },
  ]

  const batches = await Promise.all(
    sources.map(async (s) => ({
      kind: s.kind,
      items: await fetchTmdbList(s.endpoint, { page: s.page, ...(s.extra || {}) }),
    }))
  )

  const seen = new Set()
  const entries = []
  for (const batch of batches) {
    for (const item of batch.items) {
      const key = `${batch.kind}:${item.id}`
      if (seen.has(key)) continue
      seen.add(key)
      entries.push({
        url: `${SITE}/${batch.kind}/${item.id}`,
        lastmod: normalizeLastmod(item.release_date || item.first_air_date, today),
        changefreq: 'daily',
        priority: '0.9',
      })
    }
  }
  return entries
}

export async function getDiscoverShardEntries(kind, shardIndex) {
  const today = new Date().toISOString().slice(0, 10)
  const startPage = (shardIndex - 1) * PAGES_PER_SHARD + 1
  const pages = Array.from({ length: PAGES_PER_SHARD }, (_, i) => startPage + i).filter((p) => p <= 500)

  const results = await Promise.all(
    pages.map((page) =>
      fetchTmdbList(`discover/${kind}`, {
        sort_by: 'popularity.desc',
        'vote_count.gte': '10',
        page,
      })
    )
  )

  const seen = new Set()
  const entries = []
  const priority = shardIndex === 1 ? '0.8' : shardIndex <= 5 ? '0.7' : '0.6'

  for (const pageItems of results) {
    for (const item of pageItems) {
      if (seen.has(item.id)) continue
      seen.add(item.id)
      entries.push({
        url: `${SITE}/${kind}/${item.id}`,
        lastmod: normalizeLastmod(item.release_date || item.first_air_date, today),
        changefreq: 'weekly',
        priority,
      })
    }
  }
  return entries
}

export async function serveCachedXml(request, ttlSeconds, buildXml) {
  const reqUrl = new URL(request.url)
  const cacheKey = new Request(`${reqUrl.origin}${reqUrl.pathname}`, { method: 'GET' })
  const cache = typeof caches !== 'undefined' ? caches.default : null

  if (cache) {
    try {
      const hit = await cache.match(cacheKey)
      if (hit) {
        const headers = new Headers(hit.headers)
        headers.set('X-Sitemap-Cache', 'HIT')
        return new Response(hit.body, { status: hit.status, headers })
      }
    } catch {}
  }

  const xml = await buildXml()
  const cacheControl = `public, max-age=3600, s-maxage=${ttlSeconds}, stale-while-revalidate=604800`
  const cdnCache = `public, max-age=${ttlSeconds}, stale-while-revalidate=604800`

  const res = new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': cacheControl,
      'CDN-Cache-Control': cdnCache,
      'Cloudflare-CDN-Cache-Control': cdnCache,
      'X-Sitemap-Cache': 'MISS',
      'X-Robots-Tag': 'noindex, follow',
    },
  })

  if (cache) {
    try {
      await cache.put(cacheKey, res.clone())
    } catch {}
  }

  return res
}
