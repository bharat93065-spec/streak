'use client'
import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import Icon from './Icon'
import { isNewRelease } from '../lib/newRelease'

const API = '/api/tmdb'

const REGIONS = [
  { id: 'global', name: 'Global Hits', flag: '🌐', endpoint: `/trending/all/day` },
  { id: 'us', name: 'Hollywood (US)', flag: '🇺🇸', endpoint: `/discover/movie?with_origin_country=US&sort_by=popularity.desc` },
  { id: 'in', name: 'Bollywood (India)', flag: '🇮🇳', endpoint: `/discover/movie?with_original_language=hi&sort_by=popularity.desc` },
  { id: 'kr', name: 'K-Drama & Korea', flag: '🇰🇷', endpoint: `/discover/tv?with_original_language=ko&sort_by=popularity.desc` },
  { id: 'jp', name: 'Anime & Japan', flag: '🇯🇵', endpoint: `/discover/tv?with_original_language=ja&with_genres=16&sort_by=popularity.desc` },
  { id: 'gb', name: 'British & UK', flag: '🇬🇧', endpoint: `/discover/movie?with_origin_country=GB&sort_by=popularity.desc` },
]

const regionalCache = new Map()
const REGION_CACHE_TTL_MS = 30 * 60 * 1000

function getCachedRegion(regionId) {
  if (regionalCache.has(regionId)) return regionalCache.get(regionId)
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(`4movie_reg_v2_${regionId}`)
    if (raw) {
      const parsed = JSON.parse(raw)
      const list = Array.isArray(parsed) ? parsed : (parsed && Date.now() - (parsed.ts || 0) < REGION_CACHE_TTL_MS ? parsed.items : null)
      if (list?.length) {
        regionalCache.set(regionId, list)
        return list
      }
    }
  } catch {}
  return null
}

function saveCachedRegion(regionId, data) {
  regionalCache.set(regionId, data)
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(`4movie_reg_v2_${regionId}`, JSON.stringify({ ts: Date.now(), items: data }))
  } catch {}
}

export default function RegionalTrendingRail() {
  const [activeRegion, setActiveRegion] = useState(REGIONS[0].id)
  const [items, setItems] = useState(() => getCachedRegion(REGIONS[0].id) || [])
  const [loading, setLoading] = useState(() => !(getCachedRegion(REGIONS[0].id)?.length))
  const [inView, setInView] = useState(false)
  const sectionRef = useRef(null)
  const scrollRef = useRef(null)

  useEffect(() => {
    if (inView || !sectionRef.current) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true)
          io.disconnect()
        }
      },
      { rootMargin: '400px' }
    )
    io.observe(sectionRef.current)
    return () => io.disconnect()
  }, [inView])

  useEffect(() => {
    const cached = getCachedRegion(activeRegion)
    if (cached?.length) {
      setItems(cached)
      setLoading(false)
      return
    }
    if (!inView) return

    let cancelled = false
    const region = REGIONS.find((r) => r.id === activeRegion) || REGIONS[0]

    setLoading(true)
    fetch(`${API}${region.endpoint}`)
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return
        const parsed = (data.results || [])
          .filter((x) => (x.poster_path || x.backdrop_path) && !x.adult && x.media_type !== 'person')
          .slice(0, 18)
          .map((x) => {
            const poster = x.poster_path || x.backdrop_path
            return {
              id: x.id,
              title: x.title || x.name || 'Untitled',
              kind: x.media_type === 'tv' || activeRegion === 'kr' || activeRegion === 'jp' ? 'tv' : 'movie',
              posterPath: poster,
              img: `https://image.tmdb.org/t/p/w342${poster}`,
              vote: x.vote_average ? Number(x.vote_average).toFixed(1) : '',
              year: String(x.release_date || x.first_air_date || '').slice(0, 4),
              releaseDate: x.release_date || x.first_air_date || '',
            }
          })
        saveCachedRegion(activeRegion, parsed)
        setItems(parsed)
        setLoading(false)
      })
      .catch(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [activeRegion, inView])

  const nudge = (dir) => () => {
    if (scrollRef.current) {
      scrollRef.current.scrollBy({
        left: dir * Math.max(300, scrollRef.current.clientWidth * 0.75),
        behavior: 'smooth',
      })
    }
  }

  const curReg = REGIONS.find((r) => r.id === activeRegion) || REGIONS[0]

  return (
    <section ref={sectionRef} className="homeRail regionalRail">
      <div className="homeRailHead">
        <div className="regionalHeadLeft">
          <span className="regionalEyebrow">
            <Icon name="sparkles" />
            <span>Worldwide Trending</span>
          </span>
          <h2>{curReg.flag} {curReg.name}</h2>
        </div>

        <div className="homeRailActs">
          <button
            type="button"
            className="railNudge"
            onClick={nudge(-1)}
            aria-label="Scroll Regional left"
          >
            <Icon name="chevron-left" />
          </button>
          <button
            type="button"
            className="railNudge"
            onClick={nudge(1)}
            aria-label="Scroll Regional right"
          >
            <span className="railNudgeFlip">
              <Icon name="chevron-left" />
            </span>
          </button>
        </div>
      </div>

      {/* Region Selector Chips */}
      <div className="regionalSelectorBar" role="tablist">
        {REGIONS.map((r) => {
          const isSelected = r.id === activeRegion
          return (
            <button
              key={r.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              className={`regionalChip ${isSelected ? 'is-active' : ''}`}
              onClick={() => setActiveRegion(r.id)}
            >
              <span className="regionalChipFlag">{r.flag}</span>
              <span className="regionalChipName">{r.name.split(' (')[0]}</span>
            </button>
          )
        })}
      </div>

      {/* Regional Items Scroll Rail */}
      <div className="trendingScroll regionalScroll" ref={scrollRef}>
        {loading && items.length === 0
          ? Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="regionalCard is-skel" />
            ))
          : items.map((item, idx) => {
              const href = `/${item.kind}/${item.id}`
              return (
                <article key={`${activeRegion}-${item.id}`} className="regionalCard">
                  <Link href={href} prefetch={false} className="regionalPosterWrap" aria-label={`Watch ${item.title}`}>
                    <img
                      src={item.img}
                      srcSet={`https://image.tmdb.org/t/p/w185${item.posterPath} 185w, https://image.tmdb.org/t/p/w342${item.posterPath} 342w, https://image.tmdb.org/t/p/w500${item.posterPath} 500w`}
                      sizes="(max-width: 768px) 130px, 160px"
                      alt={item.title}
                      loading="lazy"
                      decoding="async"
                      className="regionalPosterImg"
                      onError={(e) => {
                        e.currentTarget.style.opacity = '0'
                      }}
                    />
                    <div className="regionalPlayOverlay">
                      <div className="regionalPlayIcon">
                        <Icon name="play" size={16} />
                      </div>
                    </div>
                    {item.vote && (
                      <span className="regionalVoteBadge">
                        <Icon name="star" size={11} /> {item.vote}
                      </span>
                    )}
                    {isNewRelease(item.releaseDate) && (
                      <span className="cardNewStrip">NEW RELEASE</span>
                    )}
                  </Link>
                  <Link href={href} prefetch={false} className="regionalTitleLink" title={item.title}>
                    <h3 className="regionalTitle">{item.title}</h3>
                  </Link>
                  {item.year ? <span className="regionalYear">{item.year}</span> : null}
                </article>
              )
            })}
      </div>
    </section>
  )
}
