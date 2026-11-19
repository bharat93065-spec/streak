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
  { value: '', label: 'All Platforms' },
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

function toCards(results) {
  return (results || [])
    .filter(
      (r) =>
        (r.poster_path || r.backdrop_path) &&
        !r.adult &&
        (r.media_type ? r.media_type === 'movie' || r.media_type === 'tv' : true)
    )
    .map((r) => ({
      img: r.poster_path || r.backdrop_path,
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

function getPaginationRange(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1)
  }
  if (currentPage <= 4) {
    return [1, 2, 3, 4, 5, '...', totalPages]
  }
  if (currentPage >= totalPages - 3) {
    return [1, '...', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages]
  }
  return [1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages]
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

  const rawPage = parseInt(sp.get('page') || '1', 10)
  const initialPage = isNaN(rawPage) || rawPage < 1 ? 1 : rawPage

  const [items, setItems] = useState([])
  const [page, setPage] = useState(initialPage)
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(10000)
  const [hasMore, setHasMore] = useState(true)
  const [status, setStatus] = useState('loading')
  const [dynamicGenres, setDynamicGenres] = useState([])
  const [activeDropdown, setActiveDropdown] = useState(null)
  const [surpriseOpen, setSurpriseOpen] = useState(false)

  const isAppendRef = useRef(false)
  const queryKey = useMemo(
    () => `${type}|${q}|${genre}|${year}|${rating}|${language}|${length}|${service}|${sort}`,
    [type, q, genre, year, rating, language, length, service, sort]
  )
  const prevQueryKeyRef = useRef(queryKey)

  function setFilters(patch, replace = true) {
    const next = new URLSearchParams(sp.toString())
    if (!('page' in patch)) {
      next.delete('page')
    }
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
    const queryStr = next.toString()
    const href = queryStr ? `${pathname}?${queryStr}` : pathname
    if (replace) router.replace(href, { scroll: false })
    else router.push(href, { scroll: false })
  }

  function handleLoadMore() {
    if (status === 'more' || !hasMore || status === 'loading') return
    isAppendRef.current = true
    const nextPage = page + 1
    setPage(nextPage)

    const next = new URLSearchParams(sp.toString())
    if (nextPage > 1) {
      next.set('page', String(nextPage))
    } else {
      next.delete('page')
    }
    const pathname = typeof window !== 'undefined' && window.location.pathname.includes('/discover') ? '/discover' : '/browse'
    const queryStr = next.toString()
    const newUrl = queryStr ? `${pathname}?${queryStr}` : pathname
    if (typeof window !== 'undefined' && window.history?.replaceState) {
      window.history.replaceState(null, '', newUrl)
    }
  }

  function goToPage(targetPage) {
    if (
      targetPage < 1 ||
      targetPage > totalPages ||
      (targetPage === page && items.length > 0 && !isAppendRef.current) ||
      status === 'more'
    ) {
      return
    }
    isAppendRef.current = false
    setPage(targetPage)
    setItems([])
    setStatus('loading')
    setFilters({ page: targetPage > 1 ? String(targetPage) : '' })

    if (typeof window !== 'undefined') {
      const gridEl = document.getElementById('discoverResults')
      if (gridEl) {
        const topOffset = gridEl.getBoundingClientRect().top + window.scrollY - 80
        window.scrollTo({ top: Math.max(0, topOffset), behavior: 'smooth' })
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
    }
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
    if (prevQueryKeyRef.current !== queryKey) {
      prevQueryKeyRef.current = queryKey
      isAppendRef.current = false
      setPage(1)
      setItems([])
      setHasMore(true)
    }
  }, [queryKey])

  // Sync with browser back/forward buttons (URL popstate/sp changes)
  useEffect(() => {
    const rawP = parseInt(sp.get('page') || '1', 10)
    const validP = isNaN(rawP) || rawP < 1 ? 1 : rawP
    if (!isAppendRef.current && validP !== page) {
      setPage(validP)
      setItems([])
      setStatus('loading')
    }
  }, [sp, page])

  // Catalog loading
  useEffect(() => {
    let cancelled = false

    async function loadCatalog() {
      if (prevQueryKeyRef.current !== queryKey) {
        prevQueryKeyRef.current = queryKey
        if (page !== 1) {
          isAppendRef.current = false
          setPage(1)
          return
        }
      }

      setStatus(isAppendRef.current ? 'more' : 'loading')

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

        // Fetch 3 pages (60 items) per load to cleanly fill 6, 5, 4, 3, or 2-column grids with zero empty slots
        const p1 = (page - 1) * 3 + 1
        const p2 = p1 + 1
        const p3 = p1 + 2

        const [res1, res2, res3] = await Promise.all([
          fetch(buildUrl(p1)),
          fetch(buildUrl(p2)).catch(() => null),
          fetch(buildUrl(p3)).catch(() => null),
        ])

        if (!res1.ok) throw new Error('Failed to fetch')
        const data1 = await res1.json()
        const data2 = res2 && res2.ok ? await res2.json().catch(() => ({ results: [] })) : { results: [] }
        const data3 = res3 && res3.ok ? await res3.json().catch(() => ({ results: [] })) : { results: [] }

        if (cancelled) return

        const combinedResults = [
          ...(data1.results || []),
          ...(data2.results || []),
          ...(data3.results || []),
        ]
        const next = toCards(combinedResults)
        const totalCount = data1.total_results || 0
        const tmdbTotalPages = data1.total_pages || 1
        const appTotalPages = Math.max(1, Math.min(166, Math.ceil(tmdbTotalPages / 3)))

        setTotal(totalCount)
        setTotalPages(appTotalPages)
        setHasMore(p3 < Math.min(500, tmdbTotalPages) && next.length > 0)

        const wasAppend = isAppendRef.current
        isAppendRef.current = false

        setItems((prev) => {
          if (wasAppend) {
            const seen = new Set(prev.map((item) => `${item.show || type}-${item.id}`))
            const uniqueNext = next.filter((item) => !seen.has(`${item.show || type}-${item.id}`))
            return [...prev, ...uniqueNext]
          }
          return next
        })

        if (next.length === 0 && !wasAppend) {
          setStatus('empty')
        } else {
          setStatus('ok')
        }
      } catch {
        if (!cancelled) {
          isAppendRef.current = false
          if (page === 1) {
            setStatus('error')
          } else {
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

  // Active labels for dropdown pills
  const activeGenreLabel = currentGenres.find((g) => String(g.id) === String(genre))?.label || currentGenres.find((g) => String(g.id) === String(genre))?.name
  const activeYearLabel = YEARS.find((y) => y.value === year)?.label
  const activeRatingLabel = RATINGS.find((r) => r.value === rating)?.label?.replace('★ ', '')
  const activeLangLabel = LANGUAGES.find((l) => l.value === language)?.label
  const activeLengthLabel = LENGTHS.find((len) => len.value === length)?.label
  const activeServiceLabel = SERVICES.find((s) => s.value === service)?.label
  const activeSortLabel = SORTS.find((s) => s.value === sort)?.label || 'Most popular'

  const hasActiveFilters = Boolean(genre || year || rating || language || length || service)

  const toggleDropdown = (name) => {
    setActiveDropdown((prev) => (prev === name ? null : name))
  }

  return (
    <>
      <Header />
      <main className="discoverPage">
        {/* Modern Clean Cinema Hero */}
        <header className="discoverHero">
          <div className="discoverHeroGlow" aria-hidden="true" />
          <div className="discoverHeroContent">
            <h1 className="discoverHeroTitle">Explore &amp; Discover</h1>
            <p className="discoverHeroSubtitle">
              Browse movies and TV series across genres, release years, ratings, and streaming platforms.
            </p>
          </div>
        </header>

        {/* Control Toolbar: Media Segment + Actions (Pick One + Sort) */}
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

          <div className="discoverToolbarRight">
            <button
              type="button"
              className="discoverPickBtn"
              onClick={() => setSurpriseOpen(true)}
              aria-label="Pick one for me"
              title="Surprise me with a random title"
            >
              <span className="diceIconWrap">
                <Icon name="dice" />
              </span>
              <span>Pick One For Me</span>
            </button>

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
        </div>

        {/* Filter Pills Bar + Live Count Row */}
        <div className="discoverFilterRow">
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
              label="Platform"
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

          <div className="discoverTitleCount">
            <span className="countPulseDot" aria-hidden="true" />
            <span className="countNumber">
              {total >= 10000 ? '10,000+ titles available' : `${total.toLocaleString()} titles available`}
            </span>
          </div>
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
        <section className="discoverGrid" id="discoverResults">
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

        {/* Pagination & Load More Controls */}
        {status !== 'empty' && status !== 'error' && items.length > 0 && (
          <div className="discoverPaginationSection" id="discoverPagination">
            {/* Load More Button */}
            {hasMore ? (
              <div className="discoverLoadMoreWrap">
                <button
                  type="button"
                  className="discoverLoadMoreBtn"
                  onClick={handleLoadMore}
                  disabled={status === 'more'}
                  aria-label="Load more titles"
                >
                  {status === 'more' ? (
                    <>
                      <span className="discoverLoadMoreSpinner" aria-hidden="true" />
                      <span>Loading more titles…</span>
                    </>
                  ) : (
                    <>
                      <Icon name="chevron-down" className="discoverLoadMoreIcon" />
                      <span>Load More Titles</span>
                    </>
                  )}
                </button>
                <span className="discoverLoadMoreCount">
                  Showing {items.length} of {total >= 10000 ? '10,000+' : total.toLocaleString()} titles
                </span>
              </div>
            ) : (
              <div className="discoverEndOfResults">
                <div className="discoverEndBadge">
                  <Icon name="check" />
                  <span>You&apos;ve reached the end of the catalog ({items.length.toLocaleString()} titles)</span>
                </div>
                <button
                  type="button"
                  className="discoverBackToTopBtn"
                  onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                >
                  <Icon name="chevron-up" />
                  <span>Back to top</span>
                </button>
              </div>
            )}

            {/* Numbered Pagination Row */}
            {totalPages > 1 && (
              <nav className="discoverPaginationNav" aria-label="Catalog pages">
                <div className="discoverPaginationInfo">
                  <span>Page <strong>{page}</strong> of <strong>{totalPages}</strong></span>
                </div>

                <div className="discoverPaginationPills">
                  {/* Previous Page Button */}
                  <button
                    type="button"
                    className="discoverPageBtn discoverPageNavBtn"
                    onClick={() => goToPage(page - 1)}
                    disabled={page <= 1 || status === 'more'}
                    aria-label="Previous page"
                  >
                    <Icon name="chevron-left" />
                    <span>Prev</span>
                  </button>

                  {/* Page Numbers */}
                  {getPaginationRange(page, totalPages).map((pItem, idx) => {
                    if (pItem === '...') {
                      return (
                        <span key={`ellipsis-${idx}`} className="discoverPageEllipsis" aria-hidden="true">
                          &hellip;
                        </span>
                      )
                    }
                    const isCurrent = pItem === page
                    return (
                      <button
                        type="button"
                        key={`page-${pItem}`}
                        className={`discoverPageBtn ${isCurrent ? 'is-active' : ''}`}
                        onClick={() => goToPage(pItem)}
                        disabled={status === 'more'}
                        aria-current={isCurrent ? 'page' : undefined}
                        aria-label={`Page ${pItem}`}
                      >
                        {pItem}
                      </button>
                    )
                  })}

                  {/* Next Page Button */}
                  <button
                    type="button"
                    className="discoverPageBtn discoverPageNavBtn"
                    onClick={() => goToPage(page + 1)}
                    disabled={page >= totalPages || status === 'more'}
                    aria-label="Next page"
                  >
                    <span>Next</span>
                    <Icon name="chevron-right" />
                  </button>
                </div>
              </nav>
            )}
          </div>
        )}
      </main>

      {/* Surprise / Random Title Modal */}
      <SurpriseModal isOpen={surpriseOpen} onClose={() => setSurpriseOpen(false)} />

      <Footer />
    </>
  )
}
