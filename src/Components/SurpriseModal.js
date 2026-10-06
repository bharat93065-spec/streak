'use client'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Icon from './Icon'

const API = '/api/tmdb'
const KEY = '84120436235fe71398e95a662f44db8b'
const WIDE = 'https://image.tmdb.org/t/p/w1280'
const POSTER = 'https://image.tmdb.org/t/p/w500'

export default function SurpriseModal({ isOpen, onClose }) {
  const router = useRouter()
  const [pick, setPick] = useState(null)
  const [rolling, setRolling] = useState(true)

  const rollMovie = async () => {
    setRolling(true)
    try {
      // Pick random page from top rated or popular
      const page = Math.floor(Math.random() * 5) + 1
      const isTV = Math.random() > 0.5
      const endpoint = isTV
        ? `${API}/tv/top_rated?api_key=${KEY}&page=${page}`
        : `${API}/movie/top_rated?api_key=${KEY}&page=${page}`

      const res = await fetch(endpoint)
      const data = await res.json()
      const candidates = (data.results || []).filter(
        (r) => (r.backdrop_path || r.poster_path) && !r.adult && r.vote_average >= 7.0
      )

      if (candidates.length > 0) {
        const randomItem = candidates[Math.floor(Math.random() * candidates.length)]
        setTimeout(() => {
          setPick({
            id: randomItem.id,
            type: isTV ? 'tv' : 'movie',
            title: randomItem.title || randomItem.name,
            overview: randomItem.overview,
            backdrop: randomItem.backdrop_path || randomItem.poster_path,
            poster: randomItem.poster_path || randomItem.backdrop_path,
            vote: randomItem.vote_average ? randomItem.vote_average.toFixed(1) : null,
            year: (randomItem.release_date || randomItem.first_air_date || '').slice(0, 4),
          })
          setRolling(false)
        }, 550)
      } else {
        setRolling(false)
      }
    } catch {
      setRolling(false)
    }
  }

  useEffect(() => {
    if (isOpen) {
      rollMovie()
    } else {
      setPick(null)
      setRolling(true)
    }
  }, [isOpen])

  if (!isOpen) return null

  return (
    <div className="surpriseOverlay" onClick={onClose} role="dialog" aria-modal="true">
      <div className="surpriseModal" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="surpriseCloseBtn" onClick={onClose} aria-label="Close modal">
          ✕
        </button>

        {rolling && (
          <div className="surpriseRollingState">
            <div className="surpriseDiceAnimation">
              <Icon name="sparkles" className="surpriseDiceIcon" />
            </div>
            <h3 className="surpriseRollingTitle">Rolling the Dice…</h3>
            <p className="surpriseRollingSubtitle">Picking a top-rated blockbuster tailored for you</p>
          </div>
        )}

        {!rolling && pick && (
          <div className="surpriseContent">
            <div
              className="surpriseBackdrop"
              style={{
                backgroundImage: `linear-gradient(180deg, rgba(12,12,18,0.2) 0%, rgba(12,12,18,0.95) 90%), url(${WIDE}${pick.backdrop})`,
              }}
            >
              <div className="surpriseBadgeRow">
                <span className="surpriseTag">🎲 SURPRISE PICK</span>
                <span className={`surpriseTypeBadge ${pick.type}`}>
                  {pick.type === 'tv' ? 'TV SERIES' : 'MOVIE'}
                </span>
              </div>
            </div>

            <div className="surpriseDetails">
              <div className="surpriseMetaHeader">
                <h2 className="surpriseTitle">{pick.title}</h2>
                <div className="surpriseMetaRow">
                  {pick.year && <span className="surpriseYear">{pick.year}</span>}
                  {pick.vote && (
                    <span className="surpriseRating">
                      <Icon name="star" /> {pick.vote} / 10
                    </span>
                  )}
                </div>
              </div>

              {pick.overview && (
                <p className="surpriseOverview">
                  {pick.overview.length > 220 ? `${pick.overview.slice(0, 220)}…` : pick.overview}
                </p>
              )}

              <div className="surpriseActions">
                <button
                  type="button"
                  className="surprisePlayBtn"
                  onClick={() => {
                    onClose()
                    router.push(`/${pick.type}/${pick.id}`)
                  }}
                >
                  <Icon name="play" />
                  <span>Watch Now</span>
                </button>

                <button type="button" className="surpriseRollAgainBtn" onClick={rollMovie}>
                  <Icon name="shuffle" />
                  <span>Roll Again</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
