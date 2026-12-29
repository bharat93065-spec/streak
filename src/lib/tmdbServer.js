import { cache } from 'react'

const TMDB_BASE = 'https://api.themoviedb.org/3'
const IMG_W1280 = 'https://image.tmdb.org/t/p/w1280'
const IMG_W500 = 'https://image.tmdb.org/t/p/w500'
const IMG_W185 = 'https://image.tmdb.org/t/p/w185'
const SITE_URL = 'https://4movie.sbs'

function trimPosterList(results, limit = 20) {
  return (results || [])
    .filter((r) => r && r.poster_path && !r.adult)
    .slice(0, limit)
    .map((r) => ({
      img: r.poster_path,
      id: r.id,
      title: r.title || r.name || '',
      releaseDate: r.release_date || r.first_air_date || '',
    }))
}

async function fetchTmdbJson(path, params = {}, timeoutMs = 2800) {
  const apiKey = process.env.TMDB_API_KEY
  if (!apiKey) return null
  try {
    const cleanPath = path.replace(/^\/+/, '')
    const publicQs = new URLSearchParams()
    publicQs.set('include_adult', 'false')
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') {
        publicQs.set(k, String(v))
      }
    }
    publicQs.sort()

    const cache = typeof caches !== 'undefined' ? caches.default : null
    const cacheKey = cache
      ? new Request(`https://4movie.sbs/__ssr_tmdb/${cleanPath}?${publicQs.toString()}`, { method: 'GET' })
      : null

    if (cache && cacheKey) {
      try {
        const hit = await cache.match(cacheKey)
        if (hit) {
          return await hit.json()
        }
      } catch {}
    }

    const url = new URL(`${TMDB_BASE}/${cleanPath}`)
    url.searchParams.set('api_key', apiKey)
    url.searchParams.set('include_adult', 'false')
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') {
        url.searchParams.set(k, String(v))
      }
    }
    const res = await fetch(url.href, {
      headers: { Accept: 'application/json', 'User-Agent': '4movie-ssr/1.0' },
      cf: { cacheTtl: 86400, cacheEverything: true },
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!res.ok) return null
    const data = await res.json()

    if (cache && cacheKey && data && !data.adult) {
      try {
        await cache.put(
          cacheKey,
          new Response(JSON.stringify(data), {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              'Cache-Control': 'public, max-age=86400',
            },
          })
        )
      } catch {}
    }

    return data
  } catch {
    return null
  }
}

/**
 * Fetch and trim movie or TV title details on the Edge server so SSR HTML,
 * OpenGraph metadata, and JSON-LD structured data are populated on first byte.
 */
export const fetchTitleSSR = cache(async (kind, rawId) => {
  const id = String(rawId || '').replace(/[^0-9]/g, '')
  if (!id || (kind !== 'movie' && kind !== 'tv')) return null

  const mainPromise = fetchTmdbJson(`${kind}/${id}`, {
    append_to_response: 'recommendations,similar,credits,images',
    include_image_language: 'en,null',
  })
  const s1Promise = kind === 'tv' ? fetchTmdbJson(`tv/${id}/season/1`) : Promise.resolve(null)

  const [raw, s1] = await Promise.all([mainPromise, s1Promise])
  if (!raw || !raw.id || raw.adult) return null

  const { recommendations, similar, credits, images, ...info } = raw
  const logos = images?.logos || []
  const bestLogo = logos.find((l) => l.iso_639_1 === 'en') || logos[0] || null

  const cast = (credits?.cast || [])
    .filter((c) => c && c.profile_path)
    .slice(0, 16)
    .map((c) => ({
      id: c.id,
      name: c.name,
      character: c.character || '',
      profile_path: c.profile_path,
    }))

  const directors = (credits?.crew || [])
    .filter((c) => c && (c.job === 'Director' || c.department === 'Directing'))
    .slice(0, 3)
    .map((c) => c.name)

  const episodes =
    kind === 'tv' && Array.isArray(s1?.episodes)
      ? s1.episodes.map((ep) => ({
          n: ep.episode_number,
          title: ep.name || `Episode ${ep.episode_number}`,
          runtime: ep.runtime || null,
          vote: ep.vote_average ?? null,
          still: ep.still_path || null,
        }))
      : []

  return {
    kind,
    id,
    info,
    recom: trimPosterList(recommendations?.results),
    similar: trimPosterList(similar?.results),
    cast,
    directors,
    logo: bestLogo?.file_path || null,
    episodes,
  }
})

export function buildTitleMetadata({ kind, id, ssrData }) {
  const isTv = kind === 'tv'
  const fallbackTitle = isTv ? 'TV Show' : 'Movie'
  const cleanId = String(id || '').replace(/[^0-9]/g, '')
  const info = ssrData?.info
  if (!info) {
    return {
      title: fallbackTitle,
      alternates: { canonical: `/${kind}/${cleanId}` },
    }
  }

  const name = info.title || info.name || fallbackTitle
  const year = String(info.release_date || info.first_air_date || '').slice(0, 4)
  const genreNames = (info.genres || []).map((g) => g.name).filter(Boolean)
  const rawOverview = String(info.overview || '').trim()
  const title = `Watch ${name}${year ? ` (${year})` : ''} Free Online`

  const prefix = `Watch ${name}${year ? ` (${year})` : ''} free online in 4K & HD on 4movie.`
  const description = (rawOverview ? `${prefix} ${rawOverview}` : `${prefix} Multi-audio & subtitles, no sign up required.`).slice(0, 160)

  const images = [info.backdrop_path, info.poster_path]
    .filter(Boolean)
    .map((p) => `${IMG_W1280}${p}`)

  const keywords = [
    name,
    year ? `${name} ${year}` : null,
    `watch ${name} free`,
    `${name} online`,
    `${name} 4k`,
    `${name} hindi dubbed`,
    ...genreNames.slice(0, 5),
    '4movie',
    '4movie.sbs',
  ].filter(Boolean)

  return {
    title,
    description,
    keywords,
    alternates: { canonical: `/${kind}/${cleanId}` },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },
    openGraph: {
      title: `${title} | 4movie`,
      description,
      url: `${SITE_URL}/${kind}/${cleanId}`,
      siteName: '4movie',
      images,
      type: isTv ? 'video.tv_show' : 'video.movie',
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} | 4movie`,
      description,
      images,
    },
  }
}

export function buildTitleJsonLd({ kind, id, ssrData }) {
  const info = ssrData?.info
  if (!info) return null

  const isTv = kind === 'tv'
  const cleanId = String(id || '').replace(/[^0-9]/g, '')
  const pageUrl = `${SITE_URL}/${kind}/${cleanId}`
  const name = info.title || info.name || ''
  const altName = info.original_title || info.original_name
  const datePublished = info.release_date || info.first_air_date || undefined
  const runtime = info.runtime || info.episode_run_time?.[0]
  const genre = (info.genres || []).map((g) => g.name).filter(Boolean)

  const mainEntity = {
    '@context': 'https://schema.org',
    '@type': isTv ? 'TVSeries' : 'Movie',
    '@id': `${pageUrl}#title`,
    url: pageUrl,
    name,
    ...(altName && altName !== name ? { alternateName: altName } : {}),
    ...(info.overview ? { description: info.overview } : {}),
    ...(info.poster_path ? { image: `${IMG_W500}${info.poster_path}` } : {}),
    ...(info.backdrop_path ? { thumbnailUrl: `${IMG_W1280}${info.backdrop_path}` } : {}),
    ...(datePublished ? { datePublished } : {}),
    ...(genre.length ? { genre } : {}),
    ...(info.original_language ? { inLanguage: info.original_language } : {}),
    ...(!isTv && runtime > 0 ? { duration: `PT${runtime}M` } : {}),
    ...(isTv && info.number_of_seasons ? { numberOfSeasons: info.number_of_seasons } : {}),
    ...(isTv && info.number_of_episodes ? { numberOfEpisodes: info.number_of_episodes } : {}),
    ...(info.vote_count > 0 && info.vote_average > 0
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: Number(info.vote_average.toFixed(1)),
            bestRating: 10,
            worstRating: 1,
            ratingCount: info.vote_count,
          },
        }
      : {}),
    ...(ssrData.cast?.length
      ? {
          actor: ssrData.cast.slice(0, 10).map((c) => ({
            '@type': 'Person',
            name: c.name,
            ...(c.profile_path ? { image: `${IMG_W185}${c.profile_path}` } : {}),
          })),
        }
      : {}),
    ...(!isTv && ssrData.directors?.length
      ? {
          director: ssrData.directors.map((d) => ({
            '@type': 'Person',
            name: d,
          })),
        }
      : {}),
    ...(isTv && info.created_by?.length
      ? {
          creator: info.created_by.slice(0, 3).map((c) => ({
            '@type': 'Person',
            name: c.name,
          })),
        }
      : {}),
    potentialAction: {
      '@type': 'WatchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${pageUrl}?play=1`,
        actionPlatform: [
          'http://schema.org/DesktopWebPlatform',
          'http://schema.org/MobileWebPlatform',
          'http://schema.org/IOSPlatform',
          'http://schema.org/AndroidPlatform',
        ],
      },
    },
  }

  const breadcrumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: `${SITE_URL}/`,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: isTv ? 'TV Shows' : 'Movies',
        item: `${SITE_URL}/${isTv ? 'shows' : 'movies'}`,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name,
        item: pageUrl,
      },
    ],
  }

  return [mainEntity, breadcrumbs]
}
