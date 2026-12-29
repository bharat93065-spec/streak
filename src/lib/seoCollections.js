const TMDB_BASE = 'https://api.themoviedb.org/3'
const SITE_URL = 'https://4movie.sbs'

export const MOVIE_COLLECTIONS = {
  hindi: {
    slug: 'hindi',
    kind: 'movie',
    label: 'Hindi & Bollywood',
    eyebrow: 'COLLECTION // HINDI & DUAL AUDIO',
    h1: 'Watch Hindi & Bollywood Movies Free',
    seoTitle: 'Watch Hindi & Bollywood Movies Free Online in HD & 4K',
    description:
      'Stream the latest Hindi, Bollywood, and Hindi-dubbed movies free online in 1080p HD & 4K on 4movie. No sign up, dual audio, instant playback.',
    intro:
      'Explore trending Bollywood blockbusters, Indian cinema hits, and Hindi-dubbed releases ready to stream free in HD and 4K with fast mirrors and subtitles.',
    keywords: ['hindi movies free', 'bollywood movies online', 'hindi dubbed movies 4k', 'watch hindi movies', '4movie hindi'],
    endpoint: 'discover/movie',
    params: { with_original_language: 'hi', sort_by: 'popularity.desc', 'vote_count.gte': '5' },
  },
  '4k': {
    slug: '4k',
    kind: 'movie',
    label: '4K Ultra HD',
    eyebrow: 'COLLECTION // ULTRA HD',
    h1: 'Watch 4K Ultra HD Movies Free Online',
    seoTitle: 'Watch 4K Ultra HD Movies Free Online – Dual Audio',
    description:
      'Stream popular 4K Ultra HD and 1080p Full HD blockbuster movies free on 4movie.sbs. Multi-server failover, subtitles, and dual-audio support.',
    intro:
      'Handpicked modern blockbusters and high-bitrate cinema releases optimized for crystal-clear HD and 4K UHD playback directly in your browser.',
    keywords: ['watch 4k movies free', '4k uhd movies online', '2160p movies stream', '4movie 4k'],
    endpoint: 'discover/movie',
    params: { sort_by: 'popularity.desc', 'vote_count.gte': '250', 'primary_release_date.gte': '2020-01-01' },
  },
  '2026': {
    slug: '2026',
    kind: 'movie',
    label: '2026 Releases',
    eyebrow: 'COLLECTION // NEW IN 2026',
    h1: 'Watch New 2026 Movies Free Online',
    seoTitle: 'New 2026 Movies – Watch Latest Releases Free Online',
    description:
      'Watch the newest 2026 movies and theatrical releases online free in HD & 4K on 4movie. Updated daily with multi-audio and subtitles.',
    intro:
      'Stay up to date with the biggest 2026 theatrical releases, trending premieres, and new digital drops streaming free with zero registration.',
    keywords: ['2026 movies free', 'new movies 2026 online', 'latest 2026 releases', 'watch 2026 movies'],
    endpoint: 'discover/movie',
    params: { primary_release_year: '2026', sort_by: 'popularity.desc' },
  },
  '2025': {
    slug: '2025',
    kind: 'movie',
    label: '2025 Hits',
    eyebrow: 'COLLECTION // 2025 ARCHIVE',
    h1: 'Watch Best 2025 Movies Free Online',
    seoTitle: 'Best 2025 Movies – Watch Free Online in HD & 4K',
    description:
      'Catch up on top-rated 2025 movies and box office hits free on 4movie. Instant HD streaming with subtitles and dual audio.',
    intro:
      'Stream the most popular and critically acclaimed feature films released in 2025 on demand with fast servers.',
    keywords: ['2025 movies free', 'best movies of 2025', 'watch 2025 films online'],
    endpoint: 'discover/movie',
    params: { primary_release_year: '2025', sort_by: 'popularity.desc', 'vote_count.gte': '20' },
  },
  action: {
    slug: 'action',
    kind: 'movie',
    label: 'Action',
    eyebrow: 'GENRE // ACTION & ADVENTURE',
    h1: 'Watch Action Movies Free Online',
    seoTitle: 'Watch Action & Adventure Movies Free Online in HD',
    description:
      'Stream high-octane action, martial arts, and superhero movies free online in HD & 4K on 4movie. Zero sign up required.',
    intro:
      'Non-stop adrenaline: stream trending action blockbusters, martial arts classics, heist thrillers, and adventure franchises in HD.',
    keywords: ['action movies free', 'watch action movies online', 'superhero movies hd'],
    endpoint: 'discover/movie',
    params: { with_genres: '28', sort_by: 'popularity.desc', 'vote_count.gte': '50' },
  },
  horror: {
    slug: 'horror',
    kind: 'movie',
    label: 'Horror',
    eyebrow: 'GENRE // HORROR & PARANORMAL',
    h1: 'Watch Horror Movies Free Online',
    seoTitle: 'Watch Horror & Scary Movies Free Online in HD',
    description:
      'Watch spine-chilling horror, slasher, and supernatural thriller movies free online in Full HD on 4movie.',
    intro:
      'From supernatural hauntings to psychological slashers, stream the scariest trending horror films free with subtitles.',
    keywords: ['horror movies free', 'watch scary movies online', 'supernatural movies hd'],
    endpoint: 'discover/movie',
    params: { with_genres: '27', sort_by: 'popularity.desc', 'vote_count.gte': '30' },
  },
  comedy: {
    slug: 'comedy',
    kind: 'movie',
    label: 'Comedy',
    eyebrow: 'GENRE // COMEDY',
    h1: 'Watch Comedy Movies Free Online',
    seoTitle: 'Watch Comedy Movies Free Online in HD',
    description:
      'Watch hilarious comedy films, rom-coms, and buddy comedies free online in HD on 4movie.',
    intro:
      'Laugh-out-loud hits, fan-favorite stand-out comedies, and feel-good classics ready to stream instantaneously.',
    keywords: ['comedy movies free', 'watch funny movies online', 'rom com movies hd'],
    endpoint: 'discover/movie',
    params: { with_genres: '35', sort_by: 'popularity.desc', 'vote_count.gte': '50' },
  },
  'sci-fi': {
    slug: 'sci-fi',
    kind: 'movie',
    label: 'Sci-Fi',
    eyebrow: 'GENRE // SCIENCE FICTION',
    h1: 'Watch Sci-Fi Movies Free Online',
    seoTitle: 'Watch Science Fiction Movies Free Online in HD & 4K',
    description:
      'Explore space epics, cyberpunk thrillers, and mind-bending sci-fi movies free online in HD & 4K on 4movie.',
    intro:
      'Journey across galaxies, dystopian futures, and time-bending mysteries in full HD and 4K Ultra HD.',
    keywords: ['sci fi movies free', 'science fiction films online', 'space movies 4k'],
    endpoint: 'discover/movie',
    params: { with_genres: '878', sort_by: 'popularity.desc', 'vote_count.gte': '50' },
  },
  thriller: {
    slug: 'thriller',
    kind: 'movie',
    label: 'Thriller',
    eyebrow: 'GENRE // THRILLER & SUSPENSE',
    h1: 'Watch Thriller Movies Free Online',
    seoTitle: 'Watch Crime & Suspense Thriller Movies Free Online',
    description:
      'Watch gripping mystery, crime, and psychological thriller movies free online in HD on 4movie.',
    intro:
      'Edge-of-your-seat detective mysteries, psychological twists, and crime sagas streaming free on demand.',
    keywords: ['thriller movies free', 'suspense movies online', 'crime movies hd'],
    endpoint: 'discover/movie',
    params: { with_genres: '53', sort_by: 'popularity.desc', 'vote_count.gte': '50' },
  },
  romance: {
    slug: 'romance',
    kind: 'movie',
    label: 'Romance',
    eyebrow: 'GENRE // ROMANCE',
    h1: 'Watch Romance Movies Free Online',
    seoTitle: 'Watch Romance & Love Story Movies Free Online in HD',
    description:
      'Stream heartwarming romantic dramas and love stories free online in HD on 4movie.',
    intro:
      'Timeless love stories, modern romantic comedies, and emotional dramas available free in HD with subtitles.',
    keywords: ['romance movies free', 'love story movies online', 'romantic dramas hd'],
    endpoint: 'discover/movie',
    params: { with_genres: '10749', sort_by: 'popularity.desc', 'vote_count.gte': '40' },
  },
  animation: {
    slug: 'animation',
    kind: 'movie',
    label: 'Animation',
    eyebrow: 'GENRE // ANIMATED FILMS',
    h1: 'Watch Animated Movies Free Online',
    seoTitle: 'Watch Animated & Family Movies Free Online in HD',
    description:
      'Stream popular animated feature films, anime movies, and family favorites free online in HD on 4movie.',
    intro:
      'Award-winning animated cinema, anime feature films, and family adventures streaming free for every age.',
    keywords: ['animated movies free', 'cartoon movies online', 'anime films hd'],
    endpoint: 'discover/movie',
    params: { with_genres: '16', sort_by: 'popularity.desc', 'vote_count.gte': '40' },
  },
  'top-rated': {
    slug: 'top-rated',
    kind: 'movie',
    label: 'Top Rated',
    eyebrow: 'CURATED // ALL-TIME CLASSICS',
    h1: 'Top Rated Movies of All Time',
    seoTitle: 'Top Rated Movies of All Time – Watch Free Online in HD',
    description:
      'Watch the highest-rated and IMDb/TMDB-acclaimed movies of all time free online in HD & 4K on 4movie.',
    intro:
      'Critically acclaimed masterpieces and highest-rated audience favorites ready for instant HD & 4K playback.',
    keywords: ['top rated movies', 'best movies of all time free', 'highest rated films online'],
    endpoint: 'movie/top_rated',
    params: {},
  },
}

export const SHOW_COLLECTIONS = {
  kdrama: {
    slug: 'kdrama',
    kind: 'tv',
    label: 'K-Drama',
    eyebrow: 'COLLECTION // KOREAN DRAMAS',
    h1: 'Watch Korean Dramas (K-Drama) Free Online',
    seoTitle: 'Watch K-Drama & Korean Series Free Online with Subtitles',
    description:
      'Stream trending Korean dramas (K-Drama), thrillers, and romance series free online in HD with English subtitles on 4movie.',
    intro:
      'Binge the latest South Korean dramas, Netflix K-hits, romantic comedies, and revenge thrillers free in HD with subtitles.',
    keywords: ['kdrama free online', 'watch korean dramas free', 'k drama english sub hd'],
    endpoint: 'discover/tv',
    params: { with_original_language: 'ko', sort_by: 'popularity.desc' },
  },
  anime: {
    slug: 'anime',
    kind: 'tv',
    label: 'Anime',
    eyebrow: 'COLLECTION // JAPANESE ANIME',
    h1: 'Watch Anime Series Free Online',
    seoTitle: 'Watch Anime Series Free Online in HD – Sub & Dub',
    description:
      'Stream popular shonen, seinen, and seasonal anime series free online in 1080p HD with subtitles on 4movie.',
    intro:
      'Stream trending Japanese anime series, ongoing seasonal episodes, and iconic shonen classics free in crisp HD.',
    keywords: ['watch anime free', 'anime series online hd', 'anime sub dub free'],
    endpoint: 'discover/tv',
    params: { with_genres: '16', with_original_language: 'ja', sort_by: 'popularity.desc' },
  },
  hindi: {
    slug: 'hindi',
    kind: 'tv',
    label: 'Hindi Web Series',
    eyebrow: 'COLLECTION // INDIAN & HINDI SERIES',
    h1: 'Watch Hindi Web Series & Shows Free',
    seoTitle: 'Watch Hindi Web Series & Indian TV Shows Free Online',
    description:
      'Stream popular Hindi web series, Indian crime thrillers, and trending shows free online in HD on 4movie.',
    intro:
      'Binge popular Indian web series, Hindi crime dramas, and trending originals free without any subscription.',
    keywords: ['hindi web series free', 'indian tv shows online', 'watch hindi series hd'],
    endpoint: 'discover/tv',
    params: { with_original_language: 'hi', sort_by: 'popularity.desc' },
  },
  '2026': {
    slug: '2026',
    kind: 'tv',
    label: '2026 Series',
    eyebrow: 'COLLECTION // NEW IN 2026',
    h1: 'Watch New 2026 TV Shows Free Online',
    seoTitle: 'New 2026 TV Shows & Web Series – Watch Free Online',
    description:
      'Discover and stream brand-new 2026 television series and season premieres free online in HD on 4movie.',
    intro:
      'Fresh 2026 series premieres, new seasons, and trending episodic drops updated daily with fast playback.',
    keywords: ['2026 tv shows free', 'new web series 2026', 'watch new shows online'],
    endpoint: 'discover/tv',
    params: { first_air_date_year: '2026', sort_by: 'popularity.desc' },
  },
  action: {
    slug: 'action',
    kind: 'tv',
    label: 'Action Series',
    eyebrow: 'GENRE // ACTION & ADVENTURE SERIES',
    h1: 'Watch Action & Adventure Series Free',
    seoTitle: 'Watch Action & Adventure TV Shows Free Online in HD',
    description:
      'Stream explosive action, spy, and adventure TV series free online in Full HD on 4movie.',
    intro:
      'High-stakes espionage, superhero universes, and epic adventure series streaming every season free.',
    keywords: ['action tv shows free', 'adventure series online', 'spy shows hd'],
    endpoint: 'discover/tv',
    params: { with_genres: '10759', sort_by: 'popularity.desc', 'vote_count.gte': '20' },
  },
  crime: {
    slug: 'crime',
    kind: 'tv',
    label: 'Crime & Mystery',
    eyebrow: 'GENRE // CRIME & MYSTERY',
    h1: 'Watch Crime & Mystery TV Shows Free',
    seoTitle: 'Watch Crime, Detective & Mystery Series Free Online',
    description:
      'Watch binge-worthy crime dramas, detective mysteries, and cartel thrillers free online in HD on 4movie.',
    intro:
      'Dive into gripping detective investigations, cartel dramas, and classic crime series free on demand.',
    keywords: ['crime tv shows free', 'detective series online', 'mystery shows hd'],
    endpoint: 'discover/tv',
    params: { with_genres: '80', sort_by: 'popularity.desc', 'vote_count.gte': '20' },
  },
  'sci-fi': {
    slug: 'sci-fi',
    kind: 'tv',
    label: 'Sci-Fi & Fantasy',
    eyebrow: 'GENRE // SCI-FI & FANTASY SERIES',
    h1: 'Watch Sci-Fi & Fantasy Series Free',
    seoTitle: 'Watch Sci-Fi & Fantasy TV Shows Free Online in HD',
    description:
      'Stream epic fantasy sagas, dystopian sci-fi, and superhero shows free online in HD on 4movie.',
    intro:
      'Step into sprawling fantasy kingdoms, futuristic worlds, and supernatural mysteries streaming free.',
    keywords: ['sci fi tv shows free', 'fantasy series online', 'supernatural shows hd'],
    endpoint: 'discover/tv',
    params: { with_genres: '10765', sort_by: 'popularity.desc', 'vote_count.gte': '20' },
  },
  comedy: {
    slug: 'comedy',
    kind: 'tv',
    label: 'Comedy & Sitcoms',
    eyebrow: 'GENRE // COMEDY SERIES',
    h1: 'Watch Comedy Series & Sitcoms Free',
    seoTitle: 'Watch Comedy TV Shows & Sitcoms Free Online in HD',
    description:
      'Binge classic sitcoms, workplace comedies, and laugh-out-loud TV series free online on 4movie.',
    intro:
      'Classic multi-season sitcoms, mockumentaries, and new comedy series ready to stream every episode free.',
    keywords: ['comedy tv shows free', 'sitcoms online free', 'funny series hd'],
    endpoint: 'discover/tv',
    params: { with_genres: '35', sort_by: 'popularity.desc', 'vote_count.gte': '20' },
  },
  'top-rated': {
    slug: 'top-rated',
    kind: 'tv',
    label: 'Top Rated',
    eyebrow: 'CURATED // ALL-TIME BEST SERIES',
    h1: 'Top Rated TV Shows of All Time',
    seoTitle: 'Top Rated TV Shows of All Time – Watch Free Online',
    description:
      'Stream the highest-rated television series and prestige dramas of all time free online in HD on 4movie.',
    intro:
      'The most acclaimed drama, thriller, anime, and comedy series ever aired — stream every season free.',
    keywords: ['top rated tv shows', 'best tv series of all time', 'highest rated shows free'],
    endpoint: 'tv/top_rated',
    params: {},
  },
}

export function getCollectionConfig(kind, slug) {
  const cleanSlug = String(slug || '').toLowerCase().trim()
  const map = kind === 'tv' ? SHOW_COLLECTIONS : MOVIE_COLLECTIONS
  return map[cleanSlug] || null
}

export function getSiblingCollections(kind) {
  const map = kind === 'tv' ? SHOW_COLLECTIONS : MOVIE_COLLECTIONS
  return Object.values(map).map((c) => ({
    slug: c.slug,
    label: c.label,
    href: `/${kind === 'tv' ? 'shows' : 'movies'}/${c.slug}`,
  }))
}

export function getAllCollectionPaths() {
  return [
    ...Object.keys(MOVIE_COLLECTIONS).map((slug) => `/movies/${slug}`),
    ...Object.keys(SHOW_COLLECTIONS).map((slug) => `/shows/${slug}`),
  ]
}

async function fetchTmdbCollectionPage(endpoint, params, page) {
  const apiKey = process.env.TMDB_API_KEY
  if (!apiKey) return null
  try {
    const qs = new URLSearchParams()
    qs.set('include_adult', 'false')
    qs.set('page', String(page))
    for (const [k, v] of Object.entries(params || {})) {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v))
    }
    qs.sort()

    const cleanEndpoint = endpoint.replace(/^\/+/, '')
    const cache = typeof caches !== 'undefined' ? caches.default : null
    const cacheKey = cache
      ? new Request(`https://4movie.sbs/__ssr_collection/${cleanEndpoint}?${qs.toString()}`, { method: 'GET' })
      : null

    if (cache && cacheKey) {
      try {
        const hit = await cache.match(cacheKey)
        if (hit) return await hit.json()
      } catch {}
    }

    const url = new URL(`${TMDB_BASE}/${cleanEndpoint}`)
    url.searchParams.set('api_key', apiKey)
    url.searchParams.set('include_adult', 'false')
    url.searchParams.set('page', String(page))
    for (const [k, v] of Object.entries(params || {})) {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v))
    }

    const res = await fetch(url.href, {
      headers: { Accept: 'application/json', 'User-Agent': '4movie-ssr-collection/1.0' },
      signal: AbortSignal.timeout(4500),
    })
    if (!res.ok) return null
    const data = await res.json()

    if (cache && cacheKey && data && Array.isArray(data.results)) {
      try {
        await cache.put(
          cacheKey,
          new Response(JSON.stringify(data), {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              'Cache-Control': 'public, max-age=21600',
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

export async function fetchCollectionSSR(collection) {
  if (!collection) return { cards: [], totalResults: 0, totalPages: 1 }

  const [p1, p2] = await Promise.all([
    fetchTmdbCollectionPage(collection.endpoint, collection.params, 1),
    fetchTmdbCollectionPage(collection.endpoint, collection.params, 2),
  ])

  const seen = new Set()
  const cards = []
  for (const data of [p1, p2]) {
    for (const r of data?.results || []) {
      if (!r || !r.id || r.adult || (!r.poster_path && !r.backdrop_path)) continue
      if (seen.has(r.id)) continue
      seen.add(r.id)
      cards.push({
        id: r.id,
        img: r.poster_path || r.backdrop_path,
        title: r.title || r.name || '',
        vote: r.vote_average ?? null,
        releaseDate: r.release_date || r.first_air_date || '',
        show: collection.kind === 'tv' ? 'true' : 'false',
      })
    }
  }

  return {
    cards,
    totalResults: Number(p1?.total_results || cards.length),
    totalPages: Number(p1?.total_pages || 1),
  }
}

export function buildCollectionMetadata(collection) {
  if (!collection) return { title: 'Collection' }
  const segment = collection.kind === 'tv' ? 'shows' : 'movies'
  const canonical = `/${segment}/${collection.slug}`
  return {
    title: collection.seoTitle,
    description: collection.description,
    keywords: [...collection.keywords, '4movie', '4movie.sbs'],
    alternates: { canonical: `${SITE_URL}${canonical}` },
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
      title: `${collection.seoTitle} | 4movie`,
      description: collection.description,
      url: `${SITE_URL}${canonical}`,
      siteName: '4movie',
      images: [{ url: `${SITE_URL}/icon-512.png`, width: 512, height: 512 }],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${collection.seoTitle} | 4movie`,
      description: collection.description,
      images: [`${SITE_URL}/icon-512.png`],
    },
  }
}

export function buildCollectionJsonLd(collection, cards = []) {
  if (!collection) return null
  const isTv = collection.kind === 'tv'
  const segment = isTv ? 'shows' : 'movies'
  const pageUrl = `${SITE_URL}/${segment}/${collection.slug}`

  const collectionEntity = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: collection.h1,
    description: collection.description,
    url: pageUrl,
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: cards.length,
      itemListElement: cards.slice(0, 20).map((c, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        url: `${SITE_URL}/${isTv ? 'tv' : 'movie'}/${c.id}`,
        name: c.title,
      })),
    },
  }

  const breadcrumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
      {
        '@type': 'ListItem',
        position: 2,
        name: isTv ? 'TV Shows' : 'Movies',
        item: `${SITE_URL}/${segment}`,
      },
      { '@type': 'ListItem', position: 3, name: collection.label, item: pageUrl },
    ],
  }

  return [collectionEntity, breadcrumbs]
}
