'use client'
import React, { useEffect, useState, useRef, useCallback, useMemo } from 'react'
import Link from 'next/link'
import Header from '../Components/Header'
import Footer from '../Components/Footer'
import MovieCard from '../Components/MovieCard'
import Icon from '../Components/Icon'
import { setAmbientBackdrop } from '../Components/AmbientBackdrop'

const API = '/api/tmdb'
const WIDE = 'https://image.tmdb.org/t/p/w1280'
const ORIGINAL = 'https://image.tmdb.org/t/p/original'
const LOGO = 'https://image.tmdb.org/t/p/w500'
const CACHE_KEY = '4movie_movies_cache_v2'

const GENRE_RAILS = [
  { title: 'Action & Adventure', id: 28 },
  { title: 'Sci-Fi & Fantasy', id: 878 },
  { title: 'Comedy Movies', id: 35 },
  { title: 'Horror & Suspense', id: 27 },
  { title: 'Animation & Family', id: 16 },
  { title: 'Crime & Thriller', id: 53 },
  { title: 'Drama & Mystery', id: 18 },
]

function mapCards(results) {
  return (results || [])
    .filter((r) => (r.backdrop_path || r.poster_path) && !r.adult)
    .map((r) => ({
      img: r.backdrop_path || r.poster_path,
      backdrop: r.backdrop_path,
      poster: r.poster_path,
      id: r.id,
      title: r.title || r.name || '',
      vote: r.vote_average,
      year: String(r.release_date || '').slice(0, 4),
      releaseDate: r.release_date || '',
      overview: r.overview || '',
      show: false,
    }))
}

const MovieRail = React.memo(function MovieRail({ title, href, items, ranked, skeleton }) {
  const empty = !items?.length
  if (empty && !skeleton) return null

  const rowRef = useRef(null)
  const rafRef = useRef(null)
  const [canLeft, setCanLeft] = useState(false)
  const [canRight, setCanRight] = useState(true)

  const updateScroll = useCallback(() => {
    if (rafRef.current) return
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null
      const el = rowRef.current
      if (!el) return
      const nextLeft = el.scrollLeft > 10
      const nextRight = el.scrollLeft < el.scrollWidth - el.clientWidth - 10
      setCanLeft((prev) => (prev !== nextLeft ? nextLeft : prev))
      setCanRight((prev) => (prev !== nextRight ? nextRight : prev))
    })
  }, [])

  useEffect(() => {
    updateScroll()
    const el = rowRef.current
    if (!el) return
    el.addEventListener('scroll', updateScroll, { passive: true })
    window.addEventListener('resize', updateScroll, { passive: true })
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      el.removeEventListener('scroll', updateScroll)
      window.removeEventListener('resize', updateScroll)
    }
  }, [updateScroll, items])

  const nudge = (dir) => () => {
    const row = rowRef.current
    if (row) {
      row.scrollBy({ left: dir * Math.max(340, row.clientWidth * 0.75), behavior: 'smooth' })
      setTimeout(updateScroll, 350)
    }
  }

  return (
    <section className={`homeRail ${ranked ? 'is-ranked' : ''}`}>
      <div className="homeRailHead">
        {href && !empty ? (
          <Link href={href} className="homeRailTitleLink" aria-label={`See all ${title}`}>
            <h2>{title}</h2>
            <span className="homeRailTitleArrow" aria-hidden="true">
              <Icon name="chevron-right" />
            </span>
          </Link>
        ) : (
          <h2>{title}</h2>
        )}
        <div className="homeRailActs">
          {href && !empty && (
            <Link href={href} className="homeRailMore" aria-label={`See all ${title}`}>
              See all
            </Link>
          )}
          <button
            type="button"
            className="railNudge"
            onClick={nudge(-1)}
            disabled={!canLeft}
            aria-label={`Scroll ${title} left`}
          >
            <Icon name="chevron-left" />
          </button>
          <button
            type="button"
            className="railNudge"
            onClick={nudge(1)}
            disabled={!canRight}
            aria-label={`Scroll ${title} right`}
          >
            <span className="railNudgeFlip">
              <Icon name="chevron-left" />
            </span>
          </button>
        </div>
      </div>
      <div className="homeRailBody">
        {canLeft && (
          <button
            type="button"
            className="railFloatingNudge railFloatingLeft"
            onClick={nudge(-1)}
            aria-label={`Scroll ${title} left`}
          >
            <Icon name="chevron-left" />
          </button>
        )}
        {canRight && (
          <button
            type="button"
            className="railFloatingNudge railFloatingRight"
            onClick={nudge(1)}
            aria-label={`Scroll ${title} right`}
          >
            <Icon name="chevron-right" />
          </button>
        )}
        <div className="trendingScroll" ref={rowRef}>
          {empty
            ? Array.from({ length: 6 }).map((_, i) => (
                <span key={i} className="movieCard is-skel is-landscape" aria-hidden="true" />
              ))
            : items.map((m, i) => (
                <MovieCard
                  key={m.id}
                  img={m.backdrop || m.img}
                  id={m.id}
                  show="false"
                  rank={ranked ? i + 1 : undefined}
                  title={m.title}
                  vote={m.vote}
                  releaseDate={m.releaseDate}
                  landscape
                  priority={i < 4}
                />
              ))}
        </div>
      </div>
    </section>
  )
})

export default function Movies() {
  const [featured, setFeatured] = useState([])
  const [activeIdx, setActiveIdx] = useState(0)
  const [isHovered, setIsHovered] = useState(false)
  const [trending, setTrending] = useState([])
  const [top10, setTop10] = useState([])
  const [popular, setPopular] = useState([])
  const [nowPlaying, setNowPlaying] = useState([])
  const [topRated, setTopRated] = useState([])
  const [genres, setGenres] = useState([])

  // Hydrate from cache if available for instant paint
  useEffect(() => {
    document.title = 'Movies – 4movie'
    try {
      const cached = sessionStorage.getItem(CACHE_KEY)
      if (cached) {
        const parsed = JSON.parse(cached)
        if (parsed?.featured?.length) setFeatured(parsed.featured)
        if (parsed?.trending?.length) setTrending(parsed.trending)
        if (parsed?.top10?.length) setTop10(parsed.top10)
        if (parsed?.popular?.length) setPopular(parsed.popular)
        if (parsed?.nowPlaying?.length) setNowPlaying(parsed.nowPlaying)
        if (parsed?.topRated?.length) setTopRated(parsed.topRated)
        if (parsed?.genres?.length) setGenres(parsed.genres)
      }
    } catch {}
  }, [])

  // Primary data fetch
  useEffect(() => {
    let cancelled = false
    const get = (url) => fetch(url).then((r) => r.json()).catch(() => null)

    async function loadData() {
      try {
        const [trendingData, nowPlayingData, topRatedData, popularData] = await Promise.all([
          get(`${API}/trending/movie/week`),
          get(`${API}/movie/now_playing`),
          get(`${API}/movie/top_rated`),
          get(`${API}/movie/popular`),
        ])
        if (cancelled) return

        const trendingResults = trendingData?.results || []
        const trendingCards = mapCards(trendingResults)
        const nowPlayingCards = mapCards(nowPlayingData?.results)
        const topRatedCards = mapCards(topRatedData?.results)
        const popularCards = mapCards(popularData?.results)
        const top10Cards = trendingCards.slice(0, 10)

        setTrending(trendingCards)
        setTop10(top10Cards)
        setNowPlaying(nowPlayingCards)
        setTopRated(topRatedCards)
        setPopular(popularCards)

        // Select top 5 featured movies with backdrops for carousel
        const candidates = trendingResults
          .filter((m) => m.backdrop_path && m.overview)
          .slice(0, 5)

        // Fetch logos, studio details, and country for the 5 featured movies
        const enrichedFeatured = await Promise.all(
          candidates.map(async (m, i) => {
            let logo = null
            let studio = ''
            let country = ''
            try {
              const [imgRes, detailRes] = await Promise.all([
                get(`${API}/movie/${m.id}/images?include_image_language=en,null`),
                get(`${API}/movie/${m.id}`),
              ])
              const logos = imgRes?.logos || []
              const bestLogo = logos.find((l) => l.iso_639_1 === 'en') || logos[0]
              if (bestLogo) logo = bestLogo.file_path

              if (detailRes) {
                const prod = detailRes.production_companies?.[0]?.name
                if (prod) studio = prod.toUpperCase()
                const c = detailRes.production_countries?.[0]?.name || detailRes.origin_country?.[0]
                if (c) country = c === 'United States of America' ? 'United States' : c
              }
            } catch {}

            return {
              id: m.id,
              title: m.title || '',
              overview: m.overview || '',
              backdrop: m.backdrop_path,
              vote: String(m.vote_average ?? '').slice(0, 3) || '7.5',
              year: String(m.release_date || '').slice(0, 4) || '2026',
              studio,
              country: country || 'United States',
              logo,
              rank: i + 1,
            }
          })
        )

        if (cancelled) return
        if (enrichedFeatured.length > 0) {
          setFeatured(enrichedFeatured)
        }

        // Fetch initial genre rails in parallel
        const genrePromises = GENRE_RAILS.slice(0, 4).map(async (g) => {
          const res = await get(`${API}/discover/movie?with_genres=${g.id}&sort_by=popularity.desc`)
          return {
            title: g.title,
            href: `/browse?type=movie&genres=${g.id}`,
            items: mapCards(res?.results),
          }
        })
        const loadedGenres = await Promise.all(genrePromises)
        if (cancelled) return
        setGenres(loadedGenres)

        // Cache state in sessionStorage
        try {
          sessionStorage.setItem(
            CACHE_KEY,
            JSON.stringify({
              featured: enrichedFeatured,
              trending: trendingCards.slice(0, 20),
              top10: top10Cards,
              popular: popularCards.slice(0, 20),
              nowPlaying: nowPlayingCards.slice(0, 20),
              topRated: topRatedCards.slice(0, 20),
              genres: loadedGenres,
            })
          )
        } catch {}

        // Fetch remaining genre rails in background
        const remainingPromises = GENRE_RAILS.slice(4).map(async (g) => {
          const res = await get(`${API}/discover/movie?with_genres=${g.id}&sort_by=popularity.desc`)
          return {
            title: g.title,
            href: `/browse?type=movie&genres=${g.id}`,
            items: mapCards(res?.results),
          }
        })
        const remainingGenres = await Promise.all(remainingPromises)
        if (!cancelled) {
          setGenres((prev) => [...prev, ...remainingGenres])
        }
      } catch (err) {
        console.error('Movies view error:', err)
      }
    }

    loadData()
    return () => {
      cancelled = true
    }
  }, [])

  // Auto-advance carousel every 6.5 seconds when not hovering
  useEffect(() => {
    if (featured.length <= 1 || isHovered) return
    const timer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % featured.length)
    }, 6500)
    return () => clearInterval(timer)
  }, [featured.length, isHovered])

  const currentMovie = featured[activeIdx] || featured[0]

  // Preload backdrop image for smooth presentation
  useEffect(() => {
    if (!currentMovie?.backdrop) return
    setAmbientBackdrop(currentMovie.backdrop)
    const link = document.createElement('link')
    link.rel = 'preload'
    link.as = 'image'
    link.href = `${ORIGINAL}${currentMovie.backdrop}`
    link.fetchPriority = 'high'
    document.head.appendChild(link)
    return () => {
      link.remove()
    }
  }, [currentMovie?.backdrop])

  return (
    <>
      <Header />
      <main className="moviesPage">
        {currentMovie ? (
          <section
            className="moviesHero"
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
          >
            {/* Background Image with smooth transition */}
            <div
              className="moviesHeroBg"
              style={{
                backgroundImage: `url(${ORIGINAL}${currentMovie.backdrop})`,
              }}
            />

            {/* Gradient Scrims matching target design */}
            <div className="moviesHeroScrimTop" aria-hidden="true" />
            <div className="moviesHeroScrimSide" aria-hidden="true" />
            <div className="moviesHeroScrimBottom" aria-hidden="true" />

            <div className="moviesHeroInner">
              {/* Left Column: Studio, Logo/Title, Meta, Overview, Action Buttons */}
              <div className="moviesHeroCopy">
                {currentMovie.studio && (
                  <span className="moviesHeroStudio">{currentMovie.studio}</span>
                )}

                {currentMovie.logo ? (
                  <img
                    className="moviesHeroLogo"
                    src={`${LOGO}${currentMovie.logo}`}
                    alt={currentMovie.title}
                    fetchPriority="high"
                    decoding="async"
                  />
                ) : (
                  <h1 className="moviesHeroTitleFallback">{currentMovie.title}</h1>
                )}

                <div className="moviesHeroMeta">
                  <span className="moviesHeroStar">
                    <Icon name="star" /> {currentMovie.vote}
                  </span>
                  <span>{currentMovie.year}</span>
                  <span className="moviesHeroType">Movie</span>
                  <span>{currentMovie.country}</span>
                </div>

                <p className="moviesHeroOverview">{currentMovie.overview}</p>

                <div className="moviesHeroActs">
                  <Link href={`/movie/${currentMovie.id}?play=1`} className="moviesBtnPlay">
                    <Icon name="play" />
                    <span>Play</span>
                  </Link>
                  <Link href={`/movie/${currentMovie.id}`} className="moviesBtnInfo">
                    <Icon name="info" />
                    <span>More info</span>
                  </Link>
                </div>
              </div>

              {/* Right Column: TOP 10 rank badge & Carousel Dots */}
              <div className="moviesHeroRight">
                <div className="moviesHeroRankBadge">
                  <span className="rankPill">TOP 10</span>
                  <span className="rankText">#{currentMovie.rank} in movies</span>
                </div>

                {featured.length > 1 && (
                  <div className="moviesHeroDots" role="tablist" aria-label="Featured movies">
                    {featured.map((_, i) => (
                      <button
                        key={i}
                        type="button"
                        role="tab"
                        aria-selected={i === activeIdx}
                        aria-label={`Slide ${i + 1}`}
                        className={`moviesHeroDot ${i === activeIdx ? 'is-active' : ''}`}
                        onClick={() => setActiveIdx(i)}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        ) : (
          <section className="moviesHero is-skel">
            <div className="moviesHeroScrimSide" />
            <div className="moviesHeroScrimBottom" />
            <div className="moviesHeroInner">
              <div className="moviesHeroCopy">
                <div className="heroSkelTitle" />
                <div className="heroSkelMeta" />
              </div>
            </div>
          </section>
        )}

        {/* Rails Below Hero: Trending movies is directly below Hero as in screenshot! */}
        <MovieRail
          title="Trending movies"
          href="/browse?type=movie&sort=popularity.desc"
          items={trending}
          skeleton
        />

        <MovieRail
          title="Top 10 Movies"
          href="/browse?type=movie&sort=popularity.desc"
          items={top10}
          ranked
          skeleton
        />

        <MovieRail
          title="Popular movies"
          href="/browse?type=movie&sort=popularity.desc"
          items={popular}
          skeleton
        />

        <MovieRail
          title="Now playing in theaters"
          href="/browse?type=movie&sort=release_date.desc"
          items={nowPlaying}
          skeleton
        />

        <MovieRail
          title="Top rated movies"
          href="/browse?type=movie&sort=vote_average.desc"
          items={topRated}
          skeleton
        />

        {genres.map((g) => (
          <MovieRail key={g.title} title={g.title} href={g.href} items={g.items} />
        ))}
      </main>
      <Footer />
    </>
  )
}
