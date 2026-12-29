import HomeClient from './HomeClient'

export const metadata = {
  title: '4movie (4movie.sbs) – Watch Movies & TV Shows Free',
  description:
    'Official 4movie (4movie.sbs) — watch trending movies, TV shows, anime, and 4K UHD releases free in HD. No sign up required, multi-audio & subtitles.',
  keywords:
    '4movie, 4movie.sbs, 4movie official, 4movie working link, 4movie.in, watch movies free, tv shows, anime, 4k movies',
  alternates: { canonical: 'https://4movie.sbs/' },
  openGraph: {
    title: '4movie (4movie.sbs) – Watch Movies & TV Shows Free',
    description:
      'Official 4movie (4movie.sbs) — watch trending movies, TV shows, anime, and 4K UHD releases free in HD. No sign up required, multi-audio & subtitles.',
    url: 'https://4movie.sbs/',
    siteName: '4movie',
    images: [{ url: 'https://4movie.sbs/icon-512.png', width: 512, height: 512 }],
  },
}

const SEO_STYLE = {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
}

export default function Page() {
  return (
    <>
      {/* Kick off critical API calls during HTML parse so
          data is in flight before the client bundle executes */}
      <link rel="preload" as="fetch" crossOrigin="anonymous" href="https://4movie-api.pages.dev/api/tmdb/movie/now_playing" />
      <link rel="preload" as="fetch" crossOrigin="anonymous" href="https://4movie-api.pages.dev/api/tmdb/trending/all/week" />
      <link rel="preload" as="fetch" crossOrigin="anonymous" href="https://4movie-api.pages.dev/api/tmdb/trending/all/day" />
      <link rel="preload" as="fetch" crossOrigin="anonymous" href="https://4movie-api.pages.dev/api/tmdb/movie/top_rated" />
      <link rel="preload" as="fetch" crossOrigin="anonymous" href="https://4movie-api.pages.dev/api/tmdb/trending/tv/week" />
      <link rel="preload" as="fetch" crossOrigin="anonymous" href="https://4movie-api.pages.dev/api/tmdb/tv/top_rated" />
      {/* Server-rendered SEO shell: crawlers see brand + content even before client JS hydrates */}
      <div style={SEO_STYLE}>
        <h1>4movie – Watch Movies &amp; TV Shows Free</h1>
        <p>
          4movie (4movie.sbs) lets you watch the latest movies and TV shows
          free. Browse trending titles, top rated movies, popular series,
          action, comedy, sci-fi, crime, animation and documentaries. No
          sign up, unlimited streaming.
        </p>
        <nav>
          <a href="/browse?type=movie">Movies</a>
          <a href="/browse?type=tv">TV Shows</a>
          <a href="/movies/hindi">Hindi &amp; Bollywood Movies</a>
          <a href="/movies/4k">4K Ultra HD Movies</a>
          <a href="/movies/2026">New 2026 Movies</a>
          <a href="/movies/top-rated">Top Rated Movies</a>
          <a href="/movies/action">Action Movies</a>
          <a href="/movies/sci-fi">Sci-Fi Movies</a>
          <a href="/movies/horror">Horror Movies</a>
          <a href="/movies/thriller">Thriller Movies</a>
          <a href="/shows/kdrama">Korean Dramas (K-Drama)</a>
          <a href="/shows/anime">Anime Series</a>
          <a href="/shows/hindi">Hindi Web Series</a>
          <a href="/shows/2026">New 2026 TV Shows</a>
          <a href="/shows/top-rated">Top Rated TV Shows</a>
          <a href="/shows/crime">Crime TV Shows</a>
        </nav>
      </div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([
            {
              '@context': 'https://schema.org',
              '@type': 'WebSite',
              name: '4movie',
              alternateName: ['4movie.sbs', '4Movie', '4movie Official', '4movie.in'],
              url: 'https://4movie.sbs/',
              potentialAction: {
                '@type': 'SearchAction',
                target: 'https://4movie.sbs/browse?q={query}',
                'query-input': 'required name=query',
              },
            },
            {
              '@context': 'https://schema.org',
              '@type': 'Organization',
              name: '4movie',
              url: 'https://4movie.sbs/',
              logo: 'https://4movie.sbs/icon-512.png',
              sameAs: [
                'https://t.me/fourmovie_update',
                'https://t.me/fourmoviesearch_bot',
                'https://discord.gg/Q8VuMF5xKk',
              ],
            },
            {
              '@context': 'https://schema.org',
              '@type': 'FAQPage',
              mainEntity: [
                {
                  '@type': 'Question',
                  name: 'What is the official 4movie domain?',
                  acceptedAnswer: {
                    '@type': 'Answer',
                    text: 'The official 4movie domain is https://4movie.sbs (formerly 4movie.in, which redirects permanently to 4movie.sbs). Official updates are posted at t.me/fourmovie_update.',
                  },
                },
                {
                  '@type': 'Question',
                  name: 'Does 4movie require sign up?',
                  acceptedAnswer: {
                    '@type': 'Answer',
                    text: 'No. 4movie (4movie.sbs) lets you stream movies, TV shows, and anime in HD and 4K with subtitles and multi-audio without creating an account.',
                  },
                },
              ],
            },
          ]),
        }}
      />
      <HomeClient />
    </>
  )
}
