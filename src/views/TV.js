'use client'
import React, { useEffect, useState, useRef, useCallback } from 'react'
import Link from 'next/link'
import Header from '../Components/Header'
import Footer from '../Components/Footer'
import MovieCard from '../Components/MovieCard'
import Icon from '../Components/Icon'
import { setAmbientBackdrop } from '../Components/AmbientBackdrop'

const API = '/api/tmdb'
const ORIGINAL = 'https://image.tmdb.org/t/p/original'
const LOGO = 'https://image.tmdb.org/t/p/w500'
const CACHE_KEY = '4movie_tv_cache_v2'

const COUNTRY_MAP = {
  JP: 'Japan',
  US: 'United States',
  GB: 'United Kingdom',
  FR: 'France',
  KR: 'South Korea',
  CN: 'China',
  ES: 'Spain',
  DE: 'Germany',
  IT: 'Italy',
  CA: 'Canada',
  AU: 'Australia',
  IN: 'India',
}

const TV_GENRE_RAILS = [
  { title: 'Action & Adventure Series', id: 10759 },
  { title: 'Sci-Fi & Fantasy Series', id: 10765 },
  { title: 'Anime & Animated Shows', id: 16 },
  { title: 'Crime & Investigation', id: 80 },
  { title: 'Comedy Series', id: 35 },
  { title: 'Drama Series', id: 18 },
  { title: 'Docuseries & Real Stories', id: 99 },
]

function mapTVCards(results) {
  return (results || [])
    .filter((r) => (r.backdrop_path || r.poster_path) && !r.adult)
    .map((r) => ({
      img: r.backdrop_path || r.poster_path,
      backdrop: r.backdrop_path,
      poster: r.poster_path,
      id: r.id,
      title: r.name || r.title || '',
      vote: r.vote_average,
      year: String(r.first_air_date || '').slice(0, 4),
      releaseDate: r.first_air_date || '',
      overview: r.overview || '',
      show: true,
    }))
}

const TVRail = React.memo(function TVRail({ title, href, items, ranked, skeleton }) {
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
                  show="true"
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

export default function TV() {
  const [featured, setFeatured] = useState([])
  const [activeIdx, setActiveIdx] = useState(0)
  const [isHovered, setIsHovered] = useState(false)
  const [trending, setTrending] = useState([])
  const [top10, setTop10] = useState([])
  const [popular, setPopular] = useState([])
  const [topRated, setTopRated] = useState([])
  const [onTheAir, setOnTheAir] = useState([])
  const [genres, setGenres] = useState([])

  // Hydrate from cache if available for instant 0ms paint
  useEffect(() => {
    document.title = 'TV Shows – 4movie'
    try {
      const cached = sessionStorage.getItem(CACHE_KEY)
      if (cached) {
        const parsed = JSON.parse(cached)
        if (parsed?.featured?.length) setFeatured(parsed.featured)
        if (parsed?.trending?.length) setTrending(parsed.trending)
        if (parsed?.top10?.length) setTop10(parsed.top10)
        if (parsed?.popular?.length) setPopular(parsed.popular)
        if (parsed?.topRated?.length) setTopRated(parsed.topRated)
        if (parsed?.onTheAir?.length) setOnTheAir(parsed.onTheAir)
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
        const [trendingData, popularData, topRatedData, onTheAirData] = await Promise.all([
          get(`${API}/trending/tv/week`),
          get(`${API}/tv/popular`),
          get(`${API}/tv/top_rated`),
          get(`${API}/tv/on_the_air`),
        ])
        if (cancelled) return

        const trendingResults = trendingData?.results || []
        const trendingCards = mapTVCards(trendingResults)
        const popularCards = mapTVCards(popularData?.results)
        const topRatedCards = mapTVCards(topRatedData?.results)
        const onTheAirCards = mapTVCards(onTheAirData?.results)
        const top10Cards = trendingCards.slice(0, 10)

        setTrending(trendingCards)
        setTop10(top10Cards)
        setPopular(popularCards)
        setTopRated(topRatedCards)
        setOnTheAir(onTheAirCards)

        // Select top 5 featured TV shows with backdrops for carousel
        const candidates = trendingResults
          .filter((s) => s.backdrop_path && s.overview)
          .slice(0, 5)

        // Fetch logos, network/studio details, and country for the 5 featured shows
        const enrichedFeatured = await Promise.all(
          candidates.map(async (s, i) => {
            let logo = null
            let network = ''
            let country = ''
            try {
              const [imgRes, detailRes] = await Promise.all([
                get(`${API}/tv/${s.id}/images?include_image_language=en,null`),
                get(`${API}/tv/${s.id}`),
              ])
              const logos = imgRes?.logos || []
              const bestLogo = logos.find((l) => l.iso_639_1 === 'en') || logos[0]
              if (bestLogo) logo = bestLogo.file_path

              if (detailRes) {
                const net = detailRes.networks?.[0]?.name || detailRes.production_companies?.[0]?.name
                if (net) network = net.toUpperCase()
                const code = detailRes.origin_country?.[0] || detailRes.production_countries?.[0]?.iso_3166_1
                country = COUNTRY_MAP[code] || detailRes.production_countries?.[0]?.name || 'United States'
              }
            } catch {}

            return {
              id: s.id,
              name: s.name || '',
              overview: s.overview || '',
              backdrop: s.backdrop_path,
              vote: String(s.vote_average ?? '').slice(0, 3) || '8.2',
              year: String(s.first_air_date || '').slice(0, 4) || '2026',
              network,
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
        const genrePromises = TV_GENRE_RAILS.slice(0, 4).map(async (g) => {
          const res = await get(`${API}/discover/tv?with_genres=${g.id}&sort_by=popularity.desc`)
          return {
            title: g.title,
            href: `/browse?type=tv&genres=${g.id}`,
            items: mapTVCards(res?.results),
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
              topRated: topRatedCards.slice(0, 20),
              onTheAir: onTheAirCards.slice(0, 20),
              genres: loadedGenres,
            })
          )
        } catch {}

        // Fetch remaining genre rails in background
        const remainingPromises = TV_GENRE_RAILS.slice(4).map(async (g) => {
          const res = await get(`${API}/discover/tv?with_genres=${g.id}&sort_by=popularity.desc`)
          return {
            title: g.title,
            href: `/browse?type=tv&genres=${g.id}`,
            items: mapTVCards(res?.results),
          }
        })
        const remainingGenres = await Promise.all(remainingPromises)
        if (!cancelled) {
          setGenres((prev) => [...prev, ...remainingGenres])
        }
      } catch (err) {
        console.error('TV view error:', err)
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

  const currentShow = featured[activeIdx] || featured[0]

  // Preload backdrop image for smooth presentation
  useEffect(() => {
    if (!currentShow?.backdrop) return
    setAmbientBackdrop(currentShow.backdrop)
    const link = document.createElement('link')
    link.rel = 'preload'
    link.as = 'image'
    link.href = `${ORIGINAL}${currentShow.backdrop}`
    link.fetchPriority = 'high'
    document.head.appendChild(link)
    return () => {
      link.remove()
    }
  }, [currentShow?.backdrop])

  return (
    <>
      <Header />
      <main className="moviesPage">
        {currentShow ? (
          <section
            className="moviesHero"
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
          >
            {/* Background Image with smooth transition */}
            <div
              className="moviesHeroBg"
              style={{
                backgroundImage: `url(${ORIGINAL}${currentShow.backdrop})`,
              }}
            />

            {/* Gradient Scrims matching target design */}
            <div className="moviesHeroScrimTop" aria-hidden="true" />
            <div className="moviesHeroScrimSide" aria-hidden="true" />
            <div className="moviesHeroScrimBottom" aria-hidden="true" />

            <div className="moviesHeroInner">
              {/* Left Column: Network/Studio, Logo/Title, Meta, Overview, Action Buttons */}
              <div className="moviesHeroCopy">
                {currentShow.network && (
                  <span className="moviesHeroStudio">{currentShow.network}</span>
                )}

                {currentShow.logo ? (
                  <img
                    className="moviesHeroLogo"
                    src={`${LOGO}${currentShow.logo}`}
                    alt={currentShow.name}
                    fetchPriority="high"
                    decoding="async"
                  />
                ) : (
                  <h1 className="moviesHeroTitleFallback">{currentShow.name}</h1>
                )}

                <div className="moviesHeroMeta">
                  <span className="moviesHeroStar">
                    <Icon name="star" /> {currentShow.vote}
                  </span>
                  <span>{currentShow.year}</span>
                  <span className="moviesHeroType">Show</span>
                  <span>{currentShow.country}</span>
                </div>

                <p className="moviesHeroOverview">{currentShow.overview}</p>

                <div className="moviesHeroActs">
                  <Link href={`/tv/${currentShow.id}?play=1`} className="moviesBtnPlay">
                    <Icon name="play" />
                    <span>Play</span>
                  </Link>
                  <Link href={`/tv/${currentShow.id}`} className="moviesBtnInfo">
                    <Icon name="info" />
                    <span>More info</span>
                  </Link>
                </div>
              </div>

              {/* Right Column: TOP 10 rank badge & Carousel Dots */}
              <div className="moviesHeroRight">
                <div className="moviesHeroRankBadge">
                  <span className="rankPill">TOP 10</span>
                  <span className="rankText">#{currentShow.rank} in shows</span>
                </div>

                {featured.length > 1 && (
                  <div className="moviesHeroDots" role="tablist" aria-label="Featured shows">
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

        {/* Rails Below Hero: Heading is 'Trending TV shows' matching screenshot! */}
        <TVRail
          title="Trending TV shows"
          href="/browse?type=tv&sort=popularity.desc"
          items={trending}
          skeleton
        />

        <TVRail
          title="Top 10 TV Shows"
          href="/browse?type=tv&sort=popularity.desc"
          items={top10}
          ranked
          skeleton
        />

        <TVRail
          title="Popular TV shows"
          href="/browse?type=tv&sort=popularity.desc"
          items={popular}
          skeleton
        />

        <TVRail
          title="Top rated shows"
          href="/browse?type=tv&sort=vote_average.desc"
          items={topRated}
          skeleton
        />

        <TVRail
          title="Currently airing"
          href="/browse?type=tv&sort=first_air_date.desc"
          items={onTheAir}
          skeleton
        />

        {genres.map((g) => (
          <TVRail key={g.title} title={g.title} href={g.href} items={g.items} />
        ))}
      </main>
      <Footer />
    </>
  )
}
