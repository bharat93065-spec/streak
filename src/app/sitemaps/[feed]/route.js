import {
  MOVIE_SHARDS,
  TV_SHARDS,
  buildUrlSetXml,
  getDiscoverShardEntries,
  getFreshEntries,
  getStaticEntries,
  serveCachedXml,
} from '@/lib/sitemapXml'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export async function GET(request, context) {
  const resolved = context?.params ? await Promise.resolve(context.params) : null
  const feed = String(resolved?.feed || '').trim()

  if (feed === 'static.xml') {
    return serveCachedXml(request, 86400, async () => buildUrlSetXml(getStaticEntries()))
  }

  if (feed === 'fresh.xml') {
    return serveCachedXml(request, 21600, async () => buildUrlSetXml(await getFreshEntries()))
  }

  const movieMatch = feed.match(/^movies-(\d+)\.xml$/)
  if (movieMatch) {
    const idx = Number(movieMatch[1])
    if (idx >= 1 && idx <= MOVIE_SHARDS) {
      return serveCachedXml(request, 86400, async () =>
        buildUrlSetXml(await getDiscoverShardEntries('movie', idx))
      )
    }
  }

  const tvMatch = feed.match(/^tv-(\d+)\.xml$/)
  if (tvMatch) {
    const idx = Number(tvMatch[1])
    if (idx >= 1 && idx <= TV_SHARDS) {
      return serveCachedXml(request, 86400, async () =>
        buildUrlSetXml(await getDiscoverShardEntries('tv', idx))
      )
    }
  }

  return new Response('Sitemap not found', { status: 404 })
}
