'use client'
import Link from 'next/link'
import { useEffect, useState, useMemo } from 'react'
import './List.css'
import Header from '../Components/Header'
import Icon from '../Components/Icon'
import Footer from '../Components/Footer'
import { Toaster, toast } from 'react-hot-toast'

const API = '/api/tmdb'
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
        fetch(`${API}/${p.kind}/${p.id}`)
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
      <Toaster />
      <Header />
      <main className="archListPage">
        <div className="archListContainer">
          {/* Top Row: Back button & Live Sync indicator */}
          <div className="archListTopRow">
            <button
              type="button"
              className="archListBackBtn"
              onClick={() => window.history.back()}
              aria-label="Go Back"
            >
              <Icon name="chevron-left" />
              <span>BACK</span>
            </button>
            <div className="archListLiveBadge">
              <span className="archStatusPulseDot" />
              <span>LOCAL SYNC READY</span>
            </div>
          </div>

          {/* Header */}
          <div className="archListHeader">
            <div className="archListHeaderContent">
              <span className="archListEyebrow">COLLECTION // LOCAL REPOSITORY</span>
              <h1 className="archListTitle">MY LIST</h1>
              <p className="archListSubtitle">
                {items.length} {items.length === 1 ? 'title' : 'titles'} saved to your local offline library.
              </p>
            </div>

            {items.length > 0 && (
              <div className="archListActionButtons">
                <button
                  type="button"
                  className="archListShareBtn"
                  onClick={handleShareWatchlist}
                  title="Share Watchlist link"
                >
                  <Icon name="share" />
                  <span>SHARE LIST</span>
                </button>
                <button
                  type="button"
                  className="archListExportBtn"
                  onClick={exportBackup}
                  title="Export JSON Backup"
                >
                  <Icon name="bookmark" />
                  <span>BACKUP</span>
                </button>
              </div>
            )}
          </div>

          {/* Controls Bar: Category tabs + Search + Sort */}
          {items.length > 0 && (
            <div className="archListControlsBar">
              {/* Filter Tabs */}
              <div className="archListFilterTabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={filterType === 'all'}
                  className={`archListTabBtn ${filterType === 'all' ? 'is-active' : ''}`}
                  onClick={() => setFilterType('all')}
                >
                  <span>ALL</span>
                  <span className="archFilterCount">{items.length}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={filterType === 'movie'}
                  className={`archListTabBtn ${filterType === 'movie' ? 'is-active' : ''}`}
                  onClick={() => setFilterType('movie')}
                >
                  <Icon name="film" />
                  <span>MOVIES</span>
                  <span className="archFilterCount">{movieCount}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={filterType === 'tv'}
                  className={`archListTabBtn ${filterType === 'tv' ? 'is-active' : ''}`}
                  onClick={() => setFilterType('tv')}
                >
                  <Icon name="tv" />
                  <span>SERIES</span>
                  <span className="archFilterCount">{tvCount}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={filterType === 'fav'}
                  className={`archListTabBtn is-fav ${filterType === 'fav' ? 'is-active' : ''}`}
                  onClick={() => setFilterType('fav')}
                >
                  <Icon name="star" />
                  <span>FAVORITES</span>
                  <span className="archFilterCount">{favCount}</span>
                </button>
              </div>

              {/* Search & Sort Row */}
              <div className="archListFilterInputs">
                <div className="archListSearchInputWrap">
                  <Icon name="search" />
                  <input
                    type="text"
                    placeholder="Filter saved titles..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    aria-label="Filter saved titles"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      className="archListSearchClear"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear filter"
                    >
                      <Icon name="x" />
                    </button>
                  )}
                </div>

                <div className="archListSortSelectWrap">
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    aria-label="Sort watchlist"
                  >
                    <option value="recent">RECENTLY ADDED</option>
                    <option value="rating">TOP RATED</option>
                    <option value="title">TITLE (A-Z)</option>
                    <option value="year">RELEASE YEAR</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Empty State */}
          {status === 'empty' && (
            <div className="archListEmptyCard">
              <Icon name="bookmark" />
              <h3 className="archEmptyTitle">YOUR WATCHLIST IS EMPTY</h3>
              <p className="archEmptyDesc">
                Explore movies and series, then tap <strong>+ List</strong> on any title to save it to your offline collection.
              </p>
              <div className="archListEmptyActions">
                <Link href="/browse?type=movie" className="archResetQueryBtn">
                  <Icon name="film" />
                  <span>EXPLORE MOVIES</span>
                </Link>
                <Link href="/browse?type=tv" className="archResetQueryBtn is-secondary">
                  <Icon name="tv" />
                  <span>EXPLORE SERIES</span>
                </Link>
              </div>
            </div>
          )}

          {/* Loading Skeleton Grid */}
          {status === 'loading' && (
            <div className="archMediaGrid" aria-hidden="true">
              {Array.from({ length: 12 }, (_, i) => (
                <span key={i} className="archSkel" />
              ))}
            </div>
          )}

          {/* Filter Empty State */}
          {status === 'ok' && filteredItems.length === 0 && (
            <div className="archListEmptyCard">
              <Icon name="film" />
              <h3 className="archEmptyTitle">NO MATCHING TITLES</h3>
              <p className="archEmptyDesc">
                No titles in your list match the active filter or search query “{searchQuery}”.
              </p>
              <button
                type="button"
                className="archResetQueryBtn"
                onClick={() => {
                  setFilterType('all')
                  setSearchQuery('')
                }}
              >
                RESET FILTERS
              </button>
            </div>
          )}

          {/* Items Grid */}
          {status === 'ok' && filteredItems.length > 0 && (
            <div className="archListGrid">
              {filteredItems.map((item) => {
                const isFav = favorites.includes(item.path)
                return (
                  <article key={item.path} className="archListCard">
                    <div className="archListPosterWrap">
                      <Link href={item.path} className="archListPosterLink">
                        <img
                          src={`${IMG}${item.poster}`}
                          alt={item.title}
                          loading="lazy"
                          decoding="async"
                        />
                      </Link>
                      <div className="archListQuickBadges">
                        <button
                          type="button"
                          className={`archListFavStarBtn ${isFav ? 'is-fav' : ''}`}
                          onClick={(e) => toggleFavorite(item.path, e)}
                          title={isFav ? 'Starred favorite' : 'Mark as favorite'}
                          aria-label="Toggle favorite"
                        >
                          <Icon name="star" />
                        </button>
                        <span className="archListTypeTag">
                          {item.kind === 'tv' ? 'SERIES' : 'MOVIE'}
                        </span>
                      </div>
                    </div>

                    <div className="archListCardMeta">
                      <Link href={item.path} className="archListCardTitleLink">
                        <strong className="archListCardTitle">{item.title}</strong>
                      </Link>
                      <div className="archListCardSubMeta">
                        {item.year && <span>{item.year}</span>}
                        {item.vote > 0 && (
                          <span className="archListVoteScore">
                            ★ {item.vote.toFixed(1)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="archListCardActions">
                      <Link href={item.path} className="archListPlayAction">
                        <Icon name="play" />
                        <span>WATCH</span>
                      </Link>
                      <button
                        type="button"
                        className="archListRemoveAction"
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
            </div>
          )}

          {/* Share Watchlist Modal */}
          {shareModalOpen && (
            <div className="archShareModalOverlay" onClick={() => setShareModalOpen(false)}>
              <div className="archShareModalCard" onClick={(e) => e.stopPropagation()}>
                <div className="archShareModalHeader">
                  <div className="archShareModalTitleGroup">
                    <span className="archShareModalBadge">
                      <Icon name="share" />
                      <span>SHARE // WATCHLIST</span>
                    </span>
                    <h3>SHARE YOUR COLLECTION</h3>
                  </div>
                  <button
                    type="button"
                    className="archShareModalClose"
                    onClick={() => setShareModalOpen(false)}
                    aria-label="Close"
                  >
                    <Icon name="x" />
                  </button>
                </div>

                <div className="archShareModalBody">
                  <p className="archShareModalDesc">
                    Anyone with this link can view and import your curated collection of {items.length} titles:
                  </p>
                  <div className="archShareInputRow">
                    <input
                      type="text"
                      readOnly
                      value={shareUrl}
                      className="archShareUrlInput"
                      onClick={(e) => e.target.select()}
                    />
                    <button
                      type="button"
                      className={`archShareCopyBtn ${copied ? 'is-copied' : ''}`}
                      onClick={copyShareUrl}
                    >
                      <Icon name={copied ? 'check' : 'copy'} />
                      <span>{copied ? 'COPIED' : 'COPY'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </>
  )
}
