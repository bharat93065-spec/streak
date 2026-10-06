'use client'
import Link from 'next/link'
import { useEffect, useState, useMemo } from 'react'
import Header from '../Components/Header'
import Icon from '../Components/Icon'
import Footer from '../Components/Footer'
import Loading from '../Components/Loading'
import { Toaster, toast } from 'react-hot-toast'

const API = '/api/tmdb'
const KEY = '84120436235fe71398e95a662f44db8b'
const IMG = 'https://image.tmdb.org/t/p/w342'

function parseEntry(entry) {
  if (typeof entry !== 'string') return null
  const m = entry.match(/\/?(movie|tv)\/(\d+)/)
  if (!m) return null
  return { kind: m[1], id: m[2], path: `/${m[1]}/${m[2]}` }
}

export default function List() {
  const [items, setItems] = useState([])
  const [favorites, setFavorites] = useState([])
  const [status, setStatus] = useState('loading')
  const [filterType, setFilterType] = useState('all') // 'all' | 'movie' | 'tv' | 'fav'
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState('recent') // 'recent' | 'rating' | 'title' | 'year'
  const [shareModalOpen, setShareModalOpen] = useState(false)
  const [shareUrl, setShareUrl] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    document.title = '4movie · My List'
    let cancelled = false
    const raw = JSON.parse(localStorage.getItem('library') || '[]')
    const favs = JSON.parse(localStorage.getItem('streak:favorites') || '[]')
    setFavorites(favs)

    const parsed = (Array.isArray(raw) ? raw : []).map(parseEntry).filter(Boolean)
    if (!parsed.length) {
      setItems([])
      setStatus('empty')
      return
    }
    Promise.all(
      parsed.map((p) =>
        fetch(`${API}/${p.kind}/${p.id}?api_key=${KEY}`)
          .then((r) => r.json())
          .then((d) =>
            d.poster_path
              ? {
                  ...p,
                  title: d.title || d.name,
                  year: String(d.release_date || d.first_air_date || '').slice(0, 4),
                  vote: d.vote_average != null ? Number(d.vote_average) : 0,
                  poster: d.poster_path,
                  overview: d.overview || '',
                  genres: d.genres || [],
                }
              : null
          )
          .catch(() => null)
      )
    ).then((rows) => {
      if (cancelled) return
      const next = rows.filter(Boolean)
      setItems(next)
      setStatus(next.length ? 'ok' : 'empty')
    })
    return () => {
      cancelled = true
    }
  }, [])

  function toggleFavorite(path, e) {
    e.preventDefault()
    e.stopPropagation()
    const nextFavs = favorites.includes(path)
      ? favorites.filter((x) => x !== path)
      : [...favorites, path]
    setFavorites(nextFavs)
    localStorage.setItem('streak:favorites', JSON.stringify(nextFavs))
    toast.success(favorites.includes(path) ? 'Removed from Favorites' : 'Starred as Favorite', {
      position: 'bottom-center',
    })
  }

  function remove(path, e) {
    if (e) {
      e.preventDefault()
      e.stopPropagation()
    }
    const lib = JSON.parse(localStorage.getItem('library') || '[]').filter((x) => x !== path)
    localStorage.setItem('library', JSON.stringify(lib))
    const favs = favorites.filter((x) => x !== path)
    setFavorites(favs)
    localStorage.setItem('streak:favorites', JSON.stringify(favs))

    setItems((prev) => {
      const next = prev.filter((i) => i.path !== path)
      if (!next.length) setStatus('empty')
      return next
    })
    toast('Removed from My List', { icon: '🗑️', position: 'bottom-center' })
  }

  const exportBackup = () => {
    const raw = localStorage.getItem('library') || '[]'
    const blob = new Blob([raw], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `4movie-watchlist-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    toast.success('Watchlist exported as JSON backup', { position: 'bottom-center' })
  }

  const handleShareWatchlist = () => {
    const raw = JSON.parse(localStorage.getItem('library') || '[]')
    if (!raw.length) {
      toast.error('Watchlist is empty')
      return
    }
    const compressed = encodeURIComponent(raw.join(','))
    const fullUrl = `${window.location.origin}/browse?import=${compressed}`
    setShareUrl(fullUrl)
    setShareModalOpen(true)
  }

  const copyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Fallback
    }
  }

  // Filter and sort items
  const filteredItems = useMemo(() => {
    return items
      .filter((item) => {
        if (filterType === 'movie') return item.kind === 'movie'
        if (filterType === 'tv') return item.kind === 'tv'
        if (filterType === 'fav') return favorites.includes(item.path)
        return true
      })
      .filter((item) => {
        if (!searchQuery.trim()) return true
        return item.title?.toLowerCase().includes(searchQuery.toLowerCase())
      })
      .sort((a, b) => {
        if (sortBy === 'rating') return (b.vote || 0) - (a.vote || 0)
        if (sortBy === 'title') return (a.title || '').localeCompare(b.title || '')
        if (sortBy === 'year') return Number(b.year || 0) - Number(a.year || 0)
        return 0 // 'recent' maintains insertion order
      })
  }, [items, filterType, searchQuery, sortBy, favorites])

  const movieCount = items.filter((i) => i.kind === 'movie').length
  const tvCount = items.filter((i) => i.kind === 'tv').length
  const favCount = items.filter((i) => favorites.includes(i.path)).length

  return (
    <>
      <Loading />
      <Toaster />
      <Header />
      <main className="listPage">
        <div className="listHeadContainer">
          <div className="listHeadTop">
            <div className="listHeadTitles">
              <h1>My Watchlist</h1>
              <p className="listSubtitle">
                {items.length} {items.length === 1 ? 'title' : 'titles'} saved to your personal library
              </p>
            </div>

            {items.length > 0 && (
              <div className="listActionButtons">
                <button
                  type="button"
                  className="listShareBtn"
                  onClick={handleShareWatchlist}
                  title="Share Watchlist link"
                >
                  <Icon name="share" />
                  <span>Share List</span>
                </button>
                <button
                  type="button"
                  className="listExportBtn"
                  onClick={exportBackup}
                  title="Export JSON Backup"
                >
                  <Icon name="bookmark" />
                  <span>Backup</span>
                </button>
              </div>
            )}
          </div>

          {items.length > 0 && (
            <div className="listControlsBar">
              {/* Category Filter Tabs */}
              <div className="listFilterTabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={filterType === 'all'}
                  className={`listTabChip ${filterType === 'all' ? 'is-active' : ''}`}
                  onClick={() => setFilterType('all')}
                >
                  <span>All</span>
                  <span className="listTabBadge">{items.length}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={filterType === 'movie'}
                  className={`listTabChip ${filterType === 'movie' ? 'is-active' : ''}`}
                  onClick={() => setFilterType('movie')}
                >
                  <Icon name="film" />
                  <span>Movies</span>
                  <span className="listTabBadge">{movieCount}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={filterType === 'tv'}
                  className={`listTabChip ${filterType === 'tv' ? 'is-active' : ''}`}
                  onClick={() => setFilterType('tv')}
                >
                  <Icon name="tv" />
                  <span>Shows</span>
                  <span className="listTabBadge">{tvCount}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={filterType === 'fav'}
                  className={`listTabChip is-fav ${filterType === 'fav' ? 'is-active' : ''}`}
                  onClick={() => setFilterType('fav')}
                >
                  <Icon name="star" />
                  <span>Favorites</span>
                  <span className="listTabBadge">{favCount}</span>
                </button>
              </div>

              {/* Search & Sort */}
              <div className="listFilterInputs">
                <div className="listSearchInputWrap">
                  <Icon name="search" />
                  <input
                    type="text"
                    placeholder="Filter saved titles…"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    aria-label="Filter saved titles"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      className="listSearchClear"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear filter"
                    >
                      <Icon name="x" />
                    </button>
                  )}
                </div>

                <div className="listSortSelectWrap">
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    aria-label="Sort watchlist"
                  >
                    <option value="recent">Recently Added</option>
                    <option value="rating">Top Rated</option>
                    <option value="title">Title (A-Z)</option>
                    <option value="year">Release Year</option>
                  </select>
                </div>
              </div>
            </div>
          )}
        </div>

        {status === 'empty' && (
          <div className="listEmptyState">
            <div className="listEmptyIcon">
              <Icon name="bookmark" />
            </div>
            <h2>Your watchlist is currently empty</h2>
            <p>
              Explore top movies and TV shows, then tap <strong>+ List</strong> to keep track of everything you want to watch.
            </p>
            <div className="listEmptyActions">
              <Link href="/browse?type=movie" className="listExploreBtn">
                <Icon name="film" />
                <span>Explore Movies</span>
              </Link>
              <Link href="/browse?type=tv" className="listExploreBtn is-secondary">
                <Icon name="tv" />
                <span>Explore Shows</span>
              </Link>
            </div>
          </div>
        )}

        {status === 'loading' && (
          <section className="browseGrid" aria-hidden="true">
            {Array.from({ length: 12 }, (_, i) => (
              <span key={i} className="browseSkel" />
            ))}
          </section>
        )}

        {status === 'ok' && filteredItems.length === 0 && (
          <div className="listFilterEmpty">
            <p>No titles match your selected filters or search query “{searchQuery}”.</p>
            <button
              type="button"
              className="listResetFilterBtn"
              onClick={() => {
                setFilterType('all')
                setSearchQuery('')
              }}
            >
              Reset Filters
            </button>
          </div>
        )}

        {status === 'ok' && filteredItems.length > 0 && (
          <section className="listGrid">
            {filteredItems.map((item) => {
              const isFav = favorites.includes(item.path)
              return (
                <article key={item.path} className="listCard">
                  <div className="listPosterWrap">
                    <Link href={item.path}>
                      <img
                        src={`${IMG}${item.poster}`}
                        alt={item.title}
                        loading="lazy"
                        decoding="async"
                      />
                    </Link>
                    <div className="listQuickBadges">
                      <button
                        type="button"
                        className={`listFavStarBtn ${isFav ? 'is-fav' : ''}`}
                        onClick={(e) => toggleFavorite(item.path, e)}
                        title={isFav ? 'Starred favorite' : 'Mark as favorite'}
                        aria-label="Toggle favorite"
                      >
                        <Icon name="star" />
                      </button>
                      <span className="listTypeTag">
                        {item.kind === 'tv' ? 'Series' : 'Movie'}
                      </span>
                    </div>
                  </div>

                  <div className="listCardMeta">
                    <Link href={item.path} className="listCardTitleLink">
                      <strong className="listCardTitle">{item.title}</strong>
                    </Link>
                    <div className="listCardSubMeta">
                      {item.year && <span>{item.year}</span>}
                      {item.vote > 0 && (
                        <span className="listVoteScore">
                          <Icon name="star" className="ic-star" /> {item.vote.toFixed(1)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="listCardActions">
                    <Link href={item.path} className="listPlayAction">
                      <Icon name="play" />
                      <span>Watch</span>
                    </Link>
                    <button
                      type="button"
                      className="listRemoveAction"
                      onClick={(e) => remove(item.path, e)}
                      title="Remove from List"
                      aria-label={`Remove ${item.title} from list`}
                    >
                      <Icon name="trash" />
                    </button>
                  </div>
                </article>
              )
            })}
          </section>
        )}

        {/* Share Watchlist Modal */}
        {shareModalOpen && (
          <div className="shareModalOverlay" onClick={() => setShareModalOpen(false)}>
            <div className="shareModalCard" onClick={(e) => e.stopPropagation()}>
              <div className="shareModalHeader">
                <div className="shareModalTitleGroup">
                  <span className="shareModalBadge">
                    <Icon name="share" />
                    <span>Share Watchlist</span>
                  </span>
                  <h3>Share Your Collection</h3>
                </div>
                <button
                  type="button"
                  className="shareModalClose"
                  onClick={() => setShareModalOpen(false)}
                >
                  <Icon name="x" />
                </button>
              </div>

              <div className="shareModalBody">
                <p style={{ color: '#9ca3af', fontSize: '0.85rem', marginBottom: '14px' }}>
                  Anyone with this link can view and import your curated collection of {items.length} titles:
                </p>
                <div className="shareInputRow">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    className="shareUrlInput"
                    onClick={(e) => e.target.select()}
                  />
                  <button
                    type="button"
                    className={`shareCopyBtn ${copied ? 'is-copied' : ''}`}
                    onClick={copyShareUrl}
                  >
                    <Icon name={copied ? 'check' : 'copy'} />
                    <span>{copied ? 'Copied!' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
      <Footer />
    </>
  )
}
