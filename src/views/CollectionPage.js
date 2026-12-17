'use client'
import { useState } from 'react'
import Link from 'next/link'
import Header from '../Components/Header'
import Footer from '../Components/Footer'
import MovieCard from '../Components/MovieCard'
import Icon from '../Components/Icon'

export default function CollectionPage({
  collection,
  siblings = [],
  initialCards = [],
  totalResults = 0,
  totalPages = 1,
}) {
  const [cards, setCards] = useState(initialCards)
  const [page, setPage] = useState(2)
  const [loading, setLoading] = useState(false)

  const hasMore = page < Math.min(totalPages || 1, 50)
  const isTv = collection.kind === 'tv'

  const handleLoadMore = async () => {
    if (loading || !hasMore) return
    setLoading(true)
    const nextPage = page + 1
    try {
      const qs = new URLSearchParams()
      qs.set('page', String(nextPage))
      for (const [k, v] of Object.entries(collection.params || {})) {
        if (v !== undefined && v !== null && v !== '') qs.set(k, String(v))
      }
      const res = await fetch(`/api/tmdb/${collection.endpoint}?${qs.toString()}`)
      if (res.ok) {
        const data = await res.json()
        const nextCards = (data.results || [])
          .filter((r) => r && r.id && !r.adult && (r.poster_path || r.backdrop_path))
          .map((r) => ({
            id: r.id,
            img: r.poster_path || r.backdrop_path,
            title: r.title || r.name || '',
            vote: r.vote_average ?? null,
            releaseDate: r.release_date || r.first_air_date || '',
            show: isTv ? 'true' : 'false',
          }))

        setCards((prev) => {
          const seen = new Set(prev.map((c) => c.id))
          const unique = nextCards.filter((c) => !seen.has(c.id))
          return [...prev, ...unique]
        })
        setPage(nextPage)
      }
    } catch {
      /* ignore network hiccup */
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Header />
      <main className="archDiscoverPage">
        <div className="archDiscoverContainer">
          <div className="archDiscoverTopRow">
            <Link
              href={isTv ? '/shows' : '/movies'}
              className="archDiscoverBackBtn"
              aria-label={`Back to ${isTv ? 'TV Shows' : 'Movies'}`}
            >
              <Icon name="chevron-left" />
              <span>{isTv ? 'ALL SERIES' : 'ALL MOVIES'}</span>
            </Link>
            <div className="archDiscoverLiveBadge">
              <span className="archStatusPulseDot" />
              <span>
                {totalResults >= 10000
                  ? '10,000+ TITLES'
                  : `${Number(totalResults || cards.length).toLocaleString()} TITLES`}
              </span>
            </div>
          </div>

          <div className="archDiscoverHeader">
            <span className="archDiscoverEyebrow">{collection.eyebrow}</span>
            <h1 className="archDiscoverTitle">{collection.h1}</h1>
            <p className="archDiscoverSubtitle">{collection.intro}</p>
          </div>

          {siblings.length > 0 && (
            <nav className="seoCollectionPills" aria-label="Browse Collections">
              {siblings.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`seoCollectionPill ${item.slug === collection.slug ? 'is-active' : ''}`}
                >
                  {item.label}
                </Link>
              ))}
              <Link
                href={isTv ? '/movies/hindi' : '/shows/kdrama'}
                className="seoCollectionPill is-cross"
              >
                {isTv ? 'Hindi Movies ->' : 'K-Drama & Anime ->'}
              </Link>
            </nav>
          )}

          <section className="archMediaGrid" id="collectionResults">
            {cards.map((m) => (
              <MovieCard
                key={`${m.show}-${m.id}`}
                img={m.img}
                id={m.id}
                show={m.show}
                title={m.title}
                vote={m.vote}
                releaseDate={m.releaseDate}
              />
            ))}
          </section>

          {hasMore && (
            <div className="archDiscoverPaginationSection">
              <div className="archDiscoverLoadMoreWrap">
                <button
                  type="button"
                  className="archDiscoverLoadMoreBtn"
                  onClick={handleLoadMore}
                  disabled={loading}
                >
                  <span>{loading ? 'LOADING MORE...' : 'LOAD MORE TITLES'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </>
  )
}
