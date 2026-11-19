'use client'
import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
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

  // Smart search logic with cancellation & racing prevention (must be declared before useEffect hooks)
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

    // Only update if the URL parameter actually changed externally to a non-empty query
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

        // Deduplicate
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
      // Update URL silently only if initial mount has settled and there was an active search
      if (initialMountRef.current && typeof window !== 'undefined' && window.location.search) {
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

    // Read live input text directly from DOM node to eliminate any React state latency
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
      <main className="searchPage">
        {/* Cinema Universal Search Hero */}
        <div className="searchHero">
          <div className="searchHeroGlow" aria-hidden="true" />
          <div className="searchBadge">
            <span className="searchBadgeDot" />
            <Icon name="search" />
            <span>UNIVERSAL SEARCH</span>
          </div>
          <h1 className="searchHeroTitle">Find Any Movie or Series</h1>
          <p className="searchHeroSubtitle">
            Search across thousands of movies, TV series, anime, actors, and directors.
          </p>

          <form
            className="searchBarContainer"
            action="javascript:void(0)"
            onSubmit={handleSubmit}
            role="search"
          >
            <button
              type="submit"
              className="searchBarIconBtn"
              aria-label="Submit search"
              title="Search"
              onClick={handleSubmit}
            >
              <Icon name="search" />
            </button>
            <input
              ref={inputRef}
              type="text"
              name="q"
              className="searchBarInput"
              placeholder="Search movies, TV shows, anime, people..."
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
            {!query && (
              <div className="searchKeyHint" aria-hidden="true">
                <kbd>⌘K</kbd>
              </div>
            )}
          </form>

          {/* Quick Trending Suggestions when query is empty */}
          {!query && (
            <div className="searchQuickSuggestions">
              <span className="searchSuggestionsLabel">Trending searches:</span>
              <div className="searchSuggestionsList">
                {POPULAR_SEARCHES.map((term) => (
                  <button
                    key={term}
                    type="button"
                    className="searchSuggestionChip"
                    onClick={() => {
                      setQuery(term)
                      performSearch(term)
                    }}
                  >
                    <span>{term}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Filter Pills when query is active */}
          {query.trim().length > 0 && (results.length > 0 || people.length > 0) && (
            <div className="searchFilterPills" role="tablist" aria-label="Filter results">
              <button
                type="button"
                className={`searchFilterPill ${filterType === 'all' ? 'is-active' : ''}`}
                onClick={() => setFilterType('all')}
              >
                <span>All</span>
                <span className="pillBadge">{totalCount}</span>
              </button>
              {movieCount > 0 && (
                <button
                  type="button"
                  className={`searchFilterPill ${filterType === 'movie' ? 'is-active' : ''}`}
                  onClick={() => setFilterType('movie')}
                >
                  <Icon name="film" />
                  <span>Movies</span>
                  <span className="pillBadge">{movieCount}</span>
                </button>
              )}
              {tvCount > 0 && (
                <button
                  type="button"
                  className={`searchFilterPill ${filterType === 'tv' ? 'is-active' : ''}`}
                  onClick={() => setFilterType('tv')}
                >
                  <Icon name="tv" />
                  <span>TV Series</span>
                  <span className="pillBadge">{tvCount}</span>
                </button>
              )}
              {peopleCount > 0 && (
                <button
                  type="button"
                  className={`searchFilterPill ${filterType === 'people' ? 'is-active' : ''}`}
                  onClick={() => setFilterType('people')}
                >
                  <Icon name="user" />
                  <span>People</span>
                  <span className="pillBadge">{peopleCount}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Query Results View */}
        {query.trim().length > 0 && (
          <div className="searchSection">
            <div className="searchSectionHeader">
              <h2 className="searchSectionTitle">
                {isSearching && results.length === 0 && people.length === 0
                  ? `Searching for “${query}”...`
                  : (filteredResults.length > 0 || (filterType === 'people' && people.length > 0))
                    ? `Results for “${query}”`
                    : `No results for “${query}”`}
              </h2>
              {(filteredResults.length > 0 || people.length > 0) && !isSearching && (
                <span className="searchSectionCount">
                  {filterType === 'people'
                    ? `${people.length} ${people.length === 1 ? 'person' : 'people'}`
                    : `${filteredResults.length} ${filteredResults.length === 1 ? 'title' : 'titles'}`}
                </span>
              )}
            </div>

            {/* People & Cast Row if found */}
            {people.length > 0 && (filterType === 'all' || filterType === 'people') && (
              <div className="searchPeopleSection">
                <h3 className="searchPeopleTitle">People &amp; Cast</h3>
                <div className="searchPeopleRow">
                  {people.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="searchPersonCard"
                      onClick={() => setSelectedPersonId(p.id)}
                    >
                      {p.profile_path ? (
                        <img
                          src={`https://image.tmdb.org/t/p/w185${p.profile_path}`}
                          alt={p.name}
                          className="searchPersonImg"
                          loading="lazy"
                        />
                      ) : (
                        <div className="searchPersonImg searchPersonPlaceholder">
                          <Icon name="user" />
                        </div>
                      )}
                      <div className="searchPersonInfo">
                        <span className="searchPersonName">{p.name}</span>
                        <span className="searchPersonRole">{p.department}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {isSearching && results.length === 0 && people.length === 0 ? (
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
            ) : hasSearched && !isSearching && filterType !== 'people' && people.length === 0 ? (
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
              <div className="searchTrendingTitleGroup">
                <span className="countPulseDot" aria-hidden="true" />
                <h2 className="searchSectionTitle">Trending Right Now</h2>
              </div>
              <span className="searchTrendingSubtitle">Most watched today on 4Movie</span>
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
