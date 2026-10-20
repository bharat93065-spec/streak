'use client'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useState, useRef } from 'react'
import MovieCard from '../Components/MovieCard'
import Icon from '../Components/Icon'
import Header from '../Components/Header'
import Footer from '../Components/Footer'

const API = '/api/tmdb'
const KEY = '84120436235fe71398e95a662f44db8b'

const SORTS = {
  movie: [
    { value: 'popularity.desc', label: 'Popular' },
    { value: 'vote_average.desc', label: 'Top rated' },
    { value: 'primary_release_date.desc', label: 'Newest' },
  ],
  tv: [
    { value: 'popularity.desc', label: 'Popular' },
    { value: 'vote_average.desc', label: 'Top rated' },
    { value: 'first_air_date.desc', label: 'Newest' },
  ],
}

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

export default function Explore() {
  const router = useRouter()
  const sp = useSearchParams()
  const rawType = sp.get('type')
  const type = rawType === 'tv' ? 'tv' : 'movie'
  const q = sp.get('q') || ''
  const sort = sp.get('sort') || 'popularity.desc'
  const genre = sp.get('genre') || ''

  const [draft, setDraft] = useState(q)
  const [items, setItems] = useState([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [hasMore, setHasMore] = useState(true)
  const [genres, setGenres] = useState([])
  const [status, setStatus] = useState('loading')

  // Search suggestions state
  const [suggestions, setSuggestions] = useState([])
  const [isSuggesting, setIsSuggesting] = useState(false)
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [selectedIndex, setSelectedIndex] = useState(-1)
  const [hasSearchedSuggestions, setHasSearchedSuggestions] = useState(false)

  const searchContainerRef = useRef(null)
  const inputRef = useRef(null)
  const cacheRef = useRef(new Map())
  const sentinelRef = useRef(null)

  const [showCategorySearch, setShowCategorySearch] = useState(false)

  const sorts = SORTS[type]

  const queryKey = useMemo(() => `${rawType || ''}|${q}|${sort}|${genre}`, [rawType, q, sort, genre])
  const prevQueryKeyRef = useRef(queryKey)

  function setFilters(patch, replace = true) {
    const next = new URLSearchParams(sp.toString())
    Object.entries(patch).forEach(([k, v]) => {
      if (!v) next.delete(k)
      else next.set(k, v)
    })
    const href = `/browse?${next.toString()}`
    if (replace) router.replace(href, { scroll: false })
    else router.push(href, { scroll: false })
  }

  const isSearchPage = !rawType || !!q

  // Auto-focus search input only on the dedicated search tab
  useEffect(() => {
    if (isSearchPage && typeof window !== 'undefined' && window.innerWidth > 768) {
      inputRef.current?.focus()
    }
  }, [isSearchPage])

  // Close suggestions on outside click or touch
  useEffect(() => {
    function handleClickOutside(e) {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target)) {
        setShowSuggestions(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('touchstart', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('touchstart', handleClickOutside)
    }
  }, [])

  useEffect(() => {
    setDraft(q)
  }, [q])

  useEffect(() => {
    document.title = type === 'tv' ? '4movie · Shows' : '4movie · Movies'
    let cancelled = false
    fetch(`${API}/genre/${type}/list?api_key=${KEY}`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setGenres(data.genres || [])
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [type])

  useEffect(() => {
    setPage(1)
    setItems([])
    setHasMore(true)
  }, [queryKey])

  // Live debounced suggestions fetching
  useEffect(() => {
    const query = draft.trim()
    if (query.length < 2) {
      setSuggestions([])
      setShowSuggestions(false)
      setIsSuggesting(false)
      setHasSearchedSuggestions(false)
      return
    }

    const cacheKey = query.toLowerCase()
    if (cacheRef.current.has(cacheKey)) {
      setSuggestions(cacheRef.current.get(cacheKey))
      setShowSuggestions(true)
      setIsSuggesting(false)
      setHasSearchedSuggestions(true)
      return
    }

    setIsSuggesting(true)
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `${API}/search/multi?api_key=${KEY}&query=${encodeURIComponent(query)}&include_adult=false&page=1`,
          { signal: controller.signal }
        )
        if (!res.ok) throw new Error('Failed to fetch')
        const data = await res.json()
        const rawResults = data.results || []
        const filtered = rawResults
          .filter(
            (r) =>
              (r.media_type === 'movie' || r.media_type === 'tv') &&
              (r.title || r.name)
          )
          .slice(0, 8)
          .map((r) => ({
            id: r.id,
            type: r.media_type,
            title: r.title || r.name || 'Untitled',
            year: (r.release_date || r.first_air_date || '').slice(0, 4),
            poster: r.poster_path ? `https://image.tmdb.org/t/p/w92${r.poster_path}` : null,
            rating: r.vote_average ? Number(r.vote_average).toFixed(1) : null,
            href: r.media_type === 'tv' ? `/tv/${r.id}` : `/movie/${r.id}`,
          }))

        cacheRef.current.set(cacheKey, filtered)
        setSuggestions(filtered)
        setShowSuggestions(true)
        setHasSearchedSuggestions(true)
      } catch (err) {
        if (err.name !== 'AbortError') {
          setSuggestions([])
        }
      } finally {
        setIsSuggesting(false)
      }
    }, 200)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [draft])

  // Catalog loading
  useEffect(() => {
    let cancelled = false
    async function run() {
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
            api_key: KEY,
            include_adult: 'false',
            page: String(p),
          })
          if (q.trim()) {
            params.set('query', q.trim())
            const isExplicit = rawType === 'tv' || rawType === 'movie'
            return isExplicit ? `${API}/search/${type}?${params}` : `${API}/search/multi?${params}`
          } else {
            params.set('sort_by', sort)
            if (type === 'tv') {
              params.set('without_genres', '10763,10767,10766')
              params.set('vote_count.gte', sort.includes('vote') ? '80' : '15')
            } else {
              params.set('vote_count.gte', sort.includes('vote') ? '80' : '0')
            }
            if (genre) params.set('with_genres', genre)
            return `${API}/discover/${type}?${params}`
          }
        }

        // Fetch 2 TMDB pages per batch (40 items total)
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
        const totalCount = data1.total_results || next.length
        const totalPages = data1.total_pages || 1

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
          if (page === 1) {
            setStatus('error')
          } else {
            setStatus('ok')
            setHasMore(false)
          }
        }
      }
    }
    run()
    return () => {
      cancelled = true
    }
  }, [queryKey, page, type, q, sort, genre, rawType])

  // Infinite scroll auto-loader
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

  function handleKeyDown(e) {
    if (!showSuggestions && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      if (suggestions.length > 0) setShowSuggestions(true)
      return
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIndex((prev) => (prev < suggestions.length ? prev + 1 : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : suggestions.length))
    } else if (e.key === 'Enter') {
      if (selectedIndex >= 0 && selectedIndex < suggestions.length) {
        e.preventDefault()
        const target = suggestions[selectedIndex]
        setShowSuggestions(false)
        router.push(target.href)
      } else {
        onSearch(e)
      }
    } else if (e.key === 'Escape') {
      setShowSuggestions(false)
    }
  }

  function selectSuggestion(item) {
    setShowSuggestions(false)
    router.push(item.href)
  }

  function clearSearch() {
    setDraft('')
    setSuggestions([])
    setShowSuggestions(false)
    setSelectedIndex(-1)
    if (q) setFilters({ q: '' })
    inputRef.current?.focus()
  }

  function onSearch(e) {
    if (e) e.preventDefault()
    setShowSuggestions(false)
    const val = draft.trim()
    setFilters({ q: val, sort: '', genre: '' })
  }

  const heading = q
    ? `Results for “${q}”`
    : type === 'tv'
      ? 'Shows'
      : 'Movies'
  const activeSort = sorts.some((s) => s.value === sort) ? sort : sorts[0].value
  const genreName = genres.find((g) => String(g.id) === String(genre))?.name

  return (
    <>
      <Header />
      <main className="browsePage">

        {/* Dedicated Search Tab Layout */}
        {isSearchPage && (
          <div className="searchHeroHeader">
            <div className="browseSearchWrap" ref={searchContainerRef}>
              <form className="browseSearch" onSubmit={onSearch} role="search">
                <Icon name="search" />
                <input
                  ref={inputRef}
                  value={draft}
                  onChange={(e) => {
                    setDraft(e.target.value)
                    setSelectedIndex(-1)
                  }}
                  onFocus={() => {
                    if (suggestions.length > 0) setShowSuggestions(true)
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder={
                    rawType === 'tv'
                      ? 'Search shows (e.g. Stranger Things)...'
                      : rawType === 'movie'
                        ? 'Search movies (e.g. Inception)...'
                        : 'Search movies, shows & more...'
                  }
                  aria-label="Search"
                  autoComplete="off"
                  spellCheck="false"
                />
                {isSuggesting && <span className="browseSearchSpinner" aria-hidden="true" />}
                {draft && (
                  <button
                    type="button"
                    className="browseSearchClear"
                    onClick={clearSearch}
                    aria-label="Clear"
                  >
                    <Icon name="x" />
                  </button>
                )}
              </form>

              {showSuggestions && draft.trim().length >= 2 && (
                <div className="searchSuggestionsDropdown" role="listbox" aria-label="Search suggestions">
                  {isSuggesting && suggestions.length === 0 ? (
                    <div className="searchSuggestionsLoading">
                      <span className="browseSearchSpinner" aria-hidden="true" />
                      <span>Searching matching titles...</span>
                    </div>
                  ) : suggestions.length === 0 && hasSearchedSuggestions ? (
                    <div className="searchSuggestionsEmpty">
                      <span>No matching movies or shows for “{draft}”. Press Enter to search library.</span>
                    </div>
                  ) : suggestions.length > 0 ? (
                    <>
                      <div className="searchSuggestionsHeader">
                        <span>Matching suggestions</span>
                        <span>{suggestions.length} results</span>
                      </div>
                      {suggestions.map((item, idx) => {
                        const isSelected = selectedIndex === idx
                        return (
                          <div
                            key={`${item.type}-${item.id}`}
                            className={`searchSuggestionItem ${isSelected ? 'is-selected' : ''}`}
                            onClick={() => selectSuggestion(item)}
                            onMouseEnter={() => setSelectedIndex(idx)}
                            role="option"
                            aria-selected={isSelected}
                          >
                            {item.poster ? (
                              <img
                                src={item.poster}
                                alt=""
                                className="searchSuggestionPoster"
                                loading="lazy"
                                width={38}
                                height={54}
                              />
                            ) : (
                              <div className="searchSuggestionPosterFallback" aria-hidden="true">
                                <Icon name={item.type === 'tv' ? 'tv' : 'film'} />
                              </div>
                            )}
                            <div className="searchSuggestionInfo">
                              <span className="searchSuggestionTitle">{item.title}</span>
                              <div className="searchSuggestionMeta">
                                <span className={`searchSuggestionBadge ${item.type}`}>
                                  {item.type === 'tv' ? 'Series' : 'Movie'}
                                </span>
                                {item.year && <span className="searchSuggestionYear">{item.year}</span>}
                                {item.rating && (
                                  <span className="searchSuggestionRating">
                                    <Icon name="star" /> {item.rating}
                                  </span>
                                )}
                              </div>
                            </div>
                            <span className="searchSuggestionAction" aria-hidden="true">
                              <Icon name="arrow-right" />
                            </span>
                          </div>
                        )
                      })}
                      <button
                        type="button"
                        className={`searchSuggestionFooter ${selectedIndex === suggestions.length ? 'is-selected' : ''}`}
                        onClick={onSearch}
                        onMouseEnter={() => setSelectedIndex(suggestions.length)}
                      >
                        <span>
                          Search all results for “<strong>{draft}</strong>”
                        </span>
                        <Icon name="arrow-right" />
                      </button>
                    </>
                  ) : null}
                </div>
              )}
            </div>

            <div className="browseTypePills" role="tablist" aria-label="Filter results">
              <button
                type="button"
                className={!rawType ? 'is-on' : ''}
                onClick={() => setFilters({ type: '' })}
              >
                All
              </button>
              <button
                type="button"
                className={rawType === 'movie' ? 'is-on' : ''}
                onClick={() => setFilters({ type: 'movie' })}
              >
                Movies
              </button>
              <button
                type="button"
                className={rawType === 'tv' ? 'is-on' : ''}
                onClick={() => setFilters({ type: 'tv' })}
              >
                Shows
              </button>
            </div>
          </div>
        )}

        {/* Dedicated Movies & Shows Category Tab Layout */}
        {!isSearchPage && (
          <div className="categoryHeroHeader">
            <div className="categoryHeroTop">
              <div className="categoryHeroTitleBlock">
                <div className="categoryHeroIcon">
                  <Icon name={type === 'tv' ? 'tv' : 'film'} />
                </div>
                <div>
                  <h1 className="categoryHeroTitle">
                    {type === 'tv' ? 'TV Shows' : 'Movies'}
                    {genreName ? <span> · {genreName}</span> : null}
                  </h1>
                  {total > 0 && <p className="categoryHeroSub">{total.toLocaleString()} titles available</p>}
                </div>
              </div>

              <button
                type="button"
                className={`categorySearchBtn ${showCategorySearch ? 'is-active' : ''}`}
                onClick={() => {
                  setShowCategorySearch((prev) => !prev)
                  if (!showCategorySearch) {
                    setTimeout(() => inputRef.current?.focus(), 80)
                  }
                }}
                aria-label={`Search ${type === 'tv' ? 'shows' : 'movies'}`}
              >
                <Icon name="search" />
                <span>{showCategorySearch ? 'Close' : 'Search'}</span>
              </button>
            </div>

            {showCategorySearch && (
              <div className="browseSearchWrap categorySearchDrawer" ref={searchContainerRef}>
                <form className="browseSearch" onSubmit={onSearch} role="search">
                  <Icon name="search" />
                  <input
                    ref={inputRef}
                    value={draft}
                    onChange={(e) => {
                      setDraft(e.target.value)
                      setSelectedIndex(-1)
                    }}
                    onFocus={() => {
                      if (suggestions.length > 0) setShowSuggestions(true)
                    }}
                    onKeyDown={handleKeyDown}
                    placeholder={
                      type === 'tv'
                        ? 'Search shows (e.g. Stranger Things)...'
                        : 'Search movies (e.g. Inception)...'
                    }
                    aria-label="Search"
                    autoComplete="off"
                    spellCheck="false"
                  />
                  {isSuggesting && <span className="browseSearchSpinner" aria-hidden="true" />}
                  {draft && (
                    <button
                      type="button"
                      className="browseSearchClear"
                      onClick={clearSearch}
                      aria-label="Clear"
                    >
                      <Icon name="x" />
                    </button>
                  )}
                </form>

                {showSuggestions && draft.trim().length >= 2 && (
                  <div className="searchSuggestionsDropdown" role="listbox" aria-label="Search suggestions">
                    {suggestions.map((item, idx) => (
                      <div
                        key={`${item.type}-${item.id}`}
                        className={`searchSuggestionItem ${selectedIndex === idx ? 'is-selected' : ''}`}
                        onClick={() => selectSuggestion(item)}
                        role="option"
                      >
                        {item.poster ? (
                          <img src={item.poster} alt="" className="searchSuggestionPoster" width={38} height={54} />
                        ) : (
                          <div className="searchSuggestionPosterFallback">
                            <Icon name={item.type === 'tv' ? 'tv' : 'film'} />
                          </div>
                        )}
                        <div className="searchSuggestionInfo">
                          <span className="searchSuggestionTitle">{item.title}</span>
                          <div className="searchSuggestionMeta">
                            <span className={`searchSuggestionBadge ${item.type}`}>
                              {item.type === 'tv' ? 'Series' : 'Movie'}
                            </span>
                            {item.year && <span className="searchSuggestionYear">{item.year}</span>}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="categoryNavControls">
              <div className="browseSorts" role="group" aria-label="Sort">
                {sorts.map((s) => (
                  <button
                    type="button"
                    key={s.value}
                    className={activeSort === s.value ? 'is-on' : ''}
                    onClick={() => setFilters({ sort: s.value })}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {genres.length > 0 && (
                <div className="browseChips" role="list">
                  <button
                    type="button"
                    className={!genre ? 'is-on' : ''}
                    onClick={() => setFilters({ genre: '' })}
                  >
                    All Genres
                  </button>
                  {genres.map((g) => (
                    <button
                      type="button"
                      key={g.id}
                      className={String(genre) === String(g.id) ? 'is-on' : ''}
                      onClick={() => setFilters({ genre: String(g.id) })}
                    >
                      {g.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {isSearchPage && q && (
          <div className="browseHead">
            <h1>{heading}</h1>
            {total > 0 && <p>{total.toLocaleString()} titles</p>}
          </div>
        )}

        {status === 'error' && <p className="homeError">Could not load this catalog.</p>}
        {status === 'empty' && <p className="browseEmpty">Nothing with a poster for these filters.</p>}

        {status === 'loading' && items.length === 0 && (
          <section className="browseGrid" aria-hidden="true">
            {Array.from({ length: 12 }, (_, i) => (
              <span key={i} className="browseSkel" />
            ))}
          </section>
        )}

        <section className="browseGrid">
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

        {status === 'more' && (
          <section className="browseGrid browseGrid--loadingMore" aria-hidden="true" style={{ marginTop: '14px' }}>
            {Array.from({ length: 6 }, (_, i) => (
              <span key={`more-skel-${i}`} className="browseSkel" />
            ))}
          </section>
        )}

        {hasMore && status !== 'error' && status !== 'empty' && (
          <div ref={sentinelRef} style={{ height: '20px', width: '100%', pointerEvents: 'none' }} />
        )}

        {status !== 'empty' && status !== 'error' && items.length > 0 && hasMore && (
          <button
            type="button"
            className="browseMore"
            disabled={status === 'more'}
            onClick={() => setPage((p) => p + 1)}
          >
            {status === 'more' ? 'Loading…' : 'Load more'}
          </button>
        )}
      </main>
      <Footer />
    </>
  )
}
