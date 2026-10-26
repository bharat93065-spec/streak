'use client'
import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import MovieCard from '../Components/MovieCard'
import Icon from '../Components/Icon'
import Header from '../Components/Header'
import Footer from '../Components/Footer'

const API = '/api/tmdb'
const KEY = '84120436235fe71398e95a662f44db8b'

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
      type: r.media_type || (r.title ? 'movie' : 'tv'),
      year: (r.release_date || r.first_air_date || '').slice(0, 4),
    }))
}

export default function Search() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const initialQ = searchParams.get('q') || ''

  const [query, setQuery] = useState(initialQ)
  const [filterType, setFilterType] = useState('all') // 'all' | 'movie' | 'tv'
  const [trending, setTrending] = useState([])
  const [loadingTrending, setLoadingTrending] = useState(true)
  const [results, setResults] = useState([])
  const [isSearching, setIsSearching] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)

  const inputRef = useRef(null)
  const debounceTimerRef = useRef(null)
  const searchCacheRef = useRef(new Map())

  // Focus input on desktop
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth > 768) {
      inputRef.current?.focus()
    }
  }, [])

  // Sync with initial URL parameter
  useEffect(() => {
    setQuery(initialQ)
  }, [initialQ])

  // Load trending items on mount
  useEffect(() => {
    let cancelled = false
    async function loadTrending() {
      try {
        setLoadingTrending(true)
        const [dayRes, weekRes] = await Promise.all([
          fetch(`${API}/trending/all/day?api_key=${KEY}`),
          fetch(`${API}/trending/all/week?api_key=${KEY}`).catch(() => null),
        ])

        const dayData = dayRes.ok ? await dayRes.json() : { results: [] }
        const weekData = weekRes && weekRes.ok ? await weekRes.json() : { results: [] }

        if (cancelled) return

        const combined = [...(dayData.results || []), ...(weekData.results || [])]
        const cards = toCards(combined)

        // Deduplicate
        const seen = new Set()
        const unique = cards.filter((item) => {
          const key = `${item.type}-${item.id}`
          if (seen.has(key)) return false
          seen.add(key)
          return true
        })

        setTrending(unique.slice(0, 24))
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

  // Debounced search logic
  const performSearch = useCallback(async (searchTerm) => {
    const q = searchTerm.trim()
    if (!q) {
      setResults([])
      setIsSearching(false)
      setHasSearched(false)
      return
    }

    const cacheKey = q.toLowerCase()
    if (searchCacheRef.current.has(cacheKey)) {
      setResults(searchCacheRef.current.get(cacheKey))
      setIsSearching(false)
      setHasSearched(true)
      return
    }

    setIsSearching(true)
    try {
      // Fetch 2 pages for comprehensive results
      const [res1, res2] = await Promise.all([
        fetch(`${API}/search/multi?api_key=${KEY}&query=${encodeURIComponent(q)}&include_adult=false&page=1`),
        fetch(`${API}/search/multi?api_key=${KEY}&query=${encodeURIComponent(q)}&include_adult=false&page=2`).catch(() => null),
      ])

      const data1 = res1.ok ? await res1.json() : { results: [] }
      const data2 = res2 && res2.ok ? await res2.json() : { results: [] }

      const raw = [...(data1.results || []), ...(data2.results || [])]
      const cards = toCards(raw)

      // Deduplicate
      const seen = new Set()
      const unique = cards.filter((item) => {
        const key = `${item.type}-${item.id}`
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })

      searchCacheRef.current.set(cacheKey, unique)
      setResults(unique)
      setHasSearched(true)
    } catch {
      setResults([])
    } finally {
      setIsSearching(false)
    }
  }, [])

  useEffect(() => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)

    const trimmed = query.trim()
    if (!trimmed) {
      setResults([])
      setIsSearching(false)
      setHasSearched(false)
      // Update URL silently
      if (typeof window !== 'undefined' && window.location.search) {
        window.history.replaceState(null, '', '/search')
      }
      return
    }

    // Update URL param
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
    setQuery('')
    setResults([])
    setHasSearched(false)
    setIsSearching(false)
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '/search')
    }
    inputRef.current?.focus()
  }

  function handleSubmit(e) {
    e.preventDefault()
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)
    performSearch(query)
  }

  // Filtered results
  const filteredResults = useMemo(() => {
    if (filterType === 'all') return results
    return results.filter((r) => r.type === filterType)
  }, [results, filterType])

  const movieCount = useMemo(() => results.filter((r) => r.type === 'movie').length, [results])
  const tvCount = useMemo(() => results.filter((r) => r.type === 'tv').length, [results])

  return (
    <>
      <Header />
      <main className="searchPage">
        {/* Hero Search Section */}
        <div className="searchHero">
          <span className="searchTag">4MOVIE SEARCH</span>
          <h1 className="searchHeroTitle">What are you watching?</h1>
          <p className="searchHeroSubtitle">
            Search movies and TV shows, then pick up exactly where you left off.
          </p>

          <form className="searchBarContainer" onSubmit={handleSubmit} role="search">
            <span className="searchBarIcon" aria-hidden="true">
              <Icon name="search" />
            </span>
            <input
              ref={inputRef}
              type="text"
              className="searchBarInput"
              placeholder="Search movies, shows, people..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoComplete="off"
              spellCheck="false"
              aria-label="Search movies, shows, people"
            />
            {isSearching && <span className="searchBarSpinner" aria-hidden="true" />}
            {query && !isSearching && (
              <button
                type="button"
                className="searchBarClearBtn"
                onClick={clearSearch}
                aria-label="Clear search text"
              >
                <Icon name="x" />
              </button>
            )}
          </form>

          {/* Filter Pills when query is active */}
          {query.trim().length > 0 && results.length > 0 && (
            <div className="searchFilterPills" role="tablist" aria-label="Filter results">
              <button
                type="button"
                className={`searchFilterPill ${filterType === 'all' ? 'is-active' : ''}`}
                onClick={() => setFilterType('all')}
              >
                All ({results.length})
              </button>
              <button
                type="button"
                className={`searchFilterPill ${filterType === 'movie' ? 'is-active' : ''}`}
                onClick={() => setFilterType('movie')}
              >
                Movies ({movieCount})
              </button>
              <button
                type="button"
                className={`searchFilterPill ${filterType === 'tv' ? 'is-active' : ''}`}
                onClick={() => setFilterType('tv')}
              >
                TV Shows ({tvCount})
              </button>
            </div>
          )}
        </div>

        {/* Query Results View */}
        {query.trim().length > 0 && (
          <div className="searchSection">
            <div className="searchSectionHeader">
              <h2 className="searchSectionTitle">
                {isSearching
                  ? `Searching for “${query}”...`
                  : filteredResults.length > 0
                    ? `Results for “${query}”`
                    : `No results for “${query}”`}
              </h2>
              {filteredResults.length > 0 && !isSearching && (
                <span className="searchSectionCount">
                  {filteredResults.length} {filteredResults.length === 1 ? 'title' : 'titles'}
                </span>
              )}
            </div>

            {isSearching && results.length === 0 ? (
              <div className="searchGrid" aria-hidden="true">
                {Array.from({ length: 12 }, (_, i) => (
                  <span key={i} className="searchSkel" />
                ))}
              </div>
            ) : filteredResults.length > 0 ? (
              <div className="searchGrid">
                {filteredResults.map((item) => (
                  <MovieCard
                    key={`${item.type}-${item.id}`}
                    id={item.id}
                    img={item.img}
                    title={item.title}
                    vote={item.vote}
                    show={item.type === 'tv' ? 'true' : 'false'}
                  />
                ))}
              </div>
            ) : hasSearched && !isSearching ? (
              <div className="searchEmptyState">
                <Icon name="film" />
                <h3>No matching titles found</h3>
                <p>We couldn't find any titles matching “{query}”. Try checking for typos or searching for a different keyword.</p>
                <button type="button" className="searchResetBtn" onClick={clearSearch}>
                  Clear search
                </button>
              </div>
            ) : null}
          </div>
        )}

        {/* Empty Query: Trending Now View */}
        {!query.trim() && (
          <div className="searchSection">
            <div className="searchSectionHeader">
              <h2 className="searchSectionTitle">Trending now</h2>
            </div>

            {loadingTrending && trending.length === 0 ? (
              <div className="searchGrid" aria-hidden="true">
                {Array.from({ length: 12 }, (_, i) => (
                  <span key={i} className="searchSkel" />
                ))}
              </div>
            ) : (
              <div className="searchGrid">
                {trending.map((item) => (
                  <MovieCard
                    key={`${item.type}-${item.id}`}
                    id={item.id}
                    img={item.img}
                    title={item.title}
                    vote={item.vote}
                    show={item.type === 'tv' ? 'true' : 'false'}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </main>
      <Footer />
    </>
  )
}
