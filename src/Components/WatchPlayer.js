'use client'
import { useCallback, useEffect, useState } from 'react'
import { resolveStreaming, resolveSubtitles } from '../modules'
import Icon from './Icon'
import StreamPlayer from './StreamPlayer'
import IframeWithFallback from './IframeWithFallback'

const SERVER_KEY = 'streak.server'
const TMDB_KEY = '84120436235fe71398e95a662f44db8b'

const SERVERS = [
  {
    id: 'vidlink',
    name: 'Server 1 (VidLink)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidlink.pro/tv/${id}/${s}/${e}?primaryColor=e50914&secondaryColor=ffffff&iconColor=ff3b47&autonext=true`
        : `https://vidlink.pro/movie/${id}?primaryColor=e50914&secondaryColor=ffffff&iconColor=ff3b47`,
  },
  {
    id: 'autoembed',
    name: 'Server 2 (AutoEmbed)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://player.autoembed.cc/embed/tv/${id}/${s}/${e}`
        : `https://player.autoembed.cc/embed/movie/${id}`,
  },
  {
    id: 'vidlove',
    name: 'Server 3 (VidLove)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://player.vidlove.cc/embed/tv/${id}/${s}/${e}`
        : `https://player.vidlove.cc/embed/movie/${id}`,
  },
  {
    id: 'smashy',
    name: 'Server 4 (Smashy)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://embed.smashystream.com/playere.php?tmdb=${id}&season=${s}&episode=${e}`
        : `https://embed.smashystream.com/playere.php?tmdb=${id}`,
  },
  {
    id: 'vidsrc',
    name: 'Server 5 (VidSrc)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidsrc.pm/embed/tv/${id}/${s}/${e}`
        : `https://vidsrc.pm/embed/movie/${id}`,
  },
  { id: 'auto', name: 'Auto' },
]

function readServer() {
  if (typeof window === 'undefined') return 'vidlink'
  try {
    const v = localStorage.getItem(SERVER_KEY)
    if (!v || v === 'vidsrc' || v === 'vidsrcme' || v === 'auto') return 'vidlink'
    return SERVERS.some((s) => s.id === v) ? v : 'vidlink'
  } catch {
    return 'vidlink'
  }
}

export default function WatchPlayer({
  kind,
  id,
  season,
  episode,
  title,
  year,
  backdrop,
  next,
  runtime,
  seasons: initialSeasons,
  episodes: initialEpisodes,
  onSelectSeason,
  onSelectEpisode,
  onClose,
  onNext,
}) {
  const [progress, setProgress] = useState({ message: 'Starting…', pct: 8, module: '' })
  const [source, setSource] = useState(null)
  const [error, setError] = useState('')
  const [chrome, setChrome] = useState(true)
  const [offerNext, setOfferNext] = useState(false)
  const [server, setServer] = useState('auto')
  const [serverMenuOpen, setServerMenuOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)

  // Internal season and episode tracking
  const [curSeason, setCurSeason] = useState(season || 1)
  const [curEpisode, setCurEpisode] = useState(episode || 1)
  const [seasonsList, setSeasonsList] = useState(
    initialSeasons?.filter((s) => s.season_number > 0) || []
  )
  const [episodesMap, setEpisodesMap] = useState({})

  useEffect(() => {
    setServer(readServer())
  }, [])

  useEffect(() => {
    if (season != null) setCurSeason(season)
  }, [season])

  useEffect(() => {
    if (episode != null) setCurEpisode(episode)
  }, [episode])

  useEffect(() => {
    if (initialSeasons?.length) {
      setSeasonsList(initialSeasons.filter((s) => s.season_number > 0))
    }
  }, [initialSeasons])

  useEffect(() => {
    if (initialEpisodes?.length) {
      setEpisodesMap((prev) => ({ ...prev, [curSeason]: initialEpisodes }))
    }
  }, [initialEpisodes, curSeason])

  // Fetch show details if seasonsList is empty and kind is tv
  useEffect(() => {
    if (kind !== 'tv' || !id || seasonsList.length > 0) return
    let cancelled = false
    fetch(`https://api.themoviedb.org/3/tv/${id}?api_key=${TMDB_KEY}`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled && data.seasons) {
          setSeasonsList(data.seasons.filter((s) => s.season_number > 0))
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [kind, id, seasonsList.length])

  // Fetch episodes for current season if not cached
  useEffect(() => {
    if (kind !== 'tv' || !id || !curSeason) return
    if (episodesMap[curSeason]?.length) return
    let cancelled = false
    fetch(`https://api.themoviedb.org/3/tv/${id}/season/${curSeason}?api_key=${TMDB_KEY}`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled && data.episodes) {
          const list = data.episodes.map((ep) => ({
            n: ep.episode_number,
            title: ep.name,
            runtime: ep.runtime,
            vote: ep.vote_average,
            still: ep.still_path,
            overview: ep.overview,
          }))
          setEpisodesMap((prev) => ({ ...prev, [curSeason]: list }))
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [kind, id, curSeason, episodesMap])

  function pickServer(v) {
    setServer(v)
    try {
      localStorage.setItem(SERVER_KEY, v)
    } catch {
      /* ignore */
    }
  }

  function handleEpisodeClick(s, e) {
    setCurSeason(s)
    setCurEpisode(e)
    onSelectEpisode?.(s, e)
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setDrawerOpen(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    async function run() {
      setSource(null)
      setError('')
      setOfferNext(false)
      setProgress({ message: 'Starting…', pct: 8, module: '' })
      const ctx = {
        kind,
        id,
        season: curSeason,
        episode: curEpisode,
        onProgress: (p) => {
          if (!cancelled) setProgress((prev) => ({ ...prev, ...p }))
        },
      }
      const report = (info) => {
        try {
          ctx.onProgress?.(info)
        } catch {
          /* ignore */
        }
      }
      const withTimeout = (p, ms, label) =>
        Promise.race([
          p,
          new Promise((res) =>
            setTimeout(() => {
              report({ message: `${label} is slow — continuing…` })
              res(null)
            }, ms)
          ),
        ])
      const picked = SERVERS.find((s) => s.id === server)
      const probeHost = (s) => {
        let url = ''
        try {
          url = s.url(kind, id, curSeason, curEpisode)
        } catch {
          return Promise.resolve(null)
        }
        return Promise.race([
          fetch(url, { mode: 'no-cors', credentials: 'omit' })
            .then(() => s)
            .catch(() => null),
          new Promise((res) => setTimeout(() => res(null), 6000)),
        ])
      }
      const firstReachable = async () => {
        const pool = SERVERS.filter((s) => s.id !== 'auto')
        const results = await Promise.all(pool.map(probeHost))
        for (const s of pool) {
          const hit = results.find((r) => r && r.id === s.id)
          if (hit) return hit
        }
        return null
      }
      if (picked && picked.id !== 'auto') {
        const url = picked.url(kind, id, curSeason, curEpisode)
        const extraSubs = await withTimeout(resolveSubtitles(ctx), 8000, 'Subtitles')
        if (cancelled) return
        setSource({
          type: 'iframe',
          url,
          subtitles: extraSubs || [],
          module: { name: picked.name },
        })
        setProgress({ message: 'Loading stream…', pct: 100 })
        return
      }
      let stream = null
      try {
        stream = await withTimeout(resolveStreaming(ctx), 10000, 'Server')
      } catch {
        stream = null
      }
      if (cancelled) return
      if (!stream?.url || stream.url.includes('vidsrcme.ru')) {
        report({ message: 'Connecting to server…', pct: 85 })
        const fb = await firstReachable()
        if (cancelled) return
        if (!fb) {
          setError('No server is reachable — check your connection, then try again.')
          return
        }
        report({ message: 'Loading stream…', pct: 90 })
        stream = {
          type: 'iframe',
          url: fb.url(kind, id, curSeason, curEpisode),
          module: { name: fb.name },
          subtitles: [],
        }
      }
      const extraSubs = await withTimeout(resolveSubtitles(ctx), 8000, 'Subtitles')
      if (cancelled) return
      if (stream?.url) {
        const subtitles = [...(stream.subtitles || []), ...(extraSubs || [])]
        setSource({ ...stream, subtitles })
      } else setError('No enabled module returned a stream.')
    }
    run()
    return () => {
      cancelled = true
    }
  }, [kind, id, curSeason, curEpisode, server])

  useEffect(() => {
    if (!chrome) return
    if (drawerOpen || serverMenuOpen) return
    const t = setTimeout(() => setChrome(false), 3200)
    return () => clearTimeout(t)
  }, [chrome, source, drawerOpen, serverMenuOpen])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (drawerOpen) {
          setDrawerOpen(false)
          return
        }
        if (serverMenuOpen) {
          setServerMenuOpen(false)
          return
        }
        onClose?.()
      }
      if ((e.key === 'n' || e.key === 'N') && next && offerNext) onNext?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, onNext, next, offerNext, drawerOpen, serverMenuOpen])

  const onTime = useCallback(
    ({ current, duration }) => {
      if (!next || !duration || duration < 20) return
      const remain = duration - current
      const tail = Math.min(30, Math.max(15, duration * 0.045))
      const listed = runtime > 0 ? runtime * 60 : 0
      const inCredits =
        listed && duration > listed + 20 && current >= Math.max(0, listed - 10)
      setOfferNext(remain <= tail || inCredits)
    },
    [next, runtime]
  )

  const activeEpisodes = episodesMap[curSeason] || initialEpisodes || []
  const currentEpInfo = activeEpisodes.find((ep) => ep.n === curEpisode)
  const currentEpTitle = currentEpInfo?.title || ''

  const label =
    kind === 'tv'
      ? `S${curSeason} E${curEpisode}${currentEpTitle ? ` · ${currentEpTitle}` : ''}`
      : title

  return (
    <div
      className={`watchPlayer ${chrome || drawerOpen || serverMenuOpen ? 'is-chrome' : ''}`}
      onMouseMove={() => setChrome(true)}
      onClick={() => {
        setChrome(true)
        if (serverMenuOpen) setServerMenuOpen(false)
      }}
    >
      {/* 7movies-style Top Watch Header */}
      <div className="watchBar" onClick={(e) => e.stopPropagation()}>
        <div className="watchLeftGroup">
          <button
            type="button"
            className="watchClose"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              onClose?.()
            }}
            aria-label="Back"
            title="Back to details"
          >
            <Icon name="chevron-left" size={20} />
          </button>
          <div className="watchTop">
            <p>{title}</p>
            {kind === 'tv' ? (
              <span>{label}</span>
            ) : year ? (
              <span>{year}</span>
            ) : null}
          </div>
        </div>

        {/* 7movies Center Server Control */}
        <div className="unified-server-control">
          <button
            type="button"
            className="unified-server-pill"
            onClick={(e) => {
              e.stopPropagation()
              setServerMenuOpen((v) => !v)
            }}
            aria-expanded={serverMenuOpen}
          >
            <span className="unified-server-dot" />
            <span>{SERVERS.find((s) => s.id === server)?.name || 'Server'}</span>
            <Icon name="chevron-down" size={14} />
          </button>
          {serverMenuOpen && (
            <div className="unified-server-menu">
              {SERVERS.map((s) => {
                const isSelected = s.id === server
                return (
                  <button
                    key={s.id}
                    type="button"
                    className={`unified-server-item ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => {
                      pickServer(s.id)
                      setServerMenuOpen(false)
                    }}
                  >
                    <span>{s.name}</span>
                    {isSelected && <Icon name="check" size={15} />}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* 7movies Right Group: Episodes Drawer Toggle & External Link */}
        <div className="watchRightGroup">
          {kind === 'tv' && (
            <button
              type="button"
              className={`unified-episodes-toggle-btn ${drawerOpen ? 'is-active' : ''}`}
              onClick={(e) => {
                e.stopPropagation()
                setDrawerOpen((v) => !v)
              }}
              title="Toggle Episodes Drawer"
            >
              <Icon name="grid" size={15} />
              <span>Episodes</span>
            </button>
          )}
          {source?.url && (
            <a
              className="watchOpen"
              href={source.url}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              title="Open stream in a new tab"
            >
              <Icon name="external-link" size={16} />
            </a>
          )}
        </div>
      </div>

      {/* 7movies Floating Episodes FAB (Right Edge) for TV */}
      {kind === 'tv' && !drawerOpen && (
        <button
          type="button"
          className="unified-watch-episodes-toggle"
          onClick={(e) => {
            e.stopPropagation()
            setDrawerOpen(true)
          }}
          title="Browse Episodes"
          aria-label="Browse Episodes"
        >
          <Icon name="grid" size={20} />
        </button>
      )}

      {/* 7movies In-Player Episodes Drawer */}
      {kind === 'tv' && drawerOpen && (
        <div
          className="unified-watch-episodes-panel"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="unified-episodes-head">
            <div className="unified-episodes-head-copy">
              <div className="unified-episodes-eyebrow">
                SEASON {curSeason} · {activeEpisodes.length} EPISODES
              </div>
              <h2 className="unified-episodes-title">{title}</h2>
            </div>
            <button
              type="button"
              className="unified-episodes-close"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close episodes"
            >
              <Icon name="x" size={16} />
            </button>
          </div>

          {seasonsList.length > 1 && (
            <div className="unified-episodes-toolbar">
              <select
                value={curSeason}
                onChange={(e) => {
                  const s = Number(e.target.value)
                  setCurSeason(s)
                  onSelectSeason?.(s)
                }}
                aria-label="Select Season"
              >
                {seasonsList.map((s) => (
                  <option key={s.season_number} value={s.season_number}>
                    Season {s.season_number}
                    {s.episode_count ? ` (${s.episode_count} eps)` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="unified-episodes-list">
            {activeEpisodes.map((ep) => {
              const isSelected = curEpisode === ep.n
              const stillUrl = ep.still
                ? `https://image.tmdb.org/t/p/w300${ep.still}`
                : backdrop || ''
              return (
                <div
                  key={ep.n}
                  className={`unified-episode-card ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => handleEpisodeClick(curSeason, ep.n)}
                >
                  <div className="unified-episode-thumb">
                    {stillUrl ? (
                      <img src={stillUrl} alt={ep.title || `Episode ${ep.n}`} loading="lazy" />
                    ) : (
                      <div style={{ width: '100%', height: '100%', background: '#1c1f26' }} />
                    )}
                    <span className="unified-episode-num">{ep.n}</span>
                    {isSelected && (
                      <div className="unified-episode-playing-badge">
                        <Icon name="play" size={14} />
                      </div>
                    )}
                  </div>
                  <div className="unified-episode-info">
                    <span className="unified-episode-meta">
                      E{ep.n}{ep.runtime ? ` · ${ep.runtime} MIN` : ''}
                    </span>
                    <strong className="unified-episode-name">
                      {ep.title || `Episode ${ep.n}`}
                    </strong>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* 7movies-style Loading State */}
      {!source && !error && (
        <div className="watchLoad">
          <div className="watchLoad-brand">
            4MOVIE<span>.</span>
          </div>
          <div className="watchLoad-line">CONNECTING TO SERVER…</div>
          <div className="watchLoadBar">
            <span />
          </div>
        </div>
      )}

      {error && (
        <div className="watchLoad">
          <p>{error}</p>
          <button type="button" className="watchNext" onClick={onClose}>
            Back
          </button>
        </div>
      )}

      {source &&
        (source.type === 'hls' ||
        /\.m3u8(\?|$)/i.test(source.url) ||
        source.url.includes('/api/hls-proxy') ? (
          <StreamPlayer
            url={source.url}
            title={label}
            subtitles={source.subtitles}
            next={next}
            onNext={onNext}
            onEnded={() => next && onNext?.()}
            onTime={onTime}
          />
        ) : (
          <IframeWithFallback
            key={source.url}
            src={source.url}
            kind={kind}
            id={id}
            season={curSeason}
            episode={curEpisode}
            onFallback={(_serverName, _nextUrl, serverId) => {
              if (serverId) {
                setServer(serverId)
                try {
                  localStorage.setItem(SERVER_KEY, serverId)
                } catch {
                  /* ignore */
                }
              }
            }}
            onLoad={() => {}}
          />
        ))}

      {next && source && offerNext && (
        <button
          type="button"
          className="watchNext is-offer"
          onClick={onNext}
        >
          Next episode
          <small>
            S{next.s} E{next.e}
          </small>
        </button>
      )}
    </div>
  )
}
