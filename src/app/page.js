import HomeClient from './HomeClient'

export const metadata = {
  title: '4movie – Watch Movies & Shows Free',
  description:
    'Watch the latest movies and TV shows free on 4movie. Browse trending titles, top rated movies and shows. No sign up, unlimited streaming.',
  alternates: { canonical: 'https://4movie.sbs/' },
  openGraph: {
    title: '4movie – Watch Movies & Shows Free',
    description:
      'Watch the latest movies and TV shows free on 4movie. Browse trending titles, top rated movies and shows. No sign up, unlimited streaming.',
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
          <a href="/shows/kdrama">Korean Dramas (K-Drama)</a>
          <a href="/shows/anime">Anime Series</a>
          <a href="/shows/hindi">Hindi Web Series</a>
          <a href="/browse?type=movie&sort=vote_average.desc">Top Rated Movies</a>
          <a href="/browse?type=tv&sort=vote_average.desc">Top Rated Shows</a>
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
              alternateName: ['4movie.sbs', '4Movie'],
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
          ]),
        }}
      />
      <HomeClient />
    </>
  )
}
