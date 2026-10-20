'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { resolveStreaming, resolveSubtitles } from '../modules'
import Icon from './Icon'
import StreamPlayer from './StreamPlayer'
import IframeWithFallback from './IframeWithFallback'
import { saveContinueWatching, getContinueWatching } from '../lib/continueWatching'
import toast from 'react-hot-toast'

const SERVER_KEY = 'streak.server'
const TMDB_KEY = '84120436235fe71398e95a662f44db8b'

const EMBED_SERVERS = [
  { id: 'vidsrc', name: 'Olympius (ads)' },
  { id: 'vidrift', name: 'Avalon (ads)' },
  { id: 'vidy', name: 'Excalibur (ads)' },
  { id: 'cinesrc', name: 'Apollo (ads)' },
  { id: 'yapgrid', name: 'Hermes (ads)' },
]

const DIRECT_SERVERS = [
  { id: 'castle', name: 'Direct (No Ads)' },
  { id: 'auto', name: 'Auto (Prefer Direct)' },
]

const SERVERS = [
  {
    id: 'castle',
    name: 'Direct (No Ads)',
    isDirect: true,
  },
  {
    id: 'vidsrc',
    name: 'Olympius (ads)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidsrc.pm/embed/tv/${id}/${s}/${e}`
        : `https://vidsrc.pm/embed/movie/${id}`,
  },
  {
    id: 'vidrift',
    name: 'Avalon (ads)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://embed.vidrift.in/embed/tv/${id}/${s}/${e}`
        : `https://embed.vidrift.in/embed/movie/${id}`,
  },
  {
    id: 'vidy',
    name: 'Excalibur (ads)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://www.vidy.st/tv/${id}/${s}/${e}`
        : `https://www.vidy.st/movie/${id}`,
  },
  {
    id: 'cinesrc',
    name: 'Apollo (ads)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://cinesrc.st/embed/tv/${id}?s=${s}&e=${e}`
        : `https://cinesrc.st/embed/movie/${id}`,
  },
  {
    id: 'yapgrid',
    name: 'Hermes (ads)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://yapgrid.com/embed/tv/${id}/${s}/${e}`
        : `https://yapgrid.com/embed/movie/${id}`,
  },
  { id: 'auto', name: 'Auto (Prefer Direct)', isDirect: true },
]

function readServer() {
  if (typeof window === 'undefined') return 'castle'
  try {
    const s = localStorage.getItem(SERVER_KEY)
    if (s && SERVERS.some((x) => x.id === s)) return s
  } catch {}
  return 'castle'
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
  const [server, setServer] = useState(() => readServer())
  const [modeMenuOpen, setModeMenuOpen] = useState(false)
  const [serverMenuOpen, setServerMenuOpen] = useState(false)
  const [optionsMenuOpen, setOptionsMenuOpen] = useState(false)
  const [availableTracks, setAvailableTracks] = useState([])
  const [selectedTrack, setSelectedTrack] = useState(null)
  const [audioMenuOpen, setAudioMenuOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [lastEmbedServer, setLastEmbedServer] = useState(() => {
    const s = readServer()
    return s !== 'castle' && s !== 'auto' ? s : 'vidsrc'
  })

  // Auto Next & Skip Intro states & refs
  const [autoNext, setAutoNext] = useState(() => {
    if (typeof window === 'undefined') return true
    try {
      const val = localStorage.getItem('4movie.autoNext')
      if (val !== null) return val === 'true'
      const legacy = localStorage.getItem('4movie.autoplay')
      if (legacy !== null) return legacy === 'true'
    } catch {}
    return true
  })
  const [autoSkipIntro, setAutoSkipIntro] = useState(() => {
    if (typeof window === 'undefined') return false
    try {
      const val = localStorage.getItem('4movie.autoSkipIntro')
      if (val !== null) return val === 'true'
    } catch {}
    return false
  })
  const [showSkipIntroBtn, setShowSkipIntroBtn] = useState(false)
  const [nextCountdown, setNextCountdown] = useState(null)
  const [cancelledAutoNext, setCancelledAutoNext] = useState(false)

  const playerRef = useRef(null)
  const hasSkippedIntroRef = useRef(false)
  const countdownTimerRef = useRef(null)
  const currentTimeSecRef = useRef(0)

  function toggleAutoNext(explicitVal) {
    setAutoNext((prev) => {
      const nextVal = typeof explicitVal === 'boolean' ? explicitVal : !prev
      try {
        localStorage.setItem('4movie.autoNext', String(nextVal))
        localStorage.setItem('4movie.autoplay', String(nextVal))
      } catch {}
      return nextVal
    })
  }

  function toggleAutoSkipIntro(explicitVal) {
    setAutoSkipIntro((prev) => {
      const nextVal = typeof explicitVal === 'boolean' ? explicitVal : !prev
      try {
        localStorage.setItem('4movie.autoSkipIntro', String(nextVal))
      } catch {}
      return nextVal
    })
  }

  const performSkipIntro = useCallback((isAutomatic = false) => {
    if (hasSkippedIntroRef.current) return
    hasSkippedIntroRef.current = true
    setShowSkipIntroBtn(false)
    const p = playerRef.current
    const curr = p?.getCurrentTime ? p.getCurrentTime() : currentTimeSecRef.current || 0
    const prevTime = curr
    const target = curr + 85
    if (p?.seek) {
      p.seek(target)
    }

    toast(
      (t) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span>{isAutomatic ? 'Auto-skipped intro (+85s)' : 'Intro skipped (+85s)'}</span>
          <button
            type="button"
            onClick={() => {
              if (p?.seek) p.seek(prevTime)
              hasSkippedIntroRef.current = false
              toast.dismiss(t.id)
            }}
            style={{
              background: 'rgba(255,255,255,0.22)',
              border: 'none',
              color: '#fff',
              padding: '2px 8px',
              borderRadius: '4px',
              cursor: 'pointer',
              fontSize: '12px',
              fontWeight: '700',
            }}
          >
            Undo
          </button>
        </div>
      ),
      { id: 'intro-toast', duration: 4000, position: 'bottom-center' }
    )
  }, [])

  const isDirectMode = server === 'castle' || server === 'auto'
  const currentEmbedServer =
    EMBED_SERVERS.find((s) => s.id === server) ||
    EMBED_SERVERS.find((s) => s.id === lastEmbedServer) ||
    EMBED_SERVERS[0]

  function selectMode(m) {
    if (m === 'direct') {
      pickServer('castle')
    } else {
      pickServer(lastEmbedServer || 'vidsrc')
    }
  }
  // Internal season and episode tracking
  const [curSeason, setCurSeason] = useState(season || 1)
  const [curEpisode, setCurEpisode] = useState(episode || 1)
  const [seasonsList, setSeasonsList] = useState(
    initialSeasons?.filter((s) => s.season_number > 0) || []
  )
  const [episodesMap, setEpisodesMap] = useState({})

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {})
    } else {
      document.exitFullscreen?.().catch(() => {})
    }
  }

  // Always prefer Server 1 (Castle - Multi-Audio) as most preferable
  useEffect(() => {
    setServer('castle')
  }, [id, kind])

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
    if (v !== 'castle' && v !== 'auto') {
      setLastEmbedServer(v)
    }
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

  function handleStreamError(err) {
    console.warn('StreamPlayer reported fatal error, attempting recovery:', err)
    if (availableTracks.length > 1 && selectedTrack) {
      const otherTracks = availableTracks.filter(
        (t) => (t.language && selectedTrack.language ? t.language !== selectedTrack.language : t.url !== selectedTrack.url)
      )
      if (otherTracks.length > 0) {
        const nextTrack = otherTracks[0]
        setSelectedTrack(nextTrack)
        setSource({
          type: 'hls',
          url: nextTrack.url,
          subtitles: nextTrack.subtitles || [],
          module: { name: nextTrack.name },
        })
        return
      }
    }
    const fallback = SERVERS.find((s) => s.id === 'vidsrc') || SERVERS[1]
    if (fallback?.url) {
      setServer(fallback.id)
      setLastEmbedServer(fallback.id)
      setSource({
        type: 'iframe',
        url: fallback.url(kind, id, curSeason, curEpisode),
        subtitles: [],
        module: { name: fallback.name },
      })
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
        // Fallback to Server 2 (VidSrc) if Castle has no stream for this title
        const fallback = SERVERS.find((s) => s.id === 'vidsrc') || SERVERS[1]
        if (fallback?.url) {
          report({ message: 'Direct stream unavailable — switching to mirror server…', pct: 85 })
          setAvailableTracks([])
          setSelectedTrack(null)
          setServer(fallback.id)
          setLastEmbedServer(fallback.id)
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

  // Reset episode-specific skip and countdown flags on episode switch
  useEffect(() => {
    hasSkippedIntroRef.current = false
    setShowSkipIntroBtn(false)
    setCancelledAutoNext(false)
    setNextCountdown(null)
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current)
      countdownTimerRef.current = null
    }
  }, [curSeason, curEpisode])

  // Auto-next countdown timer
  useEffect(() => {
    if (!offerNext || !next || !autoNext || cancelledAutoNext) {
      if (countdownTimerRef.current) {
        clearInterval(countdownTimerRef.current)
        countdownTimerRef.current = null
      }
      setNextCountdown(null)
      return
    }

    if (nextCountdown === null) {
      setNextCountdown(5)
    }

    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current)
    }

    countdownTimerRef.current = setInterval(() => {
      setNextCountdown((prev) => {
        if (prev === null) return 5
        if (prev <= 1) {
          clearInterval(countdownTimerRef.current)
          countdownTimerRef.current = null
          onNext?.()
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => {
      if (countdownTimerRef.current) {
        clearInterval(countdownTimerRef.current)
        countdownTimerRef.current = null
      }
    }
  }, [offerNext, next, autoNext, cancelledAutoNext, onNext])

  function handleCancelAutoNext() {
    setCancelledAutoNext(true)
    setNextCountdown(null)
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current)
      countdownTimerRef.current = null
    }
  }

  function handlePlayNextNow() {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current)
      countdownTimerRef.current = null
    }
    setNextCountdown(null)
    onNext?.()
  }

  const containerRef = useRef(null)
  const chromeTimerRef = useRef(null)

  const showChrome = useCallback((forceStay = false) => {
    setChrome(true)
    if (chromeTimerRef.current) {
      clearTimeout(chromeTimerRef.current)
      chromeTimerRef.current = null
    }
    // Only auto-hide if no dropdown/drawer is currently open
    if (!forceStay && !drawerOpen && !serverMenuOpen && !modeMenuOpen && !audioMenuOpen && !optionsMenuOpen) {
      chromeTimerRef.current = setTimeout(() => {
        setChrome(false)
      }, 4000)
    }
  }, [drawerOpen, serverMenuOpen, modeMenuOpen, audioMenuOpen, optionsMenuOpen])

  // Synchronize chrome visibility when menus open or close
  useEffect(() => {
    if (drawerOpen || serverMenuOpen || modeMenuOpen || audioMenuOpen || optionsMenuOpen) {
      setChrome(true)
      if (chromeTimerRef.current) {
        clearTimeout(chromeTimerRef.current)
        chromeTimerRef.current = null
      }
    } else if (chrome) {
      if (chromeTimerRef.current) clearTimeout(chromeTimerRef.current)
      chromeTimerRef.current = setTimeout(() => {
        setChrome(false)
      }, 4000)
    }
    return () => {
      if (chromeTimerRef.current) clearTimeout(chromeTimerRef.current)
    }
  }, [drawerOpen, serverMenuOpen, modeMenuOpen, audioMenuOpen, optionsMenuOpen, chrome])

  // Capture-phase touch, pointer, and click listeners
  // Wakes up player controls and shows server dropdown whenever user taps anywhere on screen
  useEffect(() => {
    const handleTapOrMove = () => {
      showChrome()
    }
    // Capture on window so no child element (video, canvas, iframe, mask) can swallow the event
    window.addEventListener('pointerdown', handleTapOrMove, { capture: true, passive: true })
    window.addEventListener('touchstart', handleTapOrMove, { capture: true, passive: true })
    window.addEventListener('click', handleTapOrMove, { capture: true, passive: true })
    window.addEventListener('mousemove', handleTapOrMove, { passive: true })
    window.addEventListener('focus', handleTapOrMove, { passive: true })
    window.addEventListener('blur', handleTapOrMove, { passive: true })
    return () => {
      window.removeEventListener('pointerdown', handleTapOrMove, { capture: true })
      window.removeEventListener('touchstart', handleTapOrMove, { capture: true })
      window.removeEventListener('click', handleTapOrMove, { capture: true })
      window.removeEventListener('mousemove', handleTapOrMove)
      window.removeEventListener('focus', handleTapOrMove)
      window.removeEventListener('blur', handleTapOrMove)
    }
  }, [showChrome])

  useEffect(() => {
    const handleDocumentClick = (e) => {
      if (!e.target.closest('.unified-server-control')) {
        setModeMenuOpen(false)
        setServerMenuOpen(false)
        setAudioMenuOpen(false)
        setOptionsMenuOpen(false)
      }
    }
    document.addEventListener('click', handleDocumentClick)
    return () => document.removeEventListener('click', handleDocumentClick)
  }, [])

  useEffect(() => {
    const onKey = (e) => {
      const isInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)
      if (isInput) return

      if (e.key === 'Escape') {
        if (drawerOpen) {
          setDrawerOpen(false)
          return
        }
        if (modeMenuOpen) {
          setModeMenuOpen(false)
          return
        }
        if (serverMenuOpen) {
          setServerMenuOpen(false)
          return
        }
        if (audioMenuOpen) {
          setAudioMenuOpen(false)
          return
        }
        if (optionsMenuOpen) {
          setOptionsMenuOpen(false)
          return
        }
        onClose?.()
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault()
        toggleFullscreen()
      } else if (e.key === 'e' || e.key === 'E') {
        if (kind === 'tv') {
          e.preventDefault()
          setDrawerOpen((v) => !v)
        }
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault()
        setServerMenuOpen((v) => !v)
      } else if (e.key === 'i' || e.key === 'I') {
        if (kind === 'tv') {
          e.preventDefault()
          performSkipIntro(false)
        }
      }
      if ((e.key === 'n' || e.key === 'N') && next && offerNext) handlePlayNextNow()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, onNext, next, offerNext, drawerOpen, serverMenuOpen, optionsMenuOpen, kind, performSkipIntro])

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
      currentTimeSecRef.current = current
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

      // Skip Intro logic for TV shows
      if (kind === 'tv' && !hasSkippedIntroRef.current) {
        const inIntro = current >= 5 && current <= 150 && (!duration || duration > 200)
        if (inIntro) {
          if (autoSkipIntro && current >= 10) {
            performSkipIntro(true)
          } else if (!autoSkipIntro) {
            setShowSkipIntroBtn(true)
          }
        } else if (current > 150) {
          setShowSkipIntroBtn(false)
        }
      }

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
    [next, runtime, id, kind, title, backdrop, curSeason, curEpisode, autoSkipIntro, performSkipIntro]
  )

  const activeEpisodes = episodesMap[curSeason] || initialEpisodes || []
  const currentEpInfo = activeEpisodes.find((ep) => ep.n === curEpisode)
  const currentEpTitle = currentEpInfo?.title || ''

  const nextSeasonEpisodes = episodesMap[next?.s] || (curSeason === next?.s ? initialEpisodes : null) || []
  const nextEpInfo = nextSeasonEpisodes.find((ep) => ep.n === next?.e)
  const nextEpTitle = nextEpInfo?.title || ''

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
      ref={containerRef}
      className={`watchPlayer ${chrome || drawerOpen || serverMenuOpen || modeMenuOpen || audioMenuOpen || optionsMenuOpen ? 'is-chrome' : ''}`}
      onMouseMove={() => showChrome()}
      onPointerDownCapture={() => showChrome()}
      onTouchStartCapture={() => showChrome()}
      onClickCapture={() => showChrome()}
      onClick={() => {
        showChrome()
        if (modeMenuOpen) setModeMenuOpen(false)
        if (serverMenuOpen) setServerMenuOpen(false)
        if (audioMenuOpen) setAudioMenuOpen(false)
        if (optionsMenuOpen) setOptionsMenuOpen(false)
      }}
    >
      {/* Top Watch Header */}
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

          {/* 7movies-Style Center Dropdown Selectors */}
          <div className="unified-server-control" onClick={(e) => e.stopPropagation()}>
            {/* Mode Dropdown (Direct / Embed) */}
            <div className="server-dropdown-wrapper">
              <button
                type="button"
                className={`unified-server-pill ${modeMenuOpen ? 'is-active' : ''}`}
                onClick={(e) => {
                  e.stopPropagation()
                  showChrome(true)
                  setServerMenuOpen(false)
                  setAudioMenuOpen(false)
                  setModeMenuOpen((v) => !v)
                }}
                aria-expanded={modeMenuOpen}
                title="Playback Mode"
              >
                <span>{isDirectMode ? 'Direct' : 'Embed'}</span>
                <Icon name="chevron-down" size={13} className="unified-dropdown-chevron" />
              </button>
              {modeMenuOpen && (
                <div className="unified-server-menu mode-menu" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className={`unified-server-item ${isDirectMode ? 'is-selected' : ''}`}
                    onClick={() => {
                      selectMode('direct')
                      setModeMenuOpen(false)
                    }}
                  >
                    <span>Direct</span>
                    {isDirectMode && <Icon name="check" size={14} />}
                  </button>
                  <button
                    type="button"
                    className={`unified-server-item ${!isDirectMode ? 'is-selected' : ''}`}
                    onClick={() => {
                      selectMode('embed')
                      setModeMenuOpen(false)
                    }}
                  >
                    <span>Embed</span>
                    {!isDirectMode && <Icon name="check" size={14} />}
                  </button>
                </div>
              )}
            </div>

            {/* Server Source Dropdown */}
            <div className="server-dropdown-wrapper">
              <button
                type="button"
                className={`unified-server-pill ${serverMenuOpen ? 'is-active' : ''}`}
                onClick={(e) => {
                  e.stopPropagation()
                  showChrome(true)
                  setModeMenuOpen(false)
                  setAudioMenuOpen(false)
                  setServerMenuOpen((v) => !v)
                }}
                aria-expanded={serverMenuOpen}
                title="Select Server Source"
              >
                <span>
                  {isDirectMode
                    ? (server === 'auto' ? 'Auto (Prefer Direct)' : 'Direct (No Ads)')
                    : (currentEmbedServer?.name || 'Server')}
                </span>
                <Icon name="chevron-down" size={13} className="unified-dropdown-chevron" />
              </button>
              {serverMenuOpen && (
                <div className="unified-server-menu server-menu" onClick={(e) => e.stopPropagation()}>
                  {(!isDirectMode ? EMBED_SERVERS : DIRECT_SERVERS).map((s) => {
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
                        {isSelected && <Icon name="check" size={14} />}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Audio Track Selector for multi-audio streams */}
            {availableTracks.length > 1 && (
              <div className="server-dropdown-wrapper">
                <button
                  type="button"
                  className={`unified-server-pill ${audioMenuOpen ? 'is-active' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation()
                    showChrome(true)
                    setModeMenuOpen(false)
                    setServerMenuOpen(false)
                    setAudioMenuOpen((v) => !v)
                  }}
                  aria-expanded={audioMenuOpen}
                  title="Audio Language"
                  style={{ gap: '6px' }}
                >
                  <Icon name="globe" size={13} />
                  <span>{selectedTrack?.languageName || 'Audio'}</span>
                  <Icon name="chevron-down" size={13} className="unified-dropdown-chevron" />
                </button>
                {audioMenuOpen && (
                  <div className="unified-server-menu audio-menu" onClick={(e) => e.stopPropagation()}>
                    {availableTracks.map((tr) => {
                      const isSelected = selectedTrack
                        ? (selectedTrack.language && tr.language
                            ? selectedTrack.language === tr.language
                            : selectedTrack.name === tr.name)
                        : false
                      return (
                        <button
                          key={tr.id || tr.language || tr.name}
                          type="button"
                          className={`unified-server-item ${isSelected ? 'is-selected' : ''}`}
                          onClick={() => handleSelectTrack(tr)}
                        >
                          <span>{tr.languageName || tr.name}</span>
                          {isSelected && <Icon name="check" size={14} />}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Playback Options Dropdown for TV Shows */}
            {kind === 'tv' && (
              <div className="server-dropdown-wrapper">
                <button
                  type="button"
                  className={`unified-server-pill ${optionsMenuOpen ? 'is-active' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation()
                    showChrome(true)
                    setModeMenuOpen(false)
                    setServerMenuOpen(false)
                    setAudioMenuOpen(false)
                    setOptionsMenuOpen((v) => !v)
                  }}
                  aria-expanded={optionsMenuOpen}
                  title="Auto Next & Skip Intro Options"
                >
                  <Icon name="sliders" size={13} />
                  <span>Options</span>
                  <Icon name="chevron-down" size={13} className="unified-dropdown-chevron" />
                </button>
                {optionsMenuOpen && (
                  <div className="unified-server-menu options-menu" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="unified-server-item"
                      onClick={() => toggleAutoNext()}
                    >
                      <span>Auto Next</span>
                      <span className={`optionsToggleBadge ${autoNext ? 'is-on' : ''}`}>
                        {autoNext ? 'ON' : 'OFF'}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="unified-server-item"
                      onClick={() => toggleAutoSkipIntro()}
                    >
                      <span>Auto Skip Intro</span>
                      <span className={`optionsToggleBadge ${autoSkipIntro ? 'is-on' : ''}`}>
                        {autoSkipIntro ? 'ON' : 'OFF'}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="unified-server-item"
                      onClick={() => {
                        performSkipIntro(false)
                        setOptionsMenuOpen(false)
                      }}
                    >
                      <span>Skip Intro (+85s)</span>
                      <Icon name="fast-forward" size={13} />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

        </div>

      {/* Floating Skip Intro Action Button for TV */}
      {kind === 'tv' && showSkipIntroBtn && (
        <button
          type="button"
          className="skipIntroBtn"
          onClick={(e) => {
            e.stopPropagation()
            performSkipIntro(false)
          }}
          title="Skip Intro (+85s) (I)"
        >
          <Icon name="fast-forward" size={15} />
          <span>Skip Intro</span>
          <kbd>I</kbd>
        </button>
      )}

      {/* Floating Episodes FAB (Right Edge) for TV */}
      {kind === 'tv' && !drawerOpen && (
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
            key={`${kind}-${id}-${curSeason}-${curEpisode}`}
            url={source.url}
            title={label}
            subtitles={source.subtitles}
            tracks={availableTracks}
            currentTrack={selectedTrack}
            onSelectTrack={handleSelectTrack}
            servers={SERVERS}
            currentServer={server}
            onSelectServer={pickServer}
            initialTime={initialTime}
            next={next}
            onNext={onNext}
            onEnded={() => {
              if (next && autoNext && !cancelledAutoNext) {
                onNext?.()
              }
            }}
            onTime={onTime}
            onError={handleStreamError}
            onActivity={showChrome}
            playerRef={playerRef}
            isTv={kind === 'tv'}
            autoNext={autoNext}
            onToggleAutoNext={toggleAutoNext}
            autoSkipIntro={autoSkipIntro}
            onToggleAutoSkipIntro={toggleAutoSkipIntro}
            onSkipIntro={() => performSkipIntro(false)}
          />
        ) : (
          <IframeWithFallback
            key={source.url}
            src={source.url}
            kind={kind}
            id={id}
            season={curSeason}
            episode={curEpisode}
            onFallback={(name, nextUrl, serverId) => {
              if (serverId) {
                setServer(serverId)
                setLastEmbedServer(serverId)
              }
            }}
            onLoad={() => {}}
          />
        ))}

      {next && source && offerNext && (
        <div className="autoNextCard" onClick={(e) => e.stopPropagation()}>
          <div className="autoNextHeader">
            <span className="autoNextBadge">UP NEXT</span>
            {autoNext && !cancelledAutoNext && nextCountdown !== null && (
              <span className="autoNextCountdown">
                in <strong>{nextCountdown}s</strong>
              </span>
            )}
          </div>
          <div className="autoNextTitle">
            <strong>S{next.s} E{next.e}</strong>
            {nextEpTitle ? <span className="autoNextEpName">{nextEpTitle}</span> : null}
          </div>
          <div className="autoNextActions">
            <button
              type="button"
              className="autoNextPlayBtn"
              onClick={handlePlayNextNow}
            >
              <Icon name="play" size={13} />
              <span>Play Now</span>
            </button>
            {autoNext && !cancelledAutoNext && nextCountdown !== null && (
              <button
                type="button"
                className="autoNextCancelBtn"
                onClick={handleCancelAutoNext}
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
