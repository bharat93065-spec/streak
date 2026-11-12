'use client'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useState, useRef } from 'react'
import MovieCard from '../Components/MovieCard'
import Icon from '../Components/Icon'
import Header from '../Components/Header'
import Footer from '../Components/Footer'
import SurpriseModal from '../Components/SurpriseModal'
import { parseSearchTerms } from '../lib/searchUtils'

const API = '/api/tmdb'

const MOVIE_GENRES = [
  { id: '', label: 'All Genres' },
  { id: '28', label: 'Action' },
  { id: '12', label: 'Adventure' },
  { id: '16', label: 'Animation' },
  { id: '35', label: 'Comedy' },
  { id: '80', label: 'Crime' },
  { id: '99', label: 'Documentary' },
  { id: '18', label: 'Drama' },
  { id: '10751', label: 'Family' },
  { id: '14', label: 'Fantasy' },
  { id: '36', label: 'History' },
  { id: '27', label: 'Horror' },
  { id: '10402', label: 'Music' },
  { id: '9648', label: 'Mystery' },
  { id: '10749', label: 'Romance' },
  { id: '878', label: 'Sci-Fi' },
  { id: '53', label: 'Thriller' },
  { id: '10752', label: 'War' },
  { id: '37', label: 'Western' },
]

const TV_GENRES = [
  { id: '', label: 'All Genres' },
  { id: '10759', label: 'Action & Adventure' },
  { id: '16', label: 'Animation' },
  { id: '35', label: 'Comedy' },
  { id: '80', label: 'Crime' },
  { id: '99', label: 'Documentary' },
  { id: '18', label: 'Drama' },
  { id: '10751', label: 'Family' },
  { id: '10762', label: 'Kids' },
  { id: '9648', label: 'Mystery' },
  { id: '10764', label: 'Reality' },
  { id: '10765', label: 'Sci-Fi & Fantasy' },
  { id: '10768', label: 'War & Politics' },
  { id: '37', label: 'Western' },
]

const YEARS = [
  { value: '', label: 'All Years' },
  { value: '2026', label: '2026' },
  { value: '2025', label: '2025' },
  { value: '2024', label: '2024' },
  { value: '2023', label: '2023' },
  { value: '2022', label: '2022' },
  { value: '2021', label: '2021' },
  { value: '2020', label: '2020' },
  { value: '2010s', label: '2010s' },
  { value: '2000s', label: '2000s' },
  { value: '1990s', label: '1990s' },
  { value: 'older', label: 'Older' },
]

const RATINGS = [
  { value: '', label: 'All Ratings' },
  { value: '8', label: '★ 8.0+ Exceptional' },
  { value: '7', label: '★ 7.0+ Great' },
  { value: '6', label: '★ 6.0+ Good' },
  { value: '5', label: '★ 5.0+ Average' },
]

const LANGUAGES = [
  { value: '', label: 'All Languages' },
  { value: 'en', label: 'English' },
  { value: 'ja', label: 'Japanese' },
  { value: 'ko', label: 'Korean' },
  { value: 'es', label: 'Spanish' },
  { value: 'fr', label: 'French' },
  { value: 'de', label: 'German' },
  { value: 'hi', label: 'Hindi' },
  { value: 'it', label: 'Italian' },
  { value: 'zh', label: 'Chinese' },
]

const LENGTHS = [
  { value: '', label: 'All Lengths' },
  { value: 'short', label: '< 90 min' },
  { value: 'standard', label: '90 - 120 min' },
  { value: 'long', label: '120 - 150 min' },
  { value: 'epic', label: '> 150 min' },
]

const SERVICES = [
  { value: '', label: 'All Services' },
  { value: '8', label: 'Netflix' },
  { value: '337', label: 'Disney+' },
  { value: '350', label: 'Apple TV+' },
  { value: '9', label: 'Amazon Prime' },
  { value: '1899', label: 'Max (HBO)' },
  { value: '15', label: 'Hulu' },
  { value: '531', label: 'Paramount+' },
]

const SORTS = [
  { value: 'popularity.desc', label: 'Most popular' },
  { value: 'vote_average.desc', label: 'Highest rated' },
  { value: 'release_date.desc', label: 'Newest release' },
  { value: 'release_date.asc', label: 'Oldest' },
]

const QUICK_TAGS = [
  { id: 'trending', label: 'Trending', emoji: '🔥', type: 'preset' },
  { id: 'top-rated', label: 'Top Rated', emoji: '⭐', type: 'preset' },
  { id: 'action', label: 'Action', emoji: '🍿', type: 'genre', movieGenre: '28', tvGenre: '10759' },
  { id: 'scifi', label: 'Sci-Fi', emoji: '🚀', type: 'genre', movieGenre: '878', tvGenre: '10765' },
  { id: 'comedy', label: 'Comedy', emoji: '😂', type: 'genre', movieGenre: '35', tvGenre: '35' },
  { id: 'horror', label: 'Horror', emoji: '😱', type: 'genre', movieGenre: '27', tvGenre: '9648' },
  { id: 'animation', label: 'Animation', emoji: '🎨', type: 'genre', movieGenre: '16', tvGenre: '16' },
  { id: 'netflix', label: 'Netflix', emoji: '🔴', type: 'service', serviceId: '8' },
  { id: 'disney', label: 'Disney+', emoji: '🏰', type: 'service', serviceId: '337' },
  { id: 'max', label: 'Max', emoji: '🟣', type: 'service', serviceId: '1899' },
  { id: 'prime', label: 'Prime Video', emoji: '📦', type: 'service', serviceId: '9' },
]

function toCards(results) {
  return (results || [])
    .filter(
      (r) =>
        r.poster_path &&
        !r.adult &&
        (r.media_type ? r.media_type === 'movie' || r.media_type === 'tv' : true)
    )
    .map((r) => ({
      img: r.poster_path,
      id: r.id,
      title: r.title || r.name || '',
      vote: r.vote_average,
      show: r.media_type ? (r.media_type === 'tv' ? 'true' : 'false') : undefined,
    }))
}

function DropdownPill({
  label,
  icon,
  activeLabel,
  options,
  value,
  onChange,
  isOpen,
  onToggle,
  align = 'left',
  allowClear = true,
}) {
  const isSelected = !!value && value !== ''
  const displayLabel = isSelected ? (activeLabel || label) : label

  return (
    <div className="discoverFilterDropdown">
      <button
        type="button"
        className={`discoverFilterPill ${isSelected ? 'is-active' : ''} ${isOpen ? 'is-open' : ''}`}
        onClick={(e) => {
          e.stopPropagation()
          onToggle()
        }}
        aria-expanded={isOpen}
      >
        {icon && <Icon name={icon} className="pillPrefixIcon" />}
        <span className="pillLabel">{displayLabel}</span>
        {isSelected && allowClear && (
          <span
            className="pillClearBtn"
            role="button"
            tabIndex={0}
            title={`Clear ${label}`}
            onClick={(e) => {
              e.stopPropagation()
              onChange('')
            }}
          >
            <Icon name="x" />
          </span>
        )}
        <Icon name="chevron-down" className="pillChevron" />
      </button>

      {isOpen && (
        <>
          {/* Mobile backdrop */}
          <div
            className="discoverDrawerBackdrop"
            onClick={(e) => {
              e.stopPropagation()
              onToggle()
            }}
            aria-hidden="true"
          />

          <div
            className={`discoverDropdownMenu ${align === 'right' ? 'align-right' : ''}`}
            role="menu"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="discoverDrawerHeader">
              <span className="discoverDrawerTitle">{label}</span>
              <button
                type="button"
                className="discoverDrawerClose"
                onClick={(e) => {
                  e.stopPropagation()
                  onToggle()
                }}
                aria-label="Close"
              >
                <Icon name="x" />
              </button>
            </div>

            <div className="discoverDrawerList">
              {options.map((opt) => {
                const optVal = opt.value !== undefined ? opt.value : opt.id
                const isOptActive = String(optVal) === String(value || '')
                return (
                  <button
                    type="button"
                    key={optVal || 'all'}
                    className={`discoverDropdownItem ${isOptActive ? 'is-selected' : ''}`}
                    onClick={() => {
                      onChange(optVal)
                      onToggle()
                    }}
                    role="menuitem"
                  >
                    <span>{opt.label || opt.name}</span>
                    {isOptActive && <Icon name="check" className="checkIcon" />}
                  </button>
                )
              })}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

export default function Explore() {
  const router = useRouter()
  const sp = useSearchParams()

  const rawType = sp.get('type')
  const type = rawType === 'tv' ? 'tv' : 'movie'
  const q = sp.get('q') || ''
  const genre = sp.get('genre') || sp.get('genres') || ''
  const year = sp.get('year') || ''
  const rating = sp.get('rating') || ''
  const language = sp.get('language') || ''
  const length = sp.get('length') || ''
  const service = sp.get('service') || ''
  const sort = sp.get('sort') || 'popularity.desc'

  const [items, setItems] = useState([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(10000)
  const [hasMore, setHasMore] = useState(true)
  const [status, setStatus] = useState('loading')
  const [dynamicGenres, setDynamicGenres] = useState([])
  const [activeDropdown, setActiveDropdown] = useState(null)
  const [surpriseOpen, setSurpriseOpen] = useState(false)

  const sentinelRef = useRef(null)
  const queryKey = useMemo(
    () => `${type}|${q}|${genre}|${year}|${rating}|${language}|${length}|${service}|${sort}`,
    [type, q, genre, year, rating, language, length, service, sort]
  )
  const prevQueryKeyRef = useRef(queryKey)

  function setFilters(patch, replace = true) {
    const next = new URLSearchParams(sp.toString())
    Object.entries(patch).forEach(([k, v]) => {
      if (!v) {
        next.delete(k)
        if (k === 'genre') next.delete('genres')
      } else {
        next.set(k, v)
        if (k === 'genre') next.delete('genres')
      }
    })
    const pathname = typeof window !== 'undefined' && window.location.pathname.includes('/discover') ? '/discover' : '/browse'
    const href = `${pathname}?${next.toString()}`
    if (replace) router.replace(href, { scroll: false })
    else router.push(href, { scroll: false })
  }

  // Close dropdown on outside click or escape
  useEffect(() => {
    function handleGlobalClick(e) {
      if (!e.target.closest('.discoverFilterDropdown')) {
        setActiveDropdown(null)
      }
    }
    function handleKeyDown(e) {
      if (e.key === 'Escape') setActiveDropdown(null)
    }
    document.addEventListener('click', handleGlobalClick)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('click', handleGlobalClick)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  // Fetch dynamic TMDB genres
  useEffect(() => {
    let cancelled = false
    fetch(`${API}/genre/${type}/list`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled && data.genres && data.genres.length > 0) {
          setDynamicGenres(data.genres)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [type])

  const currentGenres = useMemo(() => {
    if (dynamicGenres.length > 0) {
      return [{ id: '', label: 'All Genres' }, ...dynamicGenres]
    }
    return type === 'tv' ? TV_GENRES : MOVIE_GENRES
  }, [dynamicGenres, type])

  // Reset pagination on query changes
  useEffect(() => {
    setPage(1)
    setItems([])
    setHasMore(true)
  }, [queryKey])

  // Catalog loading
  useEffect(() => {
    let cancelled = false

    async function loadCatalog() {
      if (prevQueryKeyRef.current !== queryKey) {
        prevQueryKeyRef.current = queryKey
        if (page !== 1) {
          setPage(1)
          return
        }
      }

      setStatus(page === 1 ? 'loading' : 'more')

      try {
        const buildUrl = (p) => {
          const params = new URLSearchParams({
            include_adult: 'false',
            page: String(p),
          })

          if (q.trim()) {
            const terms = parseSearchTerms(q.trim())
            params.set('query', terms.clean || q.trim())
            if (terms.year && type !== 'tv') {
              params.set('primary_release_year', terms.year)
            } else if (terms.year && type === 'tv') {
              params.set('first_air_date_year', terms.year)
            }
            return `${API}/search/${type}?${params}`
          }

          // Discover mode:
          // Sort
          if (sort === 'release_date.desc') {
            params.set('sort_by', type === 'tv' ? 'first_air_date.desc' : 'primary_release_date.desc')
          } else if (sort === 'release_date.asc') {
            params.set('sort_by', type === 'tv' ? 'first_air_date.asc' : 'primary_release_date.asc')
          } else {
            params.set('sort_by', sort || 'popularity.desc')
          }

          // Genre
          if (genre) {
            params.set('with_genres', genre)
          }

          // Year
          if (year) {
            if (year === '2010s') {
              const gteKey = type === 'tv' ? 'first_air_date.gte' : 'primary_release_date.gte'
              const lteKey = type === 'tv' ? 'first_air_date.lte' : 'primary_release_date.lte'
              params.set(gteKey, '2010-01-01')
              params.set(lteKey, '2019-12-31')
            } else if (year === '2000s') {
              const gteKey = type === 'tv' ? 'first_air_date.gte' : 'primary_release_date.gte'
              const lteKey = type === 'tv' ? 'first_air_date.lte' : 'primary_release_date.lte'
              params.set(gteKey, '2000-01-01')
              params.set(lteKey, '2009-12-31')
            } else if (year === '1990s') {
              const gteKey = type === 'tv' ? 'first_air_date.gte' : 'primary_release_date.gte'
              const lteKey = type === 'tv' ? 'first_air_date.lte' : 'primary_release_date.lte'
              params.set(gteKey, '1990-01-01')
              params.set(lteKey, '1999-12-31')
            } else if (year === 'older') {
              const lteKey = type === 'tv' ? 'first_air_date.lte' : 'primary_release_date.lte'
              params.set(lteKey, '1989-12-31')
            } else {
              const yrKey = type === 'tv' ? 'first_air_date_year' : 'primary_release_year'
              params.set(yrKey, year)
            }
          }

          // Rating
          if (rating) {
            params.set('vote_average.gte', rating)
            params.set('vote_count.gte', Number(rating) >= 7 ? '50' : '20')
          } else if (sort.includes('vote')) {
            params.set('vote_count.gte', '80')
          }

          // Language
          if (language) {
            params.set('with_original_language', language)
          }

          // Length (Runtime)
          if (length) {
            if (length === 'short') {
              params.set('with_runtime.lte', '90')
            } else if (length === 'standard') {
              params.set('with_runtime.gte', '90')
              params.set('with_runtime.lte', '120')
            } else if (length === 'long') {
              params.set('with_runtime.gte', '120')
              params.set('with_runtime.lte', '150')
            } else if (length === 'epic') {
              params.set('with_runtime.gte', '150')
            }
          }

          // Service (Watch provider)
          if (service) {
            params.set('with_watch_providers', service)
            params.set('watch_region', 'US')
          }

          // TV talk/reality exclusions
          if (type === 'tv' && !genre) {
            params.set('without_genres', '10763,10767,10766')
          }

          return `${API}/discover/${type}?${params}`
        }

        // Fetch 2 pages (40 items) per load
        const p1 = (page - 1) * 2 + 1
        const p2 = p1 + 1

        const [res1, res2] = await Promise.all([
          fetch(buildUrl(p1)),
          fetch(buildUrl(p2)).catch(() => null),
        ])

        if (!res1.ok) throw new Error('Failed to fetch')
        const data1 = await res1.json()
        const data2 = res2 && res2.ok ? await res2.json().catch(() => ({ results: [] })) : { results: [] }

        if (cancelled) return

        const combinedResults = [...(data1.results || []), ...(data2.results || [])]
        const next = toCards(combinedResults)
        const totalCount = data1.total_results || 10000
        const totalPages = data1.total_pages || 500

        setTotal(totalCount)
        setHasMore(p2 < totalPages && next.length > 0)

        setItems((prev) => {
          const base = page === 1 ? [] : prev
          const seen = new Set(base.map((item) => `${item.show || type}-${item.id}`))
          const uniqueNext = next.filter((item) => !seen.has(`${item.show || type}-${item.id}`))
          return [...base, ...uniqueNext]
        })

        if (page === 1 && next.length === 0) {
          setStatus('empty')
        } else {
          setStatus('ok')
        }
      } catch {
        if (!cancelled) {
          if (page === 1) setStatus('error')
          else {
            setStatus('ok')
            setHasMore(false)
          }
        }
      }
    }

    loadCatalog()
    return () => {
      cancelled = true
    }
  }, [queryKey, page, type, q, genre, year, rating, language, length, service, sort])

  // Infinite scroll
  useEffect(() => {
    if (status !== 'ok' || !hasMore) return
    const el = sentinelRef.current
    if (!el) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setPage((p) => p + 1)
        }
      },
      { rootMargin: '600px 0px' }
    )

    observer.observe(el)
    return () => observer.disconnect()
  }, [status, hasMore, items.length])

  // Active labels for dropdown pills
  const activeGenreLabel = currentGenres.find((g) => String(g.id) === String(genre))?.label || currentGenres.find((g) => String(g.id) === String(genre))?.name
  const activeYearLabel = YEARS.find((y) => y.value === year)?.label
  const activeRatingLabel = RATINGS.find((r) => r.value === rating)?.label?.replace('★ ', '')
  const activeLangLabel = LANGUAGES.find((l) => l.value === language)?.label
  const activeLengthLabel = LENGTHS.find((len) => len.value === length)?.label
  const activeServiceLabel = SERVICES.find((s) => s.value === service)?.label
  const activeSortLabel = SORTS.find((s) => s.value === sort)?.label || 'Most popular'

  const hasActiveFilters = Boolean(genre || year || rating || language || length || service)

  function isTagActive(tag) {
    if (tag.id === 'trending') {
      return sort === 'popularity.desc' && !genre && !rating && !service
    }
    if (tag.id === 'top-rated') {
      return sort === 'vote_average.desc' || rating === '8' || rating === '7'
    }
    if (tag.type === 'genre') {
      const targetGenre = type === 'tv' ? tag.tvGenre : tag.movieGenre
      return String(genre) === String(targetGenre)
    }
    if (tag.type === 'service') {
      return String(service) === String(tag.serviceId)
    }
    return false
  }

  function handleQuickTagClick(tag) {
    const active = isTagActive(tag)
    if (active) {
      if (tag.id === 'trending' || tag.id === 'top-rated') {
        setFilters({ sort: 'popularity.desc', rating: '' })
      } else if (tag.type === 'genre') {
        setFilters({ genre: '' })
      } else if (tag.type === 'service') {
        setFilters({ service: '' })
      }
      return
    }

    if (tag.id === 'trending') {
      setFilters({ sort: 'popularity.desc', genre: '', rating: '', service: '' })
    } else if (tag.id === 'top-rated') {
      setFilters({ sort: 'vote_average.desc', rating: '7' })
    } else if (tag.type === 'genre') {
      const targetGenre = type === 'tv' ? tag.tvGenre : tag.movieGenre
      setFilters({ genre: targetGenre })
    } else if (tag.type === 'service') {
      setFilters({ service: tag.serviceId })
    }
  }

  const toggleDropdown = (name) => {
    setActiveDropdown((prev) => (prev === name ? null : name))
  }

  return (
    <>
      <Header />
      <main className="discoverPage">
        {/* Modern Cinema Hub Hero Header */}
        <header className="discoverHero">
          <div className="discoverHeroGlow" aria-hidden="true" />
          <div className="discoverHeroContent">
            <div className="discoverBadge">
              <span className="discoverBadgeDot" />
              <Icon name="sparkles" />
              <span>EXPLORE CINEMA</span>
            </div>
            <h1 className="discoverHeroTitle">Explore &amp; Discover</h1>
            <p className="discoverHeroSubtitle">
              Browse top trending movies and series, filter by streaming platform, release year, or rating.
            </p>
          </div>
        </header>

        {/* Control Toolbar: Media Segment + Sort */}
        <div className="discoverToolbar">
          {/* Media Segment: [ 🎬 Movies | 📺 TV Series ] */}
          <div className="discoverMediaSegment" role="tablist" aria-label="Media type">
            <button
              type="button"
              className={`discoverSegmentBtn ${type === 'movie' ? 'is-active' : ''}`}
              onClick={() => setFilters({ type: 'movie' })}
              role="tab"
              aria-selected={type === 'movie'}
            >
              <Icon name="film" />
              <span>Movies</span>
            </button>
            <button
              type="button"
              className={`discoverSegmentBtn ${type === 'tv' ? 'is-active' : ''}`}
              onClick={() => setFilters({ type: 'tv' })}
              role="tab"
              aria-selected={type === 'tv'}
            >
              <Icon name="tv" />
              <span>TV Series</span>
            </button>
          </div>

          {/* Sort Dropdown */}
          <div className="discoverSortWrapper">
            <span className="discoverSortLabel">Sort by:</span>
            <DropdownPill
              label="Sort"
              icon="sliders"
              activeLabel={activeSortLabel}
              options={SORTS}
              value={sort}
              onChange={(val) => setFilters({ sort: val })}
              isOpen={activeDropdown === 'sort'}
              onToggle={() => toggleDropdown('sort')}
              align="right"
              allowClear={false}
            />
          </div>
        </div>

        {/* Quick Discovery Tags Rail */}
        <div className="discoverQuickRail" role="region" aria-label="Quick filters">
          {QUICK_TAGS.map((tag) => {
            const isActive = isTagActive(tag)
            return (
              <button
                key={tag.id}
                type="button"
                className={`discoverQuickTag ${isActive ? 'is-active' : ''}`}
                onClick={() => handleQuickTagClick(tag)}
              >
                {tag.emoji && <span className="tagEmoji">{tag.emoji}</span>}
                <span>{tag.label}</span>
              </button>
            )
          })}
        </div>

        {/* Detailed Filter Pills Bar */}
        <div className="discoverFilterBar">
          <div className="discoverFilterScroll">
            <DropdownPill
              label="Genre"
              icon="film"
              activeLabel={activeGenreLabel}
              options={currentGenres}
              value={genre}
              onChange={(val) => setFilters({ genre: val })}
              isOpen={activeDropdown === 'genre'}
              onToggle={() => toggleDropdown('genre')}
            />

            <DropdownPill
              label="Year"
              icon="calendar"
              activeLabel={activeYearLabel}
              options={YEARS}
              value={year}
              onChange={(val) => setFilters({ year: val })}
              isOpen={activeDropdown === 'year'}
              onToggle={() => toggleDropdown('year')}
            />

            <DropdownPill
              label="Rating"
              icon="star"
              activeLabel={activeRatingLabel}
              options={RATINGS}
              value={rating}
              onChange={(val) => setFilters({ rating: val })}
              isOpen={activeDropdown === 'rating'}
              onToggle={() => toggleDropdown('rating')}
            />

            <DropdownPill
              label="Language"
              icon="globe"
              activeLabel={activeLangLabel}
              options={LANGUAGES}
              value={language}
              onChange={(val) => setFilters({ language: val })}
              isOpen={activeDropdown === 'language'}
              onToggle={() => toggleDropdown('language')}
            />

            <DropdownPill
              label="Length"
              icon="clock"
              activeLabel={activeLengthLabel}
              options={LENGTHS}
              value={length}
              onChange={(val) => setFilters({ length: val })}
              isOpen={activeDropdown === 'length'}
              onToggle={() => toggleDropdown('length')}
            />

            <DropdownPill
              label="Service"
              icon="tv"
              activeLabel={activeServiceLabel}
              options={SERVICES}
              value={service}
              onChange={(val) => setFilters({ service: val })}
              isOpen={activeDropdown === 'service'}
              onToggle={() => toggleDropdown('service')}
            />

            {hasActiveFilters && (
              <button
                type="button"
                className="discoverResetFilterBtn"
                onClick={() => setFilters({ genre: '', year: '', rating: '', language: '', length: '', service: '' })}
                title="Reset all filters"
              >
                <Icon name="x" />
                <span>Reset all</span>
              </button>
            )}
          </div>
        </div>

        {/* Sub-header row: Live Count & [ Pick One For Me ] */}
        <div className="discoverSubhead">
          <div className="discoverTitleCount">
            <span className="countPulseDot" aria-hidden="true" />
            <span className="countNumber">
              {total >= 10000 ? '10,000+ titles available' : `${total.toLocaleString()} titles available`}
            </span>
          </div>

          <button
            type="button"
            className="discoverPickBtn"
            onClick={() => setSurpriseOpen(true)}
            aria-label="Pick one for me"
          >
            <span className="diceIconWrap">
              <Icon name="dice" />
            </span>
            <span>Pick One For Me</span>
          </button>
        </div>

        {/* Search query banner if active search */}
        {q && (
          <div className="discoverSearchBanner">
            <span>Results for “{q}”</span>
            <button
              type="button"
              className="discoverSearchClearBtn"
              onClick={() => setFilters({ q: '' })}
            >
              <Icon name="x" /> Clear search
            </button>
          </div>
        )}

        {/* Loading state for page 1 */}
        {status === 'loading' && items.length === 0 && (
          <section className="discoverGrid" aria-hidden="true">
            {Array.from({ length: 18 }, (_, i) => (
              <span key={i} className="discoverSkel" />
            ))}
          </section>
        )}

        {/* Empty & Error states */}
        {status === 'empty' && (
          <div className="discoverEmptyState">
            <Icon name="film" />
            <p>No titles matched your filters. Try adjusting your filter selection.</p>
            <button
              type="button"
              className="discoverResetBtn"
              onClick={() => setFilters({ genre: '', year: '', rating: '', language: '', length: '', service: '', q: '' })}
            >
              Reset all filters
            </button>
          </div>
        )}

        {status === 'error' && (
          <div className="discoverEmptyState">
            <p>Could not load titles right now. Please try again.</p>
          </div>
        )}

        {/* Media Grid */}
        <section className="discoverGrid">
          {items.map((m) => {
            const isShow = m.show !== undefined ? m.show : type === 'tv' ? 'true' : 'false'
            return (
              <MovieCard
                key={`${isShow === 'true' ? 'tv' : 'movie'}-${m.id}`}
                img={m.img}
                id={m.id}
                show={isShow}
                title={m.title}
                vote={m.vote}
              />
            )
          })}
        </section>

        {/* Loading more skeleton */}
        {status === 'more' && (
          <section className="discoverGrid discoverGrid--loadingMore" aria-hidden="true">
            {Array.from({ length: 6 }, (_, i) => (
              <span key={`more-skel-${i}`} className="discoverSkel" />
            ))}
          </section>
        )}

        {/* Infinite scroll sentinel */}
        {hasMore && status !== 'error' && status !== 'empty' && (
          <div ref={sentinelRef} style={{ height: '30px', width: '100%', pointerEvents: 'none' }} />
        )}
      </main>

      {/* Surprise / Random Title Modal */}
      <SurpriseModal isOpen={surpriseOpen} onClose={() => setSurpriseOpen(false)} />

      <Footer />
    </>
  )
}
