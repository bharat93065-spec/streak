'use client'
import Link from 'next/link'
import Header from '../Components/Header'
import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react'
import MovieCard from '../Components/MovieCard'
import Icon from '../Components/Icon'
import Footer from '../Components/Footer'
import Loading from '../Components/Loading'
import ContinueWatchingRail from '../Components/ContinueWatchingRail'
import FranchiseHubRail from '../Components/FranchiseHubRail'
import RegionalTrendingRail from '../Components/RegionalTrendingRail'

const API = '/api/tmdb'
const IMG = 'https://image.tmdb.org/t/p/w500'
const WIDE = 'https://image.tmdb.org/t/p/w1280'
const ORIGINAL = 'https://image.tmdb.org/t/p/original'
const LOGO = 'https://image.tmdb.org/t/p/w300'

const GENRE_RAILS = [
  { title: 'Action Movies', id: 28, type: 'movie' },
  { title: 'Horror & Paranormal', id: 27, type: 'movie' },
  { title: 'Comedy Movies', id: 35, type: 'movie' },
  { title: 'Thriller & Suspense', id: 53, type: 'movie' },
  { title: 'Science Fiction', id: 878, type: 'movie' },
  { title: 'Action & Adventure Series', id: 10759, type: 'tv' },
  { title: 'Crime & Investigation', id: 80, type: 'tv' },
  { title: 'Adventure Blockbusters', id: 12, type: 'movie' },
  { title: 'Animation & Animated Features', id: 16, type: 'movie' },
  { title: 'Anime & Animated Shows', id: 16, type: 'tv' },
  { title: 'Romance & Love Stories', id: 10749, type: 'movie' },
  { title: 'Fantasy & Magical Worlds', id: 14, type: 'movie' },
  { title: 'Sci-Fi & Fantasy Series', id: 10765, type: 'tv' },
  { title: 'Mystery & Whodunits', id: 9648, type: 'movie' },
  { title: 'Mystery & Detective Shows', id: 9648, type: 'tv' },
  { title: 'Family & Kids Movies', id: 10751, type: 'movie' },
  { title: 'Kids & Family Shows', id: 10762, type: 'tv' },
  { title: 'Drama Movies', id: 18, type: 'movie' },
  { title: 'Drama Series', id: 18, type: 'tv' },
  { title: 'Comedy Series & Sitcoms', id: 35, type: 'tv' },
  { title: 'War & Military', id: 10752, type: 'movie' },
  { title: 'History & Epics', id: 36, type: 'movie' },
  { title: 'Music & Concert Films', id: 10402, type: 'movie' },
  { title: 'Westerns', id: 37, type: 'movie' },
  { title: 'Docuseries & Real Stories', id: 99, type: 'tv' },
  { title: 'Reality TV & Competitions', id: 10764, type: 'tv' },
]

const GENRE_NAMES = {
  28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime',
  99: 'Documentary', 18: 'Drama', 10751: 'Family', 14: 'Fantasy', 36: 'History',
  27: 'Horror', 10402: 'Music', 9648: 'Mystery', 10749: 'Romance',
  878: 'Sci-Fi', 10770: 'TV Movie', 53: 'Thriller', 10752: 'War', 37: 'Western',
  10759: 'Action & Adventure', 10762: 'Kids', 10764: 'Reality', 10765: 'Sci-Fi & Fantasy', 10768: 'War & Politics',
}

function cards(results) {
  return (results || [])
    .filter((r) => (r.backdrop_path || r.poster_path) && !r.adult)
    .map((r) => ({
      img: r.backdrop_path || r.poster_path,
      backdrop: r.backdrop_path,
      poster: r.poster_path,
      id: r.id,
      title: r.title || r.name || '',
      show: r.media_type ? r.media_type === 'tv' : undefined,
    }))
}

function readList(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || '[]')
  } catch {
    return []
  }
}

const Rail = React.memo(function Rail({ title, href, items, show, large, ranked, skeleton }) {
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
    <section className={`homeRail ${large ? 'is-large' : ''} ${ranked ? 'is-ranked' : ''}`}>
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
                  show={show || m.show ? 'true' : undefined}
                  rank={ranked ? i + 1 : undefined}
                  title={m.title}
                  landscape
                  priority={i < 4}
                />
              ))}
        </div>
      </div>
    </section>
  )
})

const HOME_CACHE_KEY = '4movie_home_cache_v3'
let memoryCache = null

function getCachedHome() {
  if (memoryCache) return memoryCache
  if (typeof window === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(HOME_CACHE_KEY)
    if (raw) {
      const data = JSON.parse(raw)
      if (data && Date.now() - (data.ts || 0) < 60 * 60 * 1000) {
        memoryCache = data
        return data
      }
    }
  } catch {}
  return null
}

function saveHomeCache(partial) {
  if (typeof window === 'undefined') return
  try {
    const current = getCachedHome() || {}
    const trimmed = {}
    for (const [k, v] of Object.entries(partial)) {
      if (Array.isArray(v)) {
        trimmed[k] = v.slice(0, 15)
      } else {
        trimmed[k] = v
      }
    }
    const updated = { ...current, ...trimmed, ts: Date.now() }
    memoryCache = updated
    sessionStorage.setItem(HOME_CACHE_KEY, JSON.stringify(updated))
  } catch {}
}

export default function Home() {
  const [hero, setHero] = useState(null)
  const [trending, setTrending] = useState([])
  const [popular, setPopular] = useState([])
  const [latest, setLatest] = useState([])
  const [popularTV, setPopularTV] = useState([])
  const [top10, setTop10] = useState([])
  const [genreRails, setGenreRails] = useState([])
  const [genreReady, setGenreReady] = useState(false)
  const genreRef = useRef(null)
  const [continueWatching, setContinueWatching] = useState([])
  const [myList, setMyList] = useState([])
  const [error, setError] = useState('')
  const [heroMuted, setHeroMuted] = useState(true)
  const [heroPaused, setHeroPaused] = useState(false)
  const [trailerReady, setTrailerReady] = useState(false)
  const trailerRef = useRef(null)
  const heroRef = useRef(null)

  function ytCmd(func) {
    trailerRef.current?.contentWindow?.postMessage(
      `{"event":"command","func":"${func}","args":""}`,
      '*'
    )
  }

  useEffect(() => {
    document.title = '4movie – Watch Movies & Shows Free'
    let cancelled = false

    // Instant 0ms hydration from cache if available
    const cached = getCachedHome()
    if (cached) {
      if (cached.hero) setHero(cached.hero)
      if (cached.trending?.length) setTrending(cached.trending)
      if (cached.top10?.length) setTop10(cached.top10)
      if (cached.popular?.length) setPopular(cached.popular)
      if (cached.latest?.length) setLatest(cached.latest)
      if (cached.popularTV?.length) setPopularTV(cached.popularTV)
      if (cached.genreRails?.length) {
        setGenreRails(cached.genreRails)
        setGenreReady(true)
      }
    }

    async function load() {
      try {
        const get = (url) => fetch(url).then((r) => r.json()).catch(() => null)
        // Primary rails: now playing and weekly trending
        const [nowData, trendingData] = await Promise.all([
          get(`${API}/movie/now_playing`),
          get(`${API}/trending/all/week`),
        ])
        if (cancelled) return

        const results = (nowData?.results || []).filter((r) => !r.adult)
        const withArt = results.filter((r) => r.backdrop_path && r.poster_path)
        const pick = withArt[Math.floor(Math.random() * withArt.length)] || withArt[0]
        let pickHero = null
        if (pick) {
          pickHero = {
            id: pick.id,
            title: pick.title,
            overview: pick.overview,
            poster: pick.poster_path,
            backdrop: pick.backdrop_path || pick.poster_path,
            vote: String(pick.vote_average ?? '').slice(0, 3),
            year: String(pick.release_date || '').slice(0, 4),
            genreIds: pick.genre_ids || [],
            logo: null,
            runtime: null,
            trailerKey: null,
          }
          setHero((prev) => (prev ? { ...prev, ...pickHero, logo: prev.logo || pickHero.logo } : pickHero))
          fetch(`${API}/movie/${pick.id}/images?include_image_language=en,null`)
            .then((r) => r.json())
            .then((img) => {
              if (cancelled) return
              const logos = img.logos || []
              const best = logos.find((l) => l.iso_639_1 === 'en') || logos[0]
              if (best) {
                setHero((h) => {
                  const updated = h ? { ...h, logo: best.file_path } : h
                  if (updated) saveHomeCache({ hero: updated })
                  return updated
                })
              }
            })
            .catch(() => {})
          fetch(`${API}/movie/${pick.id}`)
            .then((r) => r.json())
            .then((d) => {
              if (cancelled) return
              setHero((h) => {
                const updated = h ? { ...h, runtime: d.runtime, certification: d.adult ? '18+' : null } : h
                if (updated) saveHomeCache({ hero: updated })
                return updated
              })
            })
            .catch(() => {})
          // Trailer only autoplays on desktop; skip the lookup on mobile.
          if (window.matchMedia?.('(min-width: 769px)').matches) {
            fetch(`${API}/movie/${pick.id}/videos`)
              .then((r) => r.json())
              .then((v) => {
                if (cancelled) return
                const vids = v.results || []
                const best =
                  vids.find((x) => x.site === 'YouTube' && x.type === 'Trailer' && x.official) ||
                  vids.find((x) => x.site === 'YouTube' && x.type === 'Trailer') ||
                  vids.find((x) => x.site === 'YouTube')
                if (best) setHero((h) => (h ? { ...h, trailerKey: best.key } : h))
              })
              .catch(() => {})
          }
        }

        const trendingCards = cards(results)
        const top10Cards = cards((trendingData?.results || []).slice(0, 10)).map((c, i) => ({
          ...c,
          show: trendingData.results?.[i]?.media_type === 'tv',
        }))

        setTrending(trendingCards)
        setTop10(top10Cards)
        saveHomeCache({ hero: pickHero, trending: trendingCards, top10: top10Cards })

        // Immediately fetch remaining core rails in parallel without artificial delays!
        const [popularData, latestData, popularTData] = await Promise.all([
          get(`${API}/movie/top_rated`),
          get(`${API}/trending/tv/week`),
          get(`${API}/tv/top_rated`),
        ])
        if (cancelled) return
        const popularCards = cards(popularData?.results)
        const latestCards = cards(latestData?.results)
        const popularTVCards = cards(popularTData?.results)

        setPopular(popularCards)
        setLatest(latestCards)
        setPopularTV(popularTVCards)
        saveHomeCache({
          popular: popularCards,
          latest: latestCards,
          popularTV: popularTVCards,
        })

        if (!results.length && !trendingData?.results?.length) {
          try {
            const [fbNow, fbTrend] = await Promise.all([
              fetch('https://api.themoviedb.org/3/movie/now_playing?api_key=84120436235fe71398e95a662f44db8b').then((r) => r.json()).catch(() => null),
              fetch('https://api.themoviedb.org/3/trending/all/week?api_key=84120436235fe71398e95a662f44db8b').then((r) => r.json()).catch(() => null),
            ])
            const fbRes = (fbNow?.results || []).filter((r) => !r.adult)
            if (fbRes.length || fbTrend?.results?.length) {
              const fbWithArt = fbRes.filter((r) => r.backdrop_path && r.poster_path)
              const fbPick = fbWithArt[0]
              if (fbPick) {
                setHero({
                  id: fbPick.id,
                  title: fbPick.title,
                  overview: fbPick.overview,
                  poster: fbPick.poster_path,
                  backdrop: fbPick.backdrop_path || fbPick.poster_path,
                  vote: String(fbPick.vote_average ?? '').slice(0, 3),
                  year: String(fbPick.release_date || '').slice(0, 4),
                  genreIds: fbPick.genre_ids || [],
                })
              }
              setTrending(cards(fbRes))
              setTop10(cards((fbTrend?.results || []).slice(0, 10)))
              return
            }
          } catch {}
          throw new Error('empty')
        }
      } catch {
        if (!cancelled && !cached) setError('TMDB did not answer. Try again in a bit.')
      }
    }

    load()

    const cw = readList('continueWatching')
    setContinueWatching(
      cw.map((entry) => ({
        id: typeof entry === 'string' ? entry.split('/').pop() : entry.id,
        img: entry.poster,
        show: typeof entry === 'string' ? entry.includes('tv') : entry.show,
      })).filter((c) => c.img)
    )
    const list = readList('library')
    setMyList(
      list
        .map((entry) => {
          if (typeof entry !== 'string') return null
          const [, type, id] = entry.match(/\/?(movie|tv)\/(\d+)/) || []
          return type ? { id, show: type === 'tv' } : null
        })
        .filter(Boolean)
    )

    return () => {
      cancelled = true
    }
  }, [])

  // Genre rails load eagerly before user reaches them.
  useEffect(() => {
    if (genreReady || !genreRef.current) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setGenreReady(true)
          io.disconnect()
        }
      },
      { rootMargin: '1200px' }
    )
    io.observe(genreRef.current)
    return () => io.disconnect()
  }, [genreReady])

  useEffect(() => {
    if (!genreReady) return
    let cancelled = false
    const get = (url) => fetch(url).then((r) => r.json()).catch(() => null)

    ;(async () => {
      const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768
      const targetRails = isMobile ? GENRE_RAILS.slice(0, 6) : GENRE_RAILS
      const CHUNK_SIZE = isMobile ? 3 : 4
      const accumulated = []

      for (let i = 0; i < targetRails.length; i += CHUNK_SIZE) {
        if (cancelled) break
        const chunk = targetRails.slice(i, i + CHUNK_SIZE)
        const responses = await Promise.all(
          chunk.map((g) =>
            get(`${API}/discover/${g.type}?with_genres=${g.id}&sort_by=popularity.desc`)
          )
        )
        if (cancelled) break
        const newRails = chunk
          .map((g, idx) => ({
            title: g.title,
            show: g.type === 'tv',
            href: `/browse?type=${g.type}&genre=${g.id}`,
            items: cards(responses[idx]?.results),
          }))
          .filter((g) => g.items && g.items.length > 0)

        accumulated.push(...newRails)
        setGenreRails([...accumulated])
        saveHomeCache({ genreRails: accumulated })
      }
    })()

    return () => {
      cancelled = true
    }
  }, [genreReady])

  useEffect(() => {
    if (!myList.length) return
    let cancelled = false
    Promise.all(
      myList.map((m) =>
        fetch(`${API}/${m.show ? 'tv' : 'movie'}/${m.id}`)
          .then((r) => r.json())
          .then((d) => (d.poster_path ? { id: m.id, img: d.poster_path, show: m.show, title: d.title || d.name || '' } : null))
          .catch(() => null)
      )
    ).then((resolved) => {
      if (!cancelled) setMyList(resolved.filter(Boolean))
    })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!hero?.trailerKey) return
    // Autoplay trailer on desktop only: mobile saves the YouTube embed cost
    const desktop = window.matchMedia?.('(min-width: 769px)').matches
    const saveData = navigator.connection?.saveData
    if (!desktop || saveData) return
    setTrailerReady(false)
    setHeroPaused(false)
    const t = setTimeout(() => setTrailerReady(true), 2500)
    return () => clearTimeout(t)
  }, [hero?.trailerKey])

  useEffect(() => {
    ytCmd(heroMuted ? 'mute' : 'unMute')
  }, [heroMuted])

  useEffect(() => {
    if (!trailerReady) return
    ytCmd(heroPaused ? 'pauseVideo' : 'playVideo')
  }, [heroPaused, trailerReady])

  useEffect(() => {
    if (!heroRef.current || !trailerReady) return
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) {
          ytCmd('pauseVideo')
        } else if (!heroPaused) {
          ytCmd('playVideo')
        }
      },
      { threshold: 0.05 }
    )
    io.observe(heroRef.current)
    return () => io.disconnect()
  }, [trailerReady, heroPaused])

  const smallScreen = typeof window !== 'undefined' && window.matchMedia?.('(max-width: 640px)').matches
  const field = hero?.backdrop ? `${smallScreen ? 'https://image.tmdb.org/t/p/w500' : WIDE}${hero.backdrop}` : ''
  const logoSrc = hero?.logo ? `${LOGO}${hero.logo}` : ''

  useEffect(() => {
    if (!field) return
    const link = document.createElement('link')
    link.rel = 'preload'
    link.as = 'image'
    link.href = field
    link.fetchPriority = 'high'
    document.head.appendChild(link)
    return () => {
      link.remove()
    }
  }, [field])
  const showTrailer = Boolean(hero?.trailerKey) && trailerReady
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  const trailerSrc = hero?.trailerKey
    ? `https://www.youtube-nocookie.com/embed/${hero.trailerKey}?autoplay=1&mute=1&controls=0&loop=1&playlist=${hero.trailerKey}&playsinline=1&modestbranding=1&rel=0&iv_load_policy=3&disablekb=1&enablejsapi=1&origin=${encodeURIComponent(origin)}`
    : ''

  const heroTags = useMemo(() => {
    if (!hero) return []
    const tags = []
    if (hero.vote && Number(hero.vote) >= 7.5) tags.push('Top rated')
    if (hero.year === String(new Date().getFullYear())) tags.push('New release')
    return tags
  }, [hero])

  const heroGenres = useMemo(() => {
    if (!hero?.genreIds) return []
    return hero.genreIds.slice(0, 3).map((id) => GENRE_NAMES[id]).filter(Boolean)
  }, [hero])

  const heroRuntime = useMemo(() => {
    if (!hero?.runtime) return ''
    const h = Math.floor(hero.runtime / 60)
    const m = hero.runtime % 60
    return h ? `${h}h ${m}m` : `${m}m`
  }, [hero])

  return (
    <>
      <Header />
      <main className="homePage">
        {error && (
          <div className="homeErrorBanner" role="alert">
            <span>{error}</span>
            <button
              type="button"
              className="homeErrorRetryBtn"
              onClick={() => {
                setError('')
                if (typeof window !== 'undefined') window.location.reload()
              }}
            >
              Retry
            </button>
          </div>
        )}

        {hero ? (
          <section ref={heroRef} className="homeHero" style={{ backgroundImage: `url(${field})` }}>
            {showTrailer && (
              <div className="homeHeroVideo" aria-hidden="true">
                <iframe
                  ref={trailerRef}
                  src={trailerSrc}
                  title="Trailer"
                  allow="autoplay; encrypted-media; picture-in-picture"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                  tabIndex={-1}
                  onLoad={() => {
                    ytCmd('playVideo')
                    ytCmd(heroMuted ? 'mute' : 'unMute')
                  }}
                />
                <div className="homeHeroVideoShield" />
              </div>
            )}
            <div className="homeHeroScrim" />
            <div className="homeHeroScrimSide" />
            <div className="homeHeroScrimBottom" />

            {showTrailer && (
              <div className="heroControls">
                <button
                  type="button"
                  className="heroCtrl"
                  onClick={() => setHeroPaused((p) => !p)}
                  aria-label={heroPaused ? 'Play trailer' : 'Pause trailer'}
                >
                  <Icon name={heroPaused ? 'play' : 'pause'} />
                </button>
                <button
                  type="button"
                  className="heroCtrl"
                  onClick={() => setHeroMuted((m) => !m)}
                  aria-label={heroMuted ? 'Unmute' : 'Mute'}
                >
                  <Icon name={heroMuted ? 'volume-off' : 'volume-up'} />
                </button>
              </div>
            )}

            <div className="homeHeroCopy">
              {logoSrc ? (
                <img className="homeHeroLogo" src={logoSrc} alt={hero.title} fetchPriority="high" decoding="async" />
              ) : (
                <div className="homeHeroTitleFallback" role="heading" aria-level="2">{hero.title}</div>
              )}

              <p className="homeMeta">
                {hero.vote && <span className="homeMetaScore"><Icon name="star" className="ic-star" /> {hero.vote}</span>}
                {hero.year && <span>{hero.year}</span>}
                {heroRuntime && <span>{heroRuntime}</span>}
                {heroGenres.length > 0 && <span>{heroGenres.join(' · ')}</span>}
                {heroTags.map((t) => (
                  <span key={t} className="homeTag">
                    {t}
                  </span>
                ))}
              </p>

              {hero.overview && <p className="homeOverview">{hero.overview}</p>}

              <div className="homeHeroActs">
                <Link href={`/movie/${hero.id}?play=1`} className="homePlay">
                  <Icon name="play" /> Play
                </Link>
                <Link href={`/movie/${hero.id}`} className="homeGhost">
                  <Icon name="info" /> More info
                </Link>
              </div>
            </div>
          </section>
        ) : (
          <section className="homeHero is-skel">
            <div className="homeHeroScrim" />
            <div className="homeHeroScrimBottom" />
            <div className="homeHeroCopy">
              <div className="heroSkelTitle" />
              <div className="heroSkelMeta" />
            </div>
          </section>
        )}

        <ContinueWatchingRail />
        <Rail title="Top 10" items={top10} ranked skeleton />
        <RegionalTrendingRail />
        <Rail
          title="In theaters"
          href="/browse?type=movie&sort=popularity.desc"
          items={trending}
          skeleton
        />
        <FranchiseHubRail />
        <Rail title="My List" href="/list" items={myList} />
        <Rail title="Top rated movies" href="/browse?type=movie&sort=vote_average.desc" items={popular} skeleton />
        <Rail title="Trending shows" href="/browse?type=tv" items={latest} show skeleton />
        <Rail title="Top rated shows" href="/browse?type=tv&sort=vote_average.desc" items={popularTV} show skeleton />
        <div ref={genreRef} aria-hidden="true" />
        {genreRails.map((g) => (
          <Rail key={g.title} title={g.title} href={g.href} items={g.items} show={g.show} />
        ))}
      </main>
      <Footer />
    </>
  )
}
