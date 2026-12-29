'use client'

import { useEffect, useState, useMemo, useCallback } from 'react'
import WatchPlayer from './WatchPlayer'
import PlayerErrorBoundary from './PlayerErrorBoundary'
import BrandLogo from './BrandLogo'
import { useRouter, useSearchParams } from 'next/navigation'

const API = '/api/tmdb'
const WIDE = 'https://image.tmdb.org/t/p/w1280'
const IMG = 'https://image.tmdb.org/t/p/w500'

export default function EmbedPlayer({
  kind = 'movie',
  id: propId,
  initialSeason = 1,
  initialEpisode = 1,
}) {
  const router = useRouter()
  const searchParams = useSearchParams()

  const cleanId = String(propId || '').replace(/[^0-9]/g, '')
  const isTv = kind === 'tv'

  // Parse season & episode from query params if available (e.g. ?s=1&e=2 or ?season=1&episode=2)
  const qSeason = parseInt(searchParams?.get('s') || searchParams?.get('season') || String(initialSeason), 10) || 1
  const qEpisode = parseInt(searchParams?.get('e') || searchParams?.get('episode') || String(initialEpisode), 10) || 1

  const [season, setSeason] = useState(qSeason)
  const [episode, setEpisode] = useState(qEpisode)
  const [nonce, setNonce] = useState(Date.now())

  const [info, setInfo] = useState(null)
  const [episodes, setEpisodes] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Check if a specific server was requested in query (e.g. ?server=castle, ?server=venus, ?server=vidlink)
  useEffect(() => {
    const qServer = searchParams?.get('server')
    if (qServer) {
      try {
        localStorage.setItem('streak.server', qServer)
      } catch {}
    }
  }, [searchParams])

  // Fetch TMDB metadata
  useEffect(() => {
    if (!cleanId) {
      setError('Invalid media ID')
      setLoading(false)
      return
    }

    let cancelled = false
    setLoading(true)
    setError('')

    fetch(`${API}/${kind}/${cleanId}`)
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load title')
        return res.json()
      })
      .then((data) => {
        if (cancelled) return
        if (data.status_code || data.error || !data.id) {
          throw new Error(data.status_message || data.error || 'Title not found')
        }
        setInfo(data)
        setLoading(false)
        const displayTitle = data.title || data.name || '4movie'
        document.title = `${displayTitle} | 4movie Embed`
      })
      .catch((err) => {
        if (cancelled) return
        console.warn('[EmbedPlayer] TMDB info fetch error:', err)
        // Even if TMDB fails, we can proceed with fallback title
        setInfo({ id: cleanId, title: `Title ${cleanId}` })
        setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [kind, cleanId])

  // Fetch TV episodes for current season
  useEffect(() => {
    if (!isTv || !cleanId) return
    let cancelled = false

    fetch(`${API}/tv/${cleanId}/season/${season}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return
        setEpisodes(
          (data.episodes || []).map((ep) => ({
            n: ep.episode_number,
            title: ep.name,
            runtime: ep.runtime,
            vote: ep.vote_average,
            still: ep.still_path,
          }))
        )
      })
      .catch(() => {
        if (!cancelled) setEpisodes([])
      })

    return () => {
      cancelled = true
    }
  }, [isTv, cleanId, season])

  // Next episode helper
  const nextEpisode = useCallback((s, e) => {
    if (!isTv || !info) return null
    const list = (info.seasons || []).filter((x) => x.season_number > 0)
    const cur = list.find((x) => x.season_number === s)
    const count = cur?.episode_count || episodes.length
    if (e < count) return { s, e: e + 1 }
    const nextS = list.find((x) => x.season_number === s + 1)
    if (nextS) return { s: s + 1, e: 1 }
    return null
  }, [isTv, info, episodes])

  const title = info?.title || info?.name || ''
  const year = String(info?.release_date || info?.first_air_date || '').slice(0, 4)
  const vote = info?.vote_average ? info.vote_average.toFixed(1) : null
  const poster = info?.poster_path ? `${IMG}${info.poster_path}` : ''
  const backdrop = info?.backdrop_path ? `${WIDE}${info.backdrop_path}` : poster

  const runtime = useMemo(() => {
    if (isTv) {
      const epMatch = episodes.find((ep) => ep.n === episode)
      return epMatch?.runtime || info?.episode_run_time?.[0] || 0
    }
    return info?.runtime || 0
  }, [isTv, episodes, episode, info])

  const fullWatchUrl = `https://4movie.sbs/${kind}/${cleanId}${isTv ? `?s=${season}&e=${episode}` : ''}`

  if (error && !info) {
    return (
      <div style={styles.errorContainer}>
        <BrandLogo />
        <h2 style={{ fontSize: '1.25rem', margin: '16px 0 8px 0', color: '#f87171' }}>Unable to Load Media</h2>
        <p style={{ color: '#94a3b8', fontSize: '0.9rem', maxWidth: '360px', margin: '0 0 20px 0' }}>{error}</p>
        <a href={fullWatchUrl} target="_blank" rel="noopener noreferrer" style={styles.primaryBtn}>
          Watch on 4movie.sbs ↗
        </a>
      </div>
    )
  }

  return (
    <div style={styles.embedWrapper}>
      {/* Edge-to-Edge Standalone Watch Player */}
      <PlayerErrorBoundary
        resetKey={`${season}-${episode}-${nonce}`}
        onClose={() => {}}
        onRetry={() => setNonce(Date.now())}
      >
        <div className="Player is-open" style={styles.playerContainer}>
          <WatchPlayer
            isEmbed={true}
            kind={kind}
            id={cleanId}
            season={isTv ? season : null}
            episode={isTv ? episode : null}
            title={title}
            year={year}
            vote={vote}
            backdrop={backdrop}
            next={isTv ? nextEpisode(season, episode) : null}
            runtime={runtime}
            seasons={info?.seasons}
            episodes={episodes}
            onSelectSeason={(s) => setSeason(s)}
            onSelectEpisode={(s, e) => {
              setSeason(s)
              setEpisode(e)
              setNonce(Date.now())
            }}
            onNext={(target) => {
              const n = target || nextEpisode(season, episode)
              if (n) {
                setSeason(n.s)
                setEpisode(n.e)
                setNonce(Date.now())
              }
            }}
            onClose={() => {
              // In embed mode, "Back" refreshes player
              setNonce(Date.now())
            }}
          />
        </div>
      </PlayerErrorBoundary>

      {/* Subtle 4movie Watermark & Outbound Link */}
      <a
        href={fullWatchUrl}
        target="_blank"
        rel="noopener noreferrer"
        style={styles.watermark}
        title="Watch full version on 4movie.sbs"
      >
        <span style={styles.watermarkDot} />
        4movie
      </a>
    </div>
  )
}

const styles = {
  embedWrapper: {
    position: 'fixed',
    inset: 0,
    width: '100vw',
    height: '100vh',
    background: '#000',
    overflow: 'hidden',
    userSelect: 'none',
  },
  playerContainer: {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
    background: '#000',
    zIndex: 1,
  },
  watermark: {
    position: 'absolute',
    top: '14px',
    left: '16px',
    zIndex: 10,
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '4px 10px',
    borderRadius: '999px',
    background: 'rgba(15, 15, 20, 0.65)',
    backdropFilter: 'blur(8px)',
    border: '1px solid rgba(255, 255, 255, 0.12)',
    color: '#f8fafc',
    fontSize: '0.75rem',
    fontWeight: 700,
    letterSpacing: '0.04em',
    textDecoration: 'none',
    opacity: 0.7,
    transition: 'opacity 0.2s ease, transform 0.2s ease',
    pointerEvents: 'auto',
  },
  watermarkDot: {
    width: '6px',
    height: '6px',
    borderRadius: '50%',
    background: '#e50914',
    boxShadow: '0 0 8px rgba(229, 9, 20, 0.8)',
  },
  errorContainer: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100vw',
    height: '100vh',
    background: '#090a0f',
    color: '#fff',
    textAlign: 'center',
    padding: '20px',
    fontFamily: 'system-ui, -apple-system, sans-serif',
  },
  primaryBtn: {
    padding: '10px 20px',
    borderRadius: '8px',
    background: '#e50914',
    color: '#fff',
    fontWeight: 700,
    textDecoration: 'none',
    fontSize: '0.9rem',
    boxShadow: '0 4px 14px rgba(229, 9, 20, 0.4)',
  },
}
