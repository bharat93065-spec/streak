'use client'
import { useState, useEffect, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Icon from './Icon'
import { smartSearch } from '../lib/searchUtils'

const API = '/api/tmdb'
const POSTER_SM = 'https://image.tmdb.org/t/p/w185'

export default function CommandPalette({ isOpen, onClose, onSurpriseMe }) {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all') // 'all' | 'movie' | 'tv'
  const [results, setResults] = useState([])
  const [trending, setTrending] = useState([])
  const [recent, setRecent] = useState([])
  const [loading, setLoading] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef(null)
  const resultsContainerRef = useRef(null)
  const debounceTimerRef = useRef(null)
  const activeAbortRef = useRef(null)
  const searchSeqRef = useRef(0)

  // Load recent searches from localStorage
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('4movie.recent_searches') || '[]')
      setRecent(stored)
    } catch {
      setRecent([])
    }
  }, [isOpen])

  // Load trending suggestions when open
  useEffect(() => {
    if (!isOpen) return
    let cancelled = false
    fetch(`${API}/trending/all/day`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return
        const list = (d.results || [])
          .filter((i) => (i.poster_path || i.backdrop_path) && !i.adult)
          .slice(0, 6)
          .map((i) => ({
            id: i.id,
            title: i.title || i.name,
            type: i.media_type || (i.title ? 'movie' : 'tv'),
            poster: i.poster_path,
            year: (i.release_date || i.first_air_date || '').slice(0, 4),
            vote: i.vote_average ? i.vote_average.toFixed(1) : null,
          }))
        setTrending(list)
      })
      .catch(() => {})

    return () => {
      cancelled = true
    }
  }, [isOpen])

  // Focus input automatically on open
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        inputRef.current?.focus()
      }, 50)
      setActiveIndex(0)
    } else {
      setQuery('')
      setResults([])
    }
  }, [isOpen])

  // Save to recent searches
  const saveRecent = useCallback((term) => {
    if (!term || term.trim().length < 2) return
    try {
      const clean = term.trim()
      const existing = JSON.parse(localStorage.getItem('4movie.recent_searches') || '[]')
      const updated = [clean, ...existing.filter((t) => t.toLowerCase() !== clean.toLowerCase())].slice(0, 6)
      localStorage.setItem('4movie.recent_searches', JSON.stringify(updated))
      setRecent(updated)
    } catch {}
  }, [])

  const removeRecent = (term, e) => {
    e.stopPropagation()
    try {
      const updated = recent.filter((t) => t !== term)
      localStorage.setItem('4movie.recent_searches', JSON.stringify(updated))
      setRecent(updated)
    } catch {}
  }

  const clearAllRecent = () => {
    try {
      localStorage.removeItem('4movie.recent_searches')
      setRecent([])
    } catch {}
  }

  // Live search query fetcher with smart search and race prevention
  useEffect(() => {
    if (!query.trim()) {
      if (activeAbortRef.current) activeAbortRef.current.abort()
      setResults([])
      setLoading(false)
      setActiveIndex(0)
      return
    }

    setLoading(true)
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)

    debounceTimerRef.current = setTimeout(async () => {
      if (activeAbortRef.current) activeAbortRef.current.abort()
      const controller = new AbortController()
      activeAbortRef.current = controller
      const currentSeq = ++searchSeqRef.current

      try {
        const { results: smartTitles } = await smartSearch(query.trim(), {
          signal: controller.signal,
          filter,
        })

        if (currentSeq !== searchSeqRef.current) return

        const items = smartTitles.slice(0, 10).map((i) => ({
          id: i.id,
          title: i.title,
          type: i.type,
          poster: i.img,
          year: i.year,
          vote: i.vote ? Number(i.vote).toFixed(1) : null,
        }))

        setResults(items)
        setActiveIndex(0)
      } catch (err) {
        if (err.name === 'AbortError') return
        if (currentSeq === searchSeqRef.current) {
          setResults([])
        }
      } finally {
        if (currentSeq === searchSeqRef.current) {
          setLoading(false)
        }
      }
    }, 200)

    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)
    }
  }, [query, filter])

  const handleSelect = (item) => {
    saveRecent(item.title)
    onClose()
    router.push(`/${item.type}/${item.id}`)
  }

  const handleSearchSubmit = (e) => {
    e?.preventDefault()
    if (!query.trim()) return
    saveRecent(query.trim())
    if (results.length > 0 && activeIndex >= 0 && activeIndex < results.length) {
      handleSelect(results[activeIndex])
    } else {
      onClose()
      router.push(`/search?q=${encodeURIComponent(query.trim())}`)
    }
  }

  // Keyboard navigation inside command palette
  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      onClose()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      const total = results.length > 0 ? results.length : trending.length
      if (total > 0) {
        setActiveIndex((prev) => (prev + 1) % total)
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      const total = results.length > 0 ? results.length : trending.length
      if (total > 0) {
        setActiveIndex((prev) => (prev - 1 + total) % total)
      }
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (results.length > 0 && results[activeIndex]) {
        handleSelect(results[activeIndex])
      } else if (!query.trim() && trending.length > 0 && trending[activeIndex]) {
        handleSelect(trending[activeIndex])
      } else if (query.trim()) {
        handleSearchSubmit()
      }
    }
  }

  if (!isOpen) return null

  const displayItems = results.length > 0 ? results : []

  return (
    <div className="cmdPaletteOverlay" onClick={onClose} role="dialog" aria-modal="true">
      <div
        className="cmdPaletteModal"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Search Input Bar */}
        <form className="cmdPaletteSearchForm" onSubmit={handleSearchSubmit}>
          <button
            type="submit"
            className="cmdPaletteSearchIcon"
            aria-label="Submit search"
            title="Search"
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
          >
            <Icon name="search" size="1.15em" />
          </button>
          <input
            ref={inputRef}
            type="text"
            className="cmdPaletteInput"
            placeholder="Search movies, TV shows, anime, franchises…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
            spellCheck="false"
          />
          {query && (
            <button
              type="button"
              className="cmdPaletteClearBtn"
              onClick={() => {
                setQuery('')
                inputRef.current?.focus()
              }}
              aria-label="Clear search"
            >
              <Icon name="x" size="0.9em" />
            </button>
          )}
          <div className="cmdPaletteKbdBadge">
            <span>ESC</span>
          </div>
        </form>

        {/* Filter Chips */}
        <div className="cmdPaletteFilters">
          <button
            type="button"
            className={`cmdFilterChip ${filter === 'all' ? 'is-active' : ''}`}
            onClick={() => setFilter('all')}
          >
            All Categories
          </button>
          <button
            type="button"
            className={`cmdFilterChip ${filter === 'movie' ? 'is-active' : ''}`}
            onClick={() => setFilter('movie')}
          >
            <Icon name="film" /> Movies
          </button>
          <button
            type="button"
            className={`cmdFilterChip ${filter === 'tv' ? 'is-active' : ''}`}
            onClick={() => setFilter('tv')}
          >
            <Icon name="tv" /> Shows
          </button>
          <button
            type="button"
            className="cmdFilterChip cmdSurpriseChip"
            onClick={() => {
              onClose()
              onSurpriseMe?.()
            }}
          >
            <Icon name="sparkles" /> Surprise Me
          </button>
        </div>

        {/* Content Body */}
        <div className="cmdPaletteBody" ref={resultsContainerRef}>
          {loading && (
            <div className="cmdPaletteLoading">
              <span className="cmdSpinner" />
              <span>Searching title library…</span>
            </div>
          )}

          {!loading && query.trim() && results.length === 0 && (
            <div className="cmdPaletteEmpty">
              <p>No results found for &ldquo;{query}&rdquo;</p>
              <span>Try searching by actor, genre, or check your spelling.</span>
            </div>
          )}

          {/* Results List */}
          {!loading && displayItems.length > 0 && (
            <div className="cmdPaletteSection">
              <div className="cmdSectionTitle">Search Results ({displayItems.length})</div>
              <div className="cmdItemList">
                {displayItems.map((item, idx) => {
                  const isActive = idx === activeIndex
                  return (
                    <div
                      key={`${item.type}-${item.id}`}
                      className={`cmdItem ${isActive ? 'is-active' : ''}`}
                      onClick={() => handleSelect(item)}
                      onMouseEnter={() => setActiveIndex(idx)}
                    >
                      <div className="cmdItemPoster">
                        {item.poster ? (
                          <img src={`${POSTER_SM}${item.poster}`} alt={item.title} loading="lazy" />
                        ) : (
                          <div className="cmdItemPosterFallback">
                            <Icon name={item.type === 'tv' ? 'tv' : 'film'} />
                          </div>
                        )}
                      </div>
                      <div className="cmdItemInfo">
                        <div className="cmdItemTitle">{item.title}</div>
                        <div className="cmdItemMeta">
                          <span className={`cmdItemTypeBadge ${item.type}`}>
                            {item.type === 'tv' ? 'TV SHOW' : 'MOVIE'}
                          </span>
                          {item.year && <span className="cmdItemYear">{item.year}</span>}
                          {item.vote && (
                            <span className="cmdItemRating">
                              <Icon name="star" /> {item.vote}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="cmdItemAction">
                        <span className="cmdActionPill">
                          <Icon name="play" /> Play
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Default State: Recent Searches & Trending */}
          {!query.trim() && (
            <>
              {recent.length > 0 && (
                <div className="cmdPaletteSection">
                  <div className="cmdSectionTitleWithAction">
                    <span>Recent Searches</span>
                    <button type="button" onClick={clearAllRecent} className="cmdClearRecentBtn">
                      Clear
                    </button>
                  </div>
                  <div className="cmdRecentList">
                    {recent.map((term) => (
                      <div
                        key={term}
                        className="cmdRecentChip"
                        onClick={() => {
                          setQuery(term)
                          inputRef.current?.focus()
                        }}
                      >
                        <Icon name="search" size="0.85em" />
                        <span>{term}</span>
                        <button
                          type="button"
                          className="cmdRecentRemove"
                          onClick={(e) => removeRecent(term, e)}
                          aria-label={`Remove ${term}`}
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {trending.length > 0 && (
                <div className="cmdPaletteSection">
                  <div className="cmdSectionTitle">🔥 Trending Right Now</div>
                  <div className="cmdItemList">
                    {trending.map((item, idx) => {
                      const isActive = !query.trim() && idx === activeIndex
                      return (
                        <div
                          key={`trend-${item.type}-${item.id}`}
                          className={`cmdItem ${isActive ? 'is-active' : ''}`}
                          onClick={() => handleSelect(item)}
                          onMouseEnter={() => setActiveIndex(idx)}
                        >
                          <div className="cmdItemRank">{idx + 1}</div>
                          <div className="cmdItemPoster">
                            {item.poster ? (
                              <img src={`${POSTER_SM}${item.poster}`} alt={item.title} loading="lazy" />
                            ) : (
                              <div className="cmdItemPosterFallback">
                                <Icon name={item.type === 'tv' ? 'tv' : 'film'} />
                              </div>
                            )}
                          </div>
                          <div className="cmdItemInfo">
                            <div className="cmdItemTitle">{item.title}</div>
                            <div className="cmdItemMeta">
                              <span className={`cmdItemTypeBadge ${item.type}`}>
                                {item.type === 'tv' ? 'TV SHOW' : 'MOVIE'}
                              </span>
                              {item.year && <span className="cmdItemYear">{item.year}</span>}
                              {item.vote && (
                                <span className="cmdItemRating">
                                  <Icon name="star" /> {item.vote}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="cmdItemAction">
                            <span className="cmdActionPill">
                              <Icon name="play" />
                            </span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Navigation Hints */}
        <div className="cmdPaletteFooter">
          <div className="cmdFooterHint">
            <span className="cmdKbd">↑</span>
            <span className="cmdKbd">↓</span>
            <span>Navigate</span>
          </div>
          <div className="cmdFooterHint">
            <span className="cmdKbd">↵</span>
            <span>Open</span>
          </div>
          <div className="cmdFooterHint">
            <span className="cmdKbd">ESC</span>
            <span>Close</span>
          </div>
        </div>
      </div>
    </div>
  )
}
