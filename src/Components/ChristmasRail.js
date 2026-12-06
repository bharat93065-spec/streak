'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import Icon from './Icon'
import { useWinterTheme } from '../lib/winterTheme'

const CHRISTMAS_PICKS = [
  { id: 771, title: 'Home Alone' },
  { id: 508965, title: 'Klaus' },
  { id: 5255, title: 'The Polar Express' },
  { id: 10719, title: 'Elf' },
  { id: 8871, title: 'How the Grinch Stole Christmas' },
  { id: 1581, title: 'The Holiday' },
  { id: 508, title: 'Love Actually' },
  { id: 562, title: 'Die Hard' },
  { id: 9479, title: 'The Nightmare Before Christmas' },
  { id: 51052, title: 'Arthur Christmas' },
  { id: 840430, title: 'The Holdovers' },
  { id: 17979, title: 'A Christmas Carol' },
]

const CACHE_KEY = '4movie_christmas_rail_v2'
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000

export default function ChristmasRail() {
  const enabled = useWinterTheme()
  const [items, setItems] = useState([])
  const rowRef = useRef(null)

  useEffect(() => {
    if (!enabled) return
    let cancelled = false

    try {
      const raw = localStorage.getItem(CACHE_KEY) || sessionStorage.getItem(CACHE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0 && Date.now() - (parsed.ts || 0) < CACHE_TTL_MS) {
          setItems(parsed.items)
          return
        }
      }
    } catch {}

    Promise.all(
      CHRISTMAS_PICKS.map((pick) =>
        fetch(`/api/tmdb/movie/${pick.id}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((d) =>
            d && d.poster_path
              ? {
                  id: pick.id,
                  title: d.title || pick.title,
                  poster: d.poster_path,
                  vote: d.vote_average,
                }
              : null
          )
          .catch(() => null)
      )
    ).then((res) => {
      if (cancelled) return
      const valid = res.filter(Boolean)
      if (valid.length > 0) {
        setItems(valid)
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), items: valid }))
        } catch {}
      }
    })

    return () => {
      cancelled = true
    }
  }, [enabled])

  if (!enabled || items.length === 0) return null

  const nudge = (dir) => {
    const el = rowRef.current
    if (el) el.scrollBy({ left: dir * Math.max(260, el.clientWidth * 0.78), behavior: 'smooth' })
  }

  return (
    <section className="trendingBlock winterRailSection" aria-label="Christmas & Winter Classics">
      <div className="trendingHead">
        <h2>
          <span aria-hidden="true">❄️</span> Christmas & Winter Classics
        </h2>
        <div className="homeRailActs">
          <button type="button" className="railNudge" onClick={() => nudge(-1)} aria-label="Scroll Christmas left">
            <Icon name="chevron-left" />
          </button>
          <button type="button" className="railNudge" onClick={() => nudge(1)} aria-label="Scroll Christmas right">
            <span className="railNudgeFlip">
              <Icon name="chevron-left" />
            </span>
          </button>
        </div>
      </div>

      <div className="trendingScroll" ref={rowRef}>
        {items.map((item, idx) => (
          <Link
            key={item.id}
            href={`/movie/${item.id}`}
            prefetch={false}
            className="movieCard winterMovieCard"
            aria-label={`Watch ${item.title}`}
            draggable={false}
          >
            {idx < 3 && <span className="winterHolidayTag">Holiday Pick</span>}
            <img
              src={`https://image.tmdb.org/t/p/w342${item.poster}`}
              alt={item.title}
              width={200}
              height={300}
              loading={idx < 2 ? 'eager' : 'lazy'}
              decoding="async"
            />
            <span className="cardPlay" aria-hidden="true">
              <Icon name="play" />
            </span>
          </Link>
        ))}
      </div>
    </section>
  )
}
