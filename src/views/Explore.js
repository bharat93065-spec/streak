'use client'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useState, useRef } from 'react'
import './Discover.css'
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
      releaseDate: r.release_date || r.first_air_date || '',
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
    <div className="archFilterDropdown">
      <button
        type="button"
        className={`archFilterPill ${isSelected ? 'is-active' : ''} ${isOpen ? 'is-open' : ''}`}
        onClick={(e) => {
          e.stopPropagation()
          onToggle()
        }}
        aria-expanded={isOpen}
      >
        {icon && <Icon name={icon} className="archPillPrefixIcon" />}
        <span className="archPillLabel">{displayLabel}</span>
        {isSelected && allowClear && (
          <span
            className="archPillClearBtn"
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
        <Icon name="chevron-down" className="archPillChevron" />
      </button>

      {isOpen && (
        <>
          {/* Mobile backdrop */}
          <div
            className="archDrawerBackdrop"
            onClick={(e) => {
              e.stopPropagation()
              onToggle()
            }}
            aria-hidden="true"
          />

          <div
            className={`archDropdownMenu ${align === 'right' ? 'align-right' : ''}`}
            role="menu"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="archDrawerHeader">
              <span className="archDrawerTitle">{label.toUpperCase()}</span>
              <button
                type="button"
                className="archDrawerClose"
                onClick={(e) => {
                  e.stopPropagation()
                  onToggle()
                }}
                aria-label="Close"
              >
                <Icon name="x" />
              </button>
            </div>

            <div className="archDrawerList">
              {options.map((opt) => {
                const optVal = opt.value !== undefined ? opt.value : opt.id
                const isOptActive = String(optVal) === String(value || '')
                return (
                  <button
                    type="button"
                    key={optVal || 'all'}
                    className={`archDropdownItem ${isOptActive ? 'is-selected' : ''}`}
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
    if (replace) {
      router.replace(href, { scroll: false })
    } else {
      router.push(href, { scroll: false })
    }
  }

  function goToPage(newPage) {
    if (newPage < 1 || newPage > totalPages || newPage === page) return
    isAppendRef.current = false
    setPage(newPage)
    const next = new URLSearchParams(sp.toString())
    if (newPage === 1) {
      next.delete('page')
    } else {
      next.set('page', String(newPage))
    }
    const pathname = typeof window !== 'undefined' && window.location.pathname.includes('/discover') ? '/discover' : '/browse'
    const queryStr = next.toString()
    router.push(queryStr ? `${pathname}?${queryStr}` : pathname, { scroll: false })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function handleLoadMore() {
    if (!hasMore || status === 'more') return
    isAppendRef.current = true
    setPage((prev) => prev + 1)
  }

  // Close dropdown on outside click
  useEffect(() => {
    const handleGlobalClick = () => setActiveDropdown(null)
    if (activeDropdown) {
      window.addEventListener('click', handleGlobalClick)
      return () => window.removeEventListener('click', handleGlobalClick)
    }
  }, [activeDropdown])

  // Fetch dynamic genre list from TMDB
  useEffect(() => {
    let cancelled = false
    fetch(`${API}/genre/${type}/list`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled && data?.genres) {
          setDynamicGenres([{ id: '', name: 'All Genres' }, ...data.genres])
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [type])

  const staticGenres = type === 'tv' ? TV_GENRES : MOVIE_GENRES
  const currentGenres = dynamicGenres.length > 0 ? dynamicGenres : staticGenres

  // Handle queryKey reset vs page load
  useEffect(() => {
    if (prevQueryKeyRef.current !== queryKey) {
      prevQueryKeyRef.current = queryKey
      setPage(1)
      setItems([])
      setStatus('loading')
    }
  }, [queryKey])

  // Fetch catalog titles
  useEffect(() => {
    let cancelled = false

    async function loadCatalog() {
      if (!isAppendRef.current) {
        setStatus('loading')
      } else {
        setStatus('more')
      }

      try {
        const buildUrl = (p) => {
          if (q) {
            const params = new URLSearchParams({
              query: q,
              page: String(p),
              include_adult: 'false',
            })
            return `${API}/search/${type}?${params}`
          }

          const params = new URLSearchParams({
            page: String(p),
            include_adult: 'false',
            sort_by: sort,
          })

          if (type === 'movie') {
            params.set('include_video', 'false')
            params.set('vote_count.gte', '10')
          } else {
            params.set('vote_count.gte', '5')
          }

          if (genre) params.set('with_genres', genre)

          if (year) {
            if (year === '2010s') {
              params.set(type === 'movie' ? 'primary_release_date.gte' : 'first_air_date.gte', '2010-01-01')
              params.set(type === 'movie' ? 'primary_release_date.lte' : 'first_air_date.lte', '2019-12-31')
            } else if (year === '2000s') {
              params.set(type === 'movie' ? 'primary_release_date.gte' : 'first_air_date.gte', '2000-01-01')
              params.set(type === 'movie' ? 'primary_release_date.lte' : 'first_air_date.lte', '2009-12-31')
            } else if (year === '1990s') {
              params.set(type === 'movie' ? 'primary_release_date.gte' : 'first_air_date.gte', '1990-01-01')
              params.set(type === 'movie' ? 'primary_release_date.lte' : 'first_air_date.lte', '1999-12-31')
            } else if (year === 'older') {
              params.set(type === 'movie' ? 'primary_release_date.lte' : 'first_air_date.lte', '1989-12-31')
            } else {
              params.set(type === 'movie' ? 'primary_release_year' : 'first_air_date_year', year)
            }
          }

          if (rating) params.set('vote_average.gte', rating)
          if (language) params.set('with_original_language', language)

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

          if (service) {
            params.set('with_watch_providers', service)
            params.set('watch_region', 'US')
          }

          if (type === 'tv' && !genre) {
            params.set('without_genres', '10763,10767,10766')
          }

          return `${API}/discover/${type}?${params}`
        }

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
      <main className="archDiscoverPage">
        <div className="archDiscoverContainer">
          {/* Top Row: Back button & Live Catalog Indicator */}
          <div className="archDiscoverTopRow">
            <button
              type="button"
              className="archDiscoverBackBtn"
              onClick={() => window.history.back()}
              aria-label="Go Back"
            >
              <Icon name="chevron-left" />
              <span>BACK</span>
            </button>
            <div className="archDiscoverLiveBadge">
              <span className="archStatusPulseDot" />
              <span>CATALOG INDEX // LIVE</span>
            </div>
          </div>

          {/* Header */}
          <div className="archDiscoverHeader">
            <span className="archDiscoverEyebrow">CATALOG // EXPLORATION ENGINE</span>
            <h1 className="archDiscoverTitle">DISCOVER</h1>
            <p className="archDiscoverSubtitle">
              Filter global titles across genres, release years, community ratings, and platforms.
            </p>
          </div>

          {/* Control Toolbar: Media Segment + Actions */}
          <div className="archDiscoverToolbar">
            {/* Media Segment Tabs */}
            <div className="archDiscoverSegment" role="tablist" aria-label="Media type">
              <button
                type="button"
                className={`archDiscoverSegmentBtn ${type === 'movie' ? 'is-active' : ''}`}
                onClick={() => setFilters({ type: 'movie' })}
                role="tab"
                aria-selected={type === 'movie'}
              >
                <Icon name="film" />
                <span>MOVIES</span>
              </button>
              <button
                type="button"
                className={`archDiscoverSegmentBtn ${type === 'tv' ? 'is-active' : ''}`}
                onClick={() => setFilters({ type: 'tv' })}
                role="tab"
                aria-selected={type === 'tv'}
              >
                <Icon name="tv" />
                <span>SERIES</span>
              </button>
            </div>

            <div className="archDiscoverToolbarRight">
              <button
                type="button"
                className="archDiscoverPickBtn"
                onClick={() => setSurpriseOpen(true)}
                aria-label="Pick one for me"
                title="Surprise me with a random title"
              >
                <Icon name="dice" />
                <span>SURPRISE ME</span>
              </button>

              {/* Sort Dropdown */}
              <div className="archDiscoverSortWrapper">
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
          <div className="archDiscoverFilterRow">
            <div className="archDiscoverFilterScroll">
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
                  className="archDiscoverResetFilterBtn"
                  onClick={() => setFilters({ genre: '', year: '', rating: '', language: '', length: '', service: '' })}
                  title="Reset all filters"
                >
                  <Icon name="x" />
                  <span>RESET ALL</span>
                </button>
              )}
            </div>

            <div className="archDiscoverTitleCount">
              <span className="archStatusPulseDot" aria-hidden="true" />
              <span className="archCountNumber">
                {total >= 10000 ? '10,000+ TITLES' : `${total.toLocaleString()} TITLES`}
              </span>
            </div>
          </div>

          {/* Search query banner if active search */}
          {q && (
            <div className="archDiscoverSearchBanner">
              <span>Results for “{q}”</span>
              <button
                type="button"
                className="archDiscoverSearchClearBtn"
                onClick={() => setFilters({ q: '' })}
              >
                <Icon name="x" /> Clear search
              </button>
            </div>
          )}

          {/* Loading state for page 1 */}
          {status === 'loading' && items.length === 0 && (
            <div className="archMediaGrid" aria-hidden="true">
              {Array.from({ length: 18 }, (_, i) => (
                <span key={i} className="archSkel" />
              ))}
            </div>
          )}

          {/* Empty & Error states */}
          {status === 'empty' && (
            <div className="archEmptyCard">
              <Icon name="film" />
              <h3 className="archEmptyTitle">NO MATCHING TITLES</h3>
              <p className="archEmptyDesc">No titles matched your filters. Try adjusting your filter selection.</p>
              <button
                type="button"
                className="archResetQueryBtn"
                onClick={() => setFilters({ genre: '', year: '', rating: '', language: '', length: '', service: '', q: '' })}
              >
                RESET ALL FILTERS
              </button>
            </div>
          )}

          {status === 'error' && (
            <div className="archEmptyCard">
              <p className="archEmptyDesc">Could not load titles right now. Please try again.</p>
            </div>
          )}

          {/* Media Grid */}
          <section className="archMediaGrid" id="discoverResults">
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
                  releaseDate={m.releaseDate}
                />
              )
            })}
          </section>

          {/* Loading more skeleton */}
          {status === 'more' && (
            <div className="archMediaGrid archMediaGrid--loadingMore" aria-hidden="true">
              {Array.from({ length: 6 }, (_, i) => (
                <span key={`more-skel-${i}`} className="archSkel" />
              ))}
            </div>
          )}

          {/* Pagination & Load More Controls */}
          {status !== 'empty' && status !== 'error' && items.length > 0 && (
            <div className="archDiscoverPaginationSection" id="discoverPagination">
              {/* Load More Button */}
              {hasMore ? (
                <div className="archDiscoverLoadMoreWrap">
                  <button
                    type="button"
                    className="archDiscoverLoadMoreBtn"
                    onClick={handleLoadMore}
                    disabled={status === 'more'}
                    aria-label="Load more titles"
                  >
                    {status === 'more' ? (
                      <>
                        <span className="archSearchSpinner" style={{ position: 'static', transform: 'none' }} aria-hidden="true" />
                        <span>LOADING MORE...</span>
                      </>
                    ) : (
                      <>
                        <Icon name="chevron-down" />
                        <span>LOAD MORE TITLES</span>
                      </>
                    )}
                  </button>
                  <span className="archDiscoverLoadMoreCount">
                    SHOWING {items.length} OF {total >= 10000 ? '10,000+' : total.toLocaleString()} TITLES
                  </span>
                </div>
              ) : (
                <div className="archDiscoverEndOfResults">
                  <div className="archDiscoverEndBadge">
                    <Icon name="check" />
                    <span>END OF CATALOG ({items.length.toLocaleString()} TITLES)</span>
                  </div>
                  <button
                    type="button"
                    className="archDiscoverBackToTopBtn"
                    onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                  >
                    <Icon name="chevron-up" />
                    <span>BACK TO TOP</span>
                  </button>
                </div>
              )}

              {/* Numbered Pagination Row */}
              {totalPages > 1 && (
                <nav className="archDiscoverPaginationNav" aria-label="Catalog pages">
                  <div className="archDiscoverPaginationInfo">
                    <span>PAGE <strong>{page}</strong> / <strong>{totalPages}</strong></span>
                  </div>

                  <div className="archDiscoverPaginationPills">
                    <button
                      type="button"
                      className="archPageBtn archPageNavBtn"
                      onClick={() => goToPage(page - 1)}
                      disabled={page <= 1 || status === 'more'}
                      aria-label="Previous page"
                    >
                      <Icon name="chevron-left" />
                      <span>PREV</span>
                    </button>

                    {getPaginationRange(page, totalPages).map((pItem, idx) => {
                      if (pItem === '...') {
                        return (
                          <span key={`ellipsis-${idx}`} className="archPageEllipsis" aria-hidden="true">
                            &hellip;
                          </span>
                        )
                      }
                      const isCurrent = pItem === page
                      return (
                        <button
                          type="button"
                          key={`page-${pItem}`}
                          className={`archPageBtn ${isCurrent ? 'is-active' : ''}`}
                          onClick={() => goToPage(pItem)}
                          disabled={status === 'more'}
                          aria-current={isCurrent ? 'page' : undefined}
                          aria-label={`Page ${pItem}`}
                        >
                          {pItem}
                        </button>
                      )
                    })}

                    <button
                      type="button"
                      className="archPageBtn archPageNavBtn"
                      onClick={() => goToPage(page + 1)}
                      disabled={page >= totalPages || status === 'more'}
                      aria-label="Next page"
                    >
                      <span>NEXT</span>
                      <Icon name="chevron-right" />
                    </button>
                  </div>
                </nav>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Surprise / Random Title Modal */}
      <SurpriseModal isOpen={surpriseOpen} onClose={() => setSurpriseOpen(false)} />

      <Footer />
    </>
  )
}
