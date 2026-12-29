'use client'
import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import './Search.css'
import MovieCard from '../Components/MovieCard'
import Icon from '../Components/Icon'
import Header from '../Components/Header'
import Footer from '../Components/Footer'
import PersonModal from '../Components/PersonModal'
import { smartSearch, normalizeCard } from '../lib/searchUtils'

const API = '/api/tmdb'

const POPULAR_SEARCHES = [
  'Stranger Things',
  'The Batman',
  'Rings of Power',
  'Godzilla',
  'Spider-Man',
  'Demon Slayer',
  'Oppenheimer',
  'Interstellar',
]

function toCards(results) {
  return (results || [])
    .map(normalizeCard)
    .filter(Boolean)
}

export default function Search() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const initialQ = searchParams.get('q') || ''

  const [query, setQuery] = useState(initialQ)
  const [filterType, setFilterType] = useState('all') // 'all' | 'movie' | 'tv' | 'people'
  const [trending, setTrending] = useState([])
  const [loadingTrending, setLoadingTrending] = useState(true)
  const [results, setResults] = useState([])
  const [people, setPeople] = useState([])
  const [selectedPersonId, setSelectedPersonId] = useState(null)
  const [isSearching, setIsSearching] = useState(false)
  const [hasSearched, setHasSearched] = useState(Boolean(initialQ.trim()))

  const inputRef = useRef(null)
  const debounceTimerRef = useRef(null)
  const searchCacheRef = useRef(new Map())
  const activeAbortControllerRef = useRef(null)
  const searchSeqRef = useRef(0)

  // Smart search logic with cancellation & racing prevention
  const performSearch = useCallback(async (searchTerm) => {
    const q = searchTerm.trim()
    if (!q) {
      if (activeAbortControllerRef.current) activeAbortControllerRef.current.abort()
      setResults([])
      setPeople([])
      setIsSearching(false)
      setHasSearched(false)
      return
    }

    const cacheKey = q.toLowerCase()
    if (searchCacheRef.current.has(cacheKey)) {
      const cached = searchCacheRef.current.get(cacheKey)
      setResults(cached.results || [])
      setPeople(cached.people || [])
      setIsSearching(false)
      setHasSearched(true)
      return
    }

    if (activeAbortControllerRef.current) {
      activeAbortControllerRef.current.abort()
    }
    const controller = new AbortController()
    activeAbortControllerRef.current = controller

    const currentSeq = ++searchSeqRef.current
    setIsSearching(true)

    try {
      const { results: smartTitles, people: smartPeople } = await smartSearch(q, {
        signal: controller.signal,
        filter: 'all',
      })

      if (currentSeq !== searchSeqRef.current) return

      searchCacheRef.current.set(cacheKey, { results: smartTitles, people: smartPeople })
      setResults(smartTitles)
      setPeople(smartPeople)
      setHasSearched(true)
    } catch (err) {
      if (err.name === 'AbortError') return
      if (currentSeq === searchSeqRef.current) {
        setResults([])
        setPeople([])
      }
    } finally {
      if (currentSeq === searchSeqRef.current) {
        setIsSearching(false)
      }
    }
  }, [])

  // Focus input on desktop & keyboard shortcuts (Cmd+K, Ctrl+K, or /)
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth > 768) {
      inputRef.current?.focus()
    }

    function handleKeyDown(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        inputRef.current?.focus()
        inputRef.current?.select()
      } else if (
        e.key === '/' &&
        document.activeElement !== inputRef.current &&
        !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)
      ) {
        e.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  // Track initial mount to prevent race conditions with URL state
  const initialMountRef = useRef(false)

  // Sync with initial URL parameter safely on mount and external navigations
  useEffect(() => {
    if (!initialMountRef.current) {
      initialMountRef.current = true
      if (initialQ) {
        setQuery(initialQ)
        performSearch(initialQ)
      }
      return
    }

    if (initialQ && initialQ !== query) {
      setQuery(initialQ)
      performSearch(initialQ)
    }
  }, [initialQ, performSearch])

  // Load trending items on mount
  useEffect(() => {
    let cancelled = false
    async function loadTrending() {
      try {
        setLoadingTrending(true)
        const [d1Res, d2Res, d3Res, d4Res, w1Res, w2Res] = await Promise.all([
          fetch(`${API}/trending/all/day?page=1`),
          fetch(`${API}/trending/all/day?page=2`).catch(() => null),
          fetch(`${API}/trending/all/day?page=3`).catch(() => null),
          fetch(`${API}/trending/all/day?page=4`).catch(() => null),
          fetch(`${API}/trending/all/week?page=1`).catch(() => null),
          fetch(`${API}/trending/all/week?page=2`).catch(() => null),
        ])

        const [d1, d2, d3, d4, w1, w2] = await Promise.all([
          d1Res && d1Res.ok ? d1Res.json().catch(() => ({ results: [] })) : { results: [] },
          d2Res && d2Res.ok ? d2Res.json().catch(() => ({ results: [] })) : { results: [] },
          d3Res && d3Res.ok ? d3Res.json().catch(() => ({ results: [] })) : { results: [] },
          d4Res && d4Res.ok ? d4Res.json().catch(() => ({ results: [] })) : { results: [] },
          w1Res && w1Res.ok ? w1Res.json().catch(() => ({ results: [] })) : { results: [] },
          w2Res && w2Res.ok ? w2Res.json().catch(() => ({ results: [] })) : { results: [] },
        ])

        if (cancelled) return

        const combined = [
          ...(d1.results || []),
          ...(d2.results || []),
          ...(d3.results || []),
          ...(d4.results || []),
          ...(w1.results || []),
          ...(w2.results || []),
        ]
        const cards = toCards(combined)

        const seen = new Set()
        const unique = cards.filter((item) => {
          const key = `${item.type}-${item.id}`
          if (seen.has(key)) return false
          seen.add(key)
          return true
        })

        const targetCount = unique.length >= 60 ? 60 : Math.floor(unique.length / 6) * 6 || unique.length
        setTrending(unique.slice(0, targetCount))
      } catch {
        // Fallback gracefully
      } finally {
        if (!cancelled) setLoadingTrending(false)
      }
    }

    loadTrending()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)

    const trimmed = query.trim()
    if (!trimmed) {
      setResults([])
      setIsSearching(false)
      setHasSearched(false)
      if (initialMountRef.current && typeof window !== 'undefined' && window.location.search) {
        window.history.replaceState(null, '', '/search')
      }
      return
    }

    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', `/search?q=${encodeURIComponent(trimmed)}`)
    }

    setIsSearching(true)
    debounceTimerRef.current = setTimeout(() => {
      performSearch(trimmed)
    }, 220)

    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)
    }
  }, [query, performSearch])

  function clearSearch() {
    if (activeAbortControllerRef.current) activeAbortControllerRef.current.abort()
    setQuery('')
    setResults([])
    setPeople([])
    setHasSearched(false)
    setIsSearching(false)
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '/search')
    }
    inputRef.current?.focus()
  }

  const handleSubmit = useCallback((e) => {
    e?.preventDefault?.()
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)

    const liveText = (inputRef.current?.value ?? query ?? '').trim()
    if (!liveText) {
      inputRef.current?.focus()
      return
    }

    if (liveText !== query) {
      setQuery(liveText)
    }
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', `/search?q=${encodeURIComponent(liveText)}`)
    }
    performSearch(liveText)
  }, [query, performSearch])

  // Filtered results
  const filteredResults = useMemo(() => {
    if (filterType === 'all') return results
    if (filterType === 'movie') return results.filter((r) => r.type === 'movie')
    if (filterType === 'tv') return results.filter((r) => r.type === 'tv')
    if (filterType === 'people') return []
    return results
  }, [results, filterType])

  const movieCount = useMemo(() => results.filter((r) => r.type === 'movie').length, [results])
  const tvCount = useMemo(() => results.filter((r) => r.type === 'tv').length, [results])
  const peopleCount = people.length
  const totalCount = results.length + peopleCount

  return (
    <>
      <Header />
      <main className="archSearchPage">
        <div className="archSearchContainer">
          {/* Top Breadcrumb & Live Indicator */}
          <div className="archSearchTopRow">
            <button
              type="button"
              className="archSearchBackBtn"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  let sameOriginRef = false
                  try {
                    sameOriginRef = Boolean(document.referrer && new URL(document.referrer).origin === window.location.origin)
                  } catch {}
                  if ((window.__4movieCanGoBack || sameOriginRef) && window.history.length > 1) {
                    router.back()
                    return
                  }
                }
                router.push('/')
              }}
              aria-label="Go Back"
            >
              <Icon name="chevron-left" />
              <span>BACK</span>
            </button>
            <div className="archSearchLiveBadge">
              <span className="archStatusPulseDot" />
              <span>CATALOG READY</span>
            </div>
          </div>

          {/* Architectural Header */}
          <header className="archSearchHeader">
            <span className="archSearchEyebrow">CATALOG // QUERY ENGINE</span>
            <h1 className="archSearchTitle">SEARCH</h1>
            <p className="archSearchSubtitle">
              Search across thousands of movies, TV series, anime, actors, and directors.
            </p>
          </header>

          {/* Search Input Box */}
          <form
            className="archSearchBarWrapper"
            action="javascript:void(0)"
            onSubmit={handleSubmit}
            role="search"
          >
            <div className="archSearchBarInputBox">
              <span className="archSearchInputIcon">
                <Icon name="search" />
              </span>
              <input
                ref={inputRef}
                type="text"
                name="q"
                className="archSearchInputField"
                placeholder="Type to search movies, series, cast..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleSubmit(e)
                  }
                }}
                autoComplete="off"
                spellCheck="false"
                aria-label="Search movies, TV shows, anime, people"
              />
              {isSearching && <span className="archSearchSpinner" aria-hidden="true" />}
              {query && !isSearching && (
                <button
                  type="button"
                  className="archSearchClearBtn"
                  onClick={clearSearch}
                  aria-label="Clear search text"
                  title="Clear"
                >
                  <Icon name="x" />
                </button>
              )}
              {!query && (
                <div className="archSearchKeyBadge" aria-hidden="true">
                  <span>/</span>
                </div>
              )}
            </div>
          </form>

          {/* Quick Trending Suggestions (When Query is Empty) */}
          {!query && (
            <div className="archSearchSuggestionsRow">
              <span className="archSuggestionsLabel">TRENDING QUERIES:</span>
              <div className="archSuggestionsList">
                {POPULAR_SEARCHES.map((term) => (
                  <button
                    key={term}
                    type="button"
                    className="archSuggestionTag"
                    onClick={() => {
                      setQuery(term)
                      performSearch(term)
                    }}
                  >
                    <span># {term.toUpperCase()}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Filter Tabs (When Query is Active) */}
          {query.trim().length > 0 && (results.length > 0 || people.length > 0) && (
            <nav className="archSearchFilterTabs" aria-label="Filter results">
              <button
                type="button"
                className={`archSearchFilterBtn ${filterType === 'all' ? 'is-active' : ''}`}
                onClick={() => setFilterType('all')}
              >
                <span>ALL</span>
                <span className="archFilterCount">{totalCount}</span>
              </button>
              {movieCount > 0 && (
                <button
                  type="button"
                  className={`archSearchFilterBtn ${filterType === 'movie' ? 'is-active' : ''}`}
                  onClick={() => setFilterType('movie')}
                >
                  <Icon name="film" />
                  <span>MOVIES</span>
                  <span className="archFilterCount">{movieCount}</span>
                </button>
              )}
              {tvCount > 0 && (
                <button
                  type="button"
                  className={`archSearchFilterBtn ${filterType === 'tv' ? 'is-active' : ''}`}
                  onClick={() => setFilterType('tv')}
                >
                  <Icon name="tv" />
                  <span>SERIES</span>
                  <span className="archFilterCount">{tvCount}</span>
                </button>
              )}
              {peopleCount > 0 && (
                <button
                  type="button"
                  className={`archSearchFilterBtn ${filterType === 'people' ? 'is-active' : ''}`}
                  onClick={() => setFilterType('people')}
                >
                  <Icon name="user" />
                  <span>PEOPLE</span>
                  <span className="archFilterCount">{peopleCount}</span>
                </button>
              )}
            </nav>
          )}

          {/* Query Results Section */}
          {query.trim().length > 0 && (
            <section className="archResultsSection">
              <div className="archResultsHeader">
                <div className="archResultsMeta">
                  <span className="archResultsTag">QUERY RESULT</span>
                  <h2 className="archResultsQuery">
                    {isSearching && results.length === 0 && people.length === 0
                      ? `Searching for "${query}"...`
                      : (filteredResults.length > 0 || (filterType === 'people' && people.length > 0))
                        ? `"${query}"`
                        : `No matches for "${query}"`}
                  </h2>
                </div>
                {(filteredResults.length > 0 || people.length > 0) && !isSearching && (
                  <span className="archResultsTotalBadge">
                    {filterType === 'people'
                      ? `${people.length} ${people.length === 1 ? 'PERSON' : 'PEOPLE'}`
                      : `${filteredResults.length} ${filteredResults.length === 1 ? 'RECORD' : 'RECORDS'}`}
                  </span>
                )}
              </div>

              {/* People & Cast Row */}
              {people.length > 0 && (filterType === 'all' || filterType === 'people') && (
                <div className="archPeoplePanel">
                  <span className="archPeopleEyebrow">CAST &amp; CREW MATCHES</span>
                  <div className="archPeopleScroll">
                    {people.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className="archPersonCard"
                        onClick={() => setSelectedPersonId(p.id)}
                      >
                        {p.profile_path ? (
                          <img
                            src={`https://image.tmdb.org/t/p/w185${p.profile_path}`}
                            alt={p.name}
                            className="archPersonAvatar"
                            loading="lazy"
                          />
                        ) : (
                          <div className="archPersonAvatar archPersonPlaceholder">
                            <Icon name="user" />
                          </div>
                        )}
                        <div className="archPersonMeta">
                          <span className="archPersonName">{p.name}</span>
                          <span className="archPersonRole">{p.department || 'Cast'}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Loading Skeletons */}
              {isSearching && results.length === 0 && people.length === 0 ? (
                <div className="archMediaGrid" aria-hidden="true">
                  {Array.from({ length: 12 }, (_, i) => (
                    <span key={i} className="archSkel" />
                  ))}
                </div>
              ) : filteredResults.length > 0 ? (
                <div className="archMediaGrid">
                  {filteredResults.map((item) => (
                    <MovieCard
                      key={`${item.type}-${item.id}`}
                      id={item.id}
                      img={item.img}
                      title={item.title}
                      vote={item.vote}
                      releaseDate={item.releaseDate}
                      show={item.type === 'tv' ? 'true' : 'false'}
                    />
                  ))}
                </div>
              ) : hasSearched && !isSearching && filterType !== 'people' && people.length === 0 ? (
                <div className="archEmptyCard">
                  <Icon name="film" />
                  <h3 className="archEmptyTitle">NO MATCHING RECORDS</h3>
                  <p className="archEmptyDesc">
                    We couldn't locate any movies or series matching “{query}”. Verify spelling or try broader terms.
                  </p>
                  <button type="button" className="archResetQueryBtn" onClick={clearSearch}>
                    CLEAR SEARCH
                  </button>
                </div>
              ) : null}
            </section>
          )}

          {/* Empty Query: Trending Section */}
          {!query.trim() && (
            <section className="archTrendingSection">
              <div className="archTrendingHeader">
                <div>
                  <span className="archTrendingEyebrow">LIVE INDEX // POPULAR</span>
                  <h2 className="archTrendingTitle">TRENDING NOW</h2>
                  <p className="archTrendingSubtitle">Most streamed movies and series across the network today.</p>
                </div>
                <div className="archTrendingCountBadge">
                  <span className="archStatusPulseDot" />
                  <span>TOP {trending.length || 60}</span>
                </div>
              </div>

              {loadingTrending && trending.length === 0 ? (
                <div className="archMediaGrid" aria-hidden="true">
                  {Array.from({ length: 12 }, (_, i) => (
                    <span key={i} className="archSkel" />
                  ))}
                </div>
              ) : (
                <div className="archMediaGrid">
                  {trending.map((item) => (
                    <MovieCard
                      key={`${item.type}-${item.id}`}
                      id={item.id}
                      img={item.img}
                      title={item.title}
                      vote={item.vote}
                      releaseDate={item.releaseDate}
                      show={item.type === 'tv' ? 'true' : 'false'}
                    />
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </main>

      {/* Person Bio & Credits Modal */}
      {selectedPersonId && (
        <PersonModal
          personId={selectedPersonId}
          onClose={() => setSelectedPersonId(null)}
        />
      )}

      <Footer />
    </>
  )
}
