'use client'
import { useCallback, useEffect, useState } from 'react'
import { resolveStreaming, resolveSubtitles } from '../modules'
import Icon from './Icon'
import StreamPlayer from './StreamPlayer'
import IframeWithFallback from './IframeWithFallback'
import ShareModal from './ShareModal'
import SubtitleSettingsModal from './SubtitleSettingsModal'
import { saveContinueWatching, getContinueWatching } from '../lib/continueWatching'

const SERVER_KEY = 'streak.server'
const TMDB_KEY = '84120436235fe71398e95a662f44db8b'

const SERVERS = [
  {
    id: 'castle',
    name: 'Server 1 (Castle - Multi-Audio)',
    isDirect: true,
  },
  {
    id: 'vidrift',
    name: 'Server 2 (VidRift)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://embed.vidrift.in/embed/tv/${id}/${s}/${e}`
        : `https://embed.vidrift.in/embed/movie/${id}`,
  },
  {
    id: 'vidsrc',
    name: 'Server 3 (VidSrc)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidsrc.pm/embed/tv/${id}/${s}/${e}`
        : `https://vidsrc.pm/embed/movie/${id}`,
  },
  {
    id: 'vidy',
    name: 'Server 4 (Vidy)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://www.vidy.st/tv/${id}/${s}/${e}`
        : `https://www.vidy.st/movie/${id}`,
  },
  { id: 'auto', name: 'Auto' },
]

function readServer() {
  if (typeof window === 'undefined') return 'castle'
  try {
    const v = localStorage.getItem(SERVER_KEY)
    if (!v || v === 'vidsrcme' || v === 'autoembed' || v === 'vidlink' || v === 'vidlove' || v === 'smashy') return 'castle'
    return SERVERS.some((s) => s.id === v) ? v : 'castle'
  } catch {
    return 'castle'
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
  const [availableTracks, setAvailableTracks] = useState([])
  const [selectedTrack, setSelectedTrack] = useState(null)
  const [audioMenuOpen, setAudioMenuOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [isMini, setIsMini] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const [subModalOpen, setSubModalOpen] = useState(false)
  const [sleepTimerMenuOpen, setSleepTimerMenuOpen] = useState(false)
  const [sleepTimerRemaining, setSleepTimerRemaining] = useState(null) // in seconds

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

  // Sleep Timer countdown interval
  useEffect(() => {
    if (sleepTimerRemaining === null || sleepTimerRemaining <= 0) return
    const interval = setInterval(() => {
      setSleepTimerRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(interval)
          onClose?.()
          return null
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(interval)
  }, [sleepTimerRemaining, onClose])

  function setSleepTimer(mins) {
    if (!mins) {
      setSleepTimerRemaining(null)
    } else {
      setSleepTimerRemaining(mins * 60)
    }
    setSleepTimerMenuOpen(false)
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {})
    } else {
      document.exitFullscreen?.().catch(() => {})
    }
  }

  function formatTimer(secs) {
    if (!secs) return ''
    const m = Math.floor(secs / 60)
    const s = secs % 60
    return `${m}:${s < 10 ? '0' : ''}${s}`
  }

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

  function handleSelectTrack(track) {
    setSelectedTrack(track)
    setAudioMenuOpen(false)
    setSource((prev) => ({
      type: 'hls',
      url: track.url,
      subtitles: track.subtitles || prev?.subtitles || [],
      module: { name: track.name },
    }))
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
      if (picked && (picked.id === 'castle' || picked.id === 'auto')) {
        report({ message: 'Resolving Castle multi-audio stream…', pct: 35 })
        let streams = []
        try {
          const q = new URLSearchParams({
            tmdb: String(id),
            type: kind,
            season: String(curSeason),
            episode: String(curEpisode),
          })
          if (title) q.set('title', title)
          if (year) q.set('year', String(year))
          const res = await fetch(`/api/castle?${q.toString()}`, { signal: AbortSignal.timeout(9000) })
          if (res.ok) {
            const data = await res.json()
            if (data?.ok && Array.isArray(data.streams)) {
              streams = data.streams
            }
          }
        } catch (e) {
          console.warn('Castle stream fetch failed:', e)
        }
        if (cancelled) return
        if (streams.length > 0) {
          const primary = streams[0]
          setAvailableTracks(streams)
          setSelectedTrack(primary)
          setSource({
            type: 'hls',
            url: primary.url,
            subtitles: primary.subtitles || [],
            module: { name: primary.name },
          })
          setProgress({ message: 'Stream ready!', pct: 100 })
          return
        }
        // Fallback to Server 2 (VidRift) if Castle has no stream for this title
        const fallback = SERVERS.find((s) => s.id === 'vidrift') || SERVERS[1]
        if (fallback?.url) {
          report({ message: 'Switching to mirror server…', pct: 85 })
          setAvailableTracks([])
          setSelectedTrack(null)
          setSource({
            type: 'iframe',
            url: fallback.url(kind, id, curSeason, curEpisode),
            subtitles: [],
            module: { name: fallback.name },
          })
          setProgress({ message: 'Loading stream…', pct: 100 })
          return
        }
      }
      if (picked && picked.id !== 'auto' && picked.url) {
        setAvailableTracks([])
        setSelectedTrack(null)
        const url = picked.url(kind, id, curSeason, curEpisode)
        setSource({
          type: 'iframe',
          url,
          subtitles: [],
          module: { name: picked.name },
        })
        setProgress({ message: 'Loading stream…', pct: 100 })
        resolveSubtitles(ctx).then((extraSubs) => {
          if (!cancelled && extraSubs?.length) {
            setSource((prev) => (prev ? { ...prev, subtitles: extraSubs } : prev))
          }
        }).catch(() => {})
        return
      }
      let stream = null
      try {
        stream = await withTimeout(resolveStreaming(ctx), 3500, 'Server')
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
      if (cancelled) return
      if (stream?.url) {
        setSource(stream)
        resolveSubtitles(ctx).then((extraSubs) => {
          if (!cancelled && extraSubs?.length) {
            setSource((prev) => (prev ? { ...prev, subtitles: [...(prev.subtitles || []), ...extraSubs] } : prev))
          }
        }).catch(() => {})
      } else setError('No enabled module returned a stream.')
    }
    run()
    return () => {
      cancelled = true
    }
  }, [kind, id, curSeason, curEpisode, server])

  useEffect(() => {
    if (!chrome) return
    if (drawerOpen || serverMenuOpen || shortcutsOpen || sleepTimerMenuOpen) return
    const t = setTimeout(() => setChrome(false), 3200)
    return () => clearTimeout(t)
  }, [chrome, source, drawerOpen, serverMenuOpen, shortcutsOpen, sleepTimerMenuOpen])

  useEffect(() => {
    const onKey = (e) => {
      const isInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)
      if (isInput) return

      if (e.key === 'Escape') {
        if (shortcutsOpen) {
          setShortcutsOpen(false)
          return
        }
        if (sleepTimerMenuOpen) {
          setSleepTimerMenuOpen(false)
          return
        }
        if (drawerOpen) {
          setDrawerOpen(false)
          return
        }
        if (serverMenuOpen) {
          setServerMenuOpen(false)
          return
        }
        if (isMini) {
          setIsMini(false)
          return
        }
        onClose?.()
      } else if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault()
        setShortcutsOpen((v) => !v)
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault()
        toggleFullscreen()
      } else if (e.key === 'p' || e.key === 'P') {
        e.preventDefault()
        setIsMini((v) => !v)
      } else if (e.key === 'e' || e.key === 'E') {
        if (kind === 'tv') {
          e.preventDefault()
          setDrawerOpen((v) => !v)
        }
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault()
        setServerMenuOpen((v) => !v)
      } else if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault()
        setSleepTimerMenuOpen((v) => !v)
      }
      if ((e.key === 'n' || e.key === 'N') && next && offerNext) onNext?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, onNext, next, offerNext, drawerOpen, serverMenuOpen, shortcutsOpen, sleepTimerMenuOpen, isMini, kind])

  useEffect(() => {
    if (id && kind && title) {
      saveContinueWatching({
        id,
        kind,
        title,
        backdrop,
        season: curSeason,
        episode: curEpisode,
      })
    }
  }, [id, kind, title, backdrop, curSeason, curEpisode])

  const onTime = useCallback(
    ({ current, duration }) => {
      saveContinueWatching({
        id,
        kind,
        title,
        backdrop,
        season: curSeason,
        episode: curEpisode,
        current,
        duration,
      })
      if (!next || !duration || duration < 20) return
      const remain = duration - current
      const tail = Math.min(30, Math.max(15, duration * 0.045))
      const listed = runtime > 0 ? runtime * 60 : 0
      const inCredits =
        listed && duration > listed + 20 && current >= Math.max(0, listed - 10)
      setOfferNext((prev) => {
        const nextVal = Boolean(remain <= tail || inCredits)
        return prev === nextVal ? prev : nextVal
      })
    },
    [next, runtime, id, kind, title, backdrop, curSeason, curEpisode]
  )

  const activeEpisodes = episodesMap[curSeason] || initialEpisodes || []
  const currentEpInfo = activeEpisodes.find((ep) => ep.n === curEpisode)
  const currentEpTitle = currentEpInfo?.title || ''

  const label =
    kind === 'tv'
      ? `S${curSeason} E${curEpisode}${currentEpTitle ? ` · ${currentEpTitle}` : ''}`
      : title

  const savedProgress =
    typeof window !== 'undefined'
      ? getContinueWatching().find(
          (x) =>
            x.kind === kind &&
            String(x.id) === String(id) &&
            (kind === 'movie' || (x.season === curSeason && x.episode === curEpisode))
        )
      : null
  const initialTime =
    savedProgress?.current &&
    savedProgress.current > 15 &&
    (!savedProgress.duration || savedProgress.current < savedProgress.duration - 30)
      ? savedProgress.current
      : 0

  return (
    <div
      className={`watchPlayer ${chrome || drawerOpen || serverMenuOpen || shortcutsOpen || sleepTimerMenuOpen ? 'is-chrome' : ''} ${isMini ? 'is-mini-mode' : ''}`}
      onMouseMove={() => setChrome(true)}
      onClick={() => {
        setChrome(true)
        if (serverMenuOpen) setServerMenuOpen(false)
        if (sleepTimerMenuOpen) setSleepTimerMenuOpen(false)
      }}
    >
      {/* Mini-Player Floating Controls Overlay */}
      {isMini && (
        <div className="miniPlayerControlsOverlay">
          <div className="miniPlayerTitle">{title} {kind === 'tv' ? `(S${curSeason}E${curEpisode})` : ''}</div>
          <div className="miniPlayerBtnGroup">
            <button
              type="button"
              className="miniPlayerBtn"
              onClick={() => setIsMini(false)}
              title="Expand to Full Player"
            >
              <Icon name="maximize" size={16} />
            </button>
            <button
              type="button"
              className="miniPlayerBtn close"
              onClick={onClose}
              title="Close Stream"
            >
              <Icon name="x" size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Top Watch Header */}
      {!isMini && (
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
              title="Back to details (Esc)"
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

          {/* Center Server Control */}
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

            {/* Audio Track Selector for multi-audio streams */}
            {availableTracks.length > 1 && (
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  className="unified-server-pill"
                  onClick={(e) => {
                    e.stopPropagation()
                    setAudioMenuOpen((v) => !v)
                  }}
                  aria-expanded={audioMenuOpen}
                  title="Audio Language"
                  style={{ gap: '6px' }}
                >
                  <Icon name="globe" size={14} />
                  <span>{selectedTrack?.languageName || 'Audio'}</span>
                  <Icon name="chevron-down" size={14} />
                </button>
                {audioMenuOpen && (
                  <div className="unified-server-menu">
                    {availableTracks.map((tr) => {
                      const isSelected = selectedTrack?.url === tr.url
                      return (
                        <button
                          key={tr.name + tr.url}
                          type="button"
                          className={`unified-server-item ${isSelected ? 'is-selected' : ''}`}
                          onClick={() => handleSelectTrack(tr)}
                        >
                          <span>{tr.languageName || tr.name}</span>
                          {isSelected && <Icon name="check" size={15} />}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Group: Sleep Timer, PiP, Shortcuts & Episodes Toggle */}
          <div className="watchRightGroup">
            {/* Sleep Timer */}
            <div className="playerSleepTimerWrapper">
              <button
                type="button"
                className={`playerActionBtn ${sleepTimerRemaining ? 'is-active' : ''}`}
                onClick={(e) => {
                  e.stopPropagation()
                  setSleepTimerMenuOpen((v) => !v)
                }}
                title="Sleep Timer (Z)"
              >
                <Icon name="clock" size={16} />
                {sleepTimerRemaining ? (
                  <span className="sleepTimerCountdown">{formatTimer(sleepTimerRemaining)}</span>
                ) : (
                  <span className="playerBtnLabel">Sleep</span>
                )}
              </button>

              {sleepTimerMenuOpen && (
                <div className="playerSleepMenu" onClick={(e) => e.stopPropagation()}>
                  <div className="playerMenuTitle">Sleep Timer</div>
                  {[
                    { label: 'Off', mins: 0 },
                    { label: '15 Minutes', mins: 15 },
                    { label: '30 Minutes', mins: 30 },
                    { label: '45 Minutes', mins: 45 },
                    { label: '60 Minutes', mins: 60 },
                    { label: '90 Minutes', mins: 90 },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      className="playerMenuItem"
                      onClick={() => setSleepTimer(opt.mins)}
                    >
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Picture-in-Picture Mini Mode */}
            <button
              type="button"
              className="playerActionBtn"
              onClick={() => setIsMini(true)}
              title="Mini-Player Picture-in-Picture (P)"
            >
              <Icon name="minimize" size={16} />
              <span className="playerBtnLabel">Mini</span>
            </button>

            {/* Beam to Mobile / Share */}
            <button
              type="button"
              className="playerActionBtn"
              onClick={() => setShareOpen(true)}
              title="Beam to Phone (QR Code & Share)"
            >
              <Icon name="smartphone" size={16} />
              <span className="playerBtnLabel">Beam</span>
            </button>

            {/* Subtitle Customizer & Timing Calibrator */}
            <button
              type="button"
              className={`playerActionBtn ${subModalOpen ? 'is-active' : ''}`}
              onClick={() => setSubModalOpen(true)}
              title="Subtitle Settings & Sync (C)"
            >
              <Icon name="settings" size={16} />
              <span className="playerBtnLabel">Subs</span>
            </button>

            {/* Keyboard Shortcuts HUD trigger */}
            <button
              type="button"
              className="playerActionBtn"
              onClick={() => setShortcutsOpen(true)}
              title="Keyboard Shortcuts (?)"
            >
              <Icon name="help-circle" size={16} />
            </button>

            {kind === 'tv' && (
              <button
                type="button"
                className={`unified-episodes-toggle-btn ${drawerOpen ? 'is-active' : ''}`}
                onClick={(e) => {
                  e.stopPropagation()
                  setDrawerOpen((v) => !v)
                }}
                title="Toggle Episodes Drawer (E)"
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
      )}

      {/* Floating Episodes FAB (Right Edge) for TV */}
      {!isMini && kind === 'tv' && !drawerOpen && (
        <button
          type="button"
          className="unified-watch-episodes-toggle"
          onClick={(e) => {
            e.stopPropagation()
            setDrawerOpen(true)
          }}
          title="Browse Episodes (E)"
          aria-label="Browse Episodes"
        >
          <Icon name="grid" size={20} />
        </button>
      )}

      {/* Keyboard Shortcuts Modal */}
      {shortcutsOpen && (
        <div className="shortcutsHudOverlay" onClick={() => setShortcutsOpen(false)}>
          <div className="shortcutsHudModal" onClick={(e) => e.stopPropagation()}>
            <div className="shortcutsHudHead">
              <div className="shortcutsHudTitle">
                <Icon name="help-circle" />
                <h3>Keyboard Shortcuts</h3>
              </div>
              <button
                type="button"
                className="shortcutsHudClose"
                onClick={() => setShortcutsOpen(false)}
              >
                ✕
              </button>
            </div>
            <div className="shortcutsHudGrid">
              <div className="shortcutRow">
                <span className="shortcutDesc">Play / Pause</span>
                <span className="shortcutKey">Space / K</span>
              </div>
              <div className="shortcutRow">
                <span className="shortcutDesc">Toggle Fullscreen</span>
                <span className="shortcutKey">F</span>
              </div>
              <div className="shortcutRow">
                <span className="shortcutDesc">Picture-in-Picture Mini Mode</span>
                <span className="shortcutKey">P</span>
              </div>
              <div className="shortcutRow">
                <span className="shortcutDesc">Toggle Mute</span>
                <span className="shortcutKey">M</span>
              </div>
              <div className="shortcutRow">
                <span className="shortcutDesc">Seek ±10 Seconds</span>
                <span className="shortcutKey">← / → or J / L</span>
              </div>
              <div className="shortcutRow">
                <span className="shortcutDesc">Volume Up / Down</span>
                <span className="shortcutKey">↑ / ↓</span>
              </div>
              <div className="shortcutRow">
                <span className="shortcutDesc">Toggle Episodes Drawer</span>
                <span className="shortcutKey">E</span>
              </div>
              <div className="shortcutRow">
                <span className="shortcutDesc">Switch Streaming Server</span>
                <span className="shortcutKey">S</span>
              </div>
              <div className="shortcutRow">
                <span className="shortcutDesc">Set Sleep Timer</span>
                <span className="shortcutKey">Z</span>
              </div>
              <div className="shortcutRow">
                <span className="shortcutDesc">Close Player / Back</span>
                <span className="shortcutKey">ESC</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Share / Beam to Mobile Modal */}
      <ShareModal
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        title={title}
        kind={kind}
        id={id}
        season={curSeason}
        episode={curEpisode}
        poster={backdrop}
        year={year}
      />

      {/* Subtitle Settings & Timing Calibrator Modal */}
      <SubtitleSettingsModal
        isOpen={subModalOpen}
        onClose={() => setSubModalOpen(false)}
      />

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
            tracks={availableTracks}
            currentTrack={selectedTrack}
            onSelectTrack={handleSelectTrack}
            initialTime={initialTime}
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
