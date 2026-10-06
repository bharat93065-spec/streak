'use client'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import Icon from './Icon'

const API = '/api/tmdb'
const KEY = '84120436235fe71398e95a662f44db8b'
const PROFILE_IMG = 'https://image.tmdb.org/t/p/w300'
const POSTER_SM = 'https://image.tmdb.org/t/p/w185'

export default function PersonModal({ personId, onClose }) {
  const [person, setPerson] = useState(null)
  const [credits, setCredits] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [bioExpanded, setBioExpanded] = useState(false)
  const [filter, setFilter] = useState('all') // 'all' | 'movie' | 'tv'

  useEffect(() => {
    if (!personId) return
    let cancelled = false
    setLoading(true)
    setError('')
    setPerson(null)
    setCredits([])

    async function loadPerson() {
      try {
        const [pRes, cRes] = await Promise.all([
          fetch(`${API}/person/${personId}?api_key=${KEY}`),
          fetch(`${API}/person/${personId}/combined_credits?api_key=${KEY}`),
        ])
        const pData = await pRes.json()
        const cData = await cRes.json()

        if (cancelled) return
        if (pData.status_code) throw new Error(pData.status_message)

        setPerson(pData)

        // Filter and sort credits by popularity / date
        const allCredits = [
          ...(cData.cast || []).map((c) => ({ ...c, role: c.character || 'Actor' })),
          ...(cData.crew || [])
            .filter((c) => ['Director', 'Producer', 'Writer'].includes(c.job))
            .map((c) => ({ ...c, role: c.job })),
        ]

        // Deduplicate credits by ID + media_type
        const seen = new Set()
        const unique = allCredits.filter((item) => {
          const key = `${item.media_type || 'movie'}-${item.id}`
          if (seen.has(key)) return false
          seen.add(key)
          return (item.poster_path || item.backdrop_path) && !item.adult
        })

        // Sort by popularity descending
        unique.sort((a, b) => (b.popularity || 0) - (a.popularity || 0))

        setCredits(unique)
      } catch (err) {
        if (!cancelled) setError('Could not load actor profile.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    loadPerson()
    return () => {
      cancelled = true
    }
  }, [personId])

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  if (!personId) return null

  const filteredCredits = credits.filter((c) => {
    if (filter === 'movie') return c.media_type === 'movie' || (!c.media_type && c.title)
    if (filter === 'tv') return c.media_type === 'tv' || (!c.media_type && c.name)
    return true
  })

  return (
    <div className="personOverlay" onClick={onClose} role="dialog" aria-modal="true">
      <div className="personModal" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="personCloseBtn"
          onClick={onClose}
          aria-label="Close profile"
        >
          ✕
        </button>

        {loading && (
          <div className="personLoading">
            <span className="cmdSpinner" />
            <p>Loading filmography…</p>
          </div>
        )}

        {error && (
          <div className="personError">
            <p>{error}</p>
            <button type="button" className="settingsActionBtn" onClick={onClose}>
              Close
            </button>
          </div>
        )}

        {!loading && person && (
          <div className="personContent">
            {/* Person Header Banner */}
            <div className="personHeader">
              <div className="personAvatar">
                {person.profile_path ? (
                  <img
                    src={`${PROFILE_IMG}${person.profile_path}`}
                    alt={person.name}
                    loading="lazy"
                  />
                ) : (
                  <div className="personAvatarFallback">
                    <Icon name="film" size={32} />
                  </div>
                )}
              </div>

              <div className="personMeta">
                <span className="personDeptBadge">
                  {person.known_for_department || 'Artist'}
                </span>
                <h2 className="personName">{person.name}</h2>
                <div className="personFacts">
                  {person.birthday && (
                    <span>
                      Born {person.birthday.slice(0, 4)}
                      {person.place_of_birth ? ` in ${person.place_of_birth.split(',').pop().trim()}` : ''}
                    </span>
                  )}
                  <span>{credits.length} Known Titles</span>
                </div>

                {person.biography && (
                  <div className="personBio">
                    <p>
                      {bioExpanded || person.biography.length <= 220
                        ? person.biography
                        : `${person.biography.slice(0, 220)}…`}
                    </p>
                    {person.biography.length > 220 && (
                      <button
                        type="button"
                        className="personBioToggle"
                        onClick={() => setBioExpanded(!bioExpanded)}
                      >
                        {bioExpanded ? 'Show less' : 'Read full biography'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Filmography Section */}
            <div className="personFilmography">
              <div className="personFilmHead">
                <div className="personFilmTitle">Filmography ({filteredCredits.length})</div>
                <div className="personFilmFilters">
                  <button
                    type="button"
                    className={`personFilterBtn ${filter === 'all' ? 'is-active' : ''}`}
                    onClick={() => setFilter('all')}
                  >
                    All ({credits.length})
                  </button>
                  <button
                    type="button"
                    className={`personFilterBtn ${filter === 'movie' ? 'is-active' : ''}`}
                    onClick={() => setFilter('movie')}
                  >
                    Movies
                  </button>
                  <button
                    type="button"
                    className={`personFilterBtn ${filter === 'tv' ? 'is-active' : ''}`}
                    onClick={() => setFilter('tv')}
                  >
                    Shows
                  </button>
                </div>
              </div>

              <div className="personCreditsGrid">
                {filteredCredits.map((item) => {
                  const isTv = item.media_type === 'tv' || !item.title
                  const itemTitle = item.title || item.name || 'Untitled'
                  const itemYear = (item.release_date || item.first_air_date || '').slice(0, 4)
                  const targetHref = `/${isTv ? 'tv' : 'movie'}/${item.id}`

                  return (
                    <Link
                      key={`${item.media_type || 'm'}-${item.id}`}
                      href={targetHref}
                      className="personCreditCard"
                      onClick={onClose}
                    >
                      <div className="personCreditPoster">
                        {item.poster_path ? (
                          <img
                            src={`${POSTER_SM}${item.poster_path}`}
                            alt={itemTitle}
                            loading="lazy"
                          />
                        ) : (
                          <div className="personCreditPosterFallback">
                            <Icon name={isTv ? 'tv' : 'film'} />
                          </div>
                        )}
                        <div className="personCreditOverlay">
                          <span className="personCreditPlayIcon">
                            <Icon name="play" />
                          </span>
                        </div>
                      </div>
                      <div className="personCreditInfo">
                        <strong className="personCreditTitle">{itemTitle}</strong>
                        <div className="personCreditSub">
                          {itemYear && <span className="personCreditYear">{itemYear}</span>}
                          {item.role && <span className="personCreditRole">as {item.role}</span>}
                        </div>
                      </div>
                    </Link>
                  )
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
