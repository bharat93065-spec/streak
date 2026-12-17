'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { resolveStreaming, resolveSubtitles } from '../modules'
import Icon from './Icon'
import StreamPlayer from './StreamPlayer'
import IframeWithFallback, { EMBED_SERVERS } from './IframeWithFallback'
import { saveContinueWatching, getContinueWatching } from '../lib/continueWatching'
import { fetchMarsDirect } from '../lib/mars'
import { fetchJupiterDirect } from '../lib/jupiter'
import { fetchCbClientStreams } from '../lib/cbProviders/client'
import { getDistinctAudioTracks } from '../lib/audioTracks'
import {
  recordSourceAttempt,
  recordSourceSuccess,
  recordSourceFailure,
  sortServersByHealth,
  getSourceHealth,
} from '../lib/sourceAnalytics'

const SERVER_KEY = 'streak.server'


const DIRECT_SERVERS = [
  { id: 'castle', name: 'EARTH (NO ADS)', isDirect: true },
  { id: 'cb', name: 'STAR (NO ADS)', isDirect: true },
  { id: 'saturn', name: 'MILKY WAY (NO ADS)', isDirect: true },
  { id: 'venus', name: 'VENUS (NO ADS)', isDirect: true },
  { id: 'mars', name: 'MARS (NO ADS)', isDirect: true },
  { id: 'jupiter', name: 'JUPITER (NO ADS)', isDirect: true },
  { id: 'nova', name: 'NOVA [ANIME] (NO ADS)', isDirect: true },
  { id: 'hubcloud', name: 'MOON [4K UHD] (NO ADS)', isDirect: true },
  { id: 'auto', name: 'Auto (Prefer Direct)', isDirect: true },
]

const DIRECT_SERVER_NAMES = {
  castle: 'EARTH',
  cb: 'STAR',
  saturn: 'MILKY WAY',
  venus: 'VENUS',
  mars: 'MARS',
  jupiter: 'JUPITER',
  nova: 'NOVA [ANIME]',
  hubcloud: 'MOON [4K UHD]',
}

function getDirectServerName(sId) {
  return DIRECT_SERVER_NAMES[sId] || 'Direct'
}

const SERVERS = [
  ...DIRECT_SERVERS,
  ...EMBED_SERVERS,
]

function readServer() {
  if (typeof window === 'undefined') return 'castle'
  try {
    const s = localStorage.getItem(SERVER_KEY)
    if (s && SERVERS.some((sv) => sv.id === s)) return s
  } catch {}
  return 'castle'
}

const FALLBACK_WORKERS = [
  'https://steep-hill-8c96.bharatbansal584.workers.dev',
  'https://streak-stream-proxy.bharat93065.workers.dev',
  'https://fourmovie-proxy-2.bharat93065.workers.dev',
]

function getActiveWorkers() {
  const pool = typeof window !== 'undefined' ? window.__4movieProxyPool : null
  return pool?.getHealthy ? pool.getHealthy() : FALLBACK_WORKERS
}

function isTitleCompatible(reqTitle, matchedTitle) {
  if (!reqTitle || !matchedTitle) return true
  const normReq = reqTitle.toLowerCase().replace(/[^a-z0-9]/g, '')
  const normMatched = matchedTitle.toLowerCase().replace(/[^a-z0-9]/g, '')
  if (!normReq || !normMatched) return true
  return normReq === normMatched || normMatched.includes(normReq) || normReq.includes(normMatched)
}

const RESOLVER_API_ORIGIN = 'https://4movie-api.pages.dev'

async function fetchResolverJson(pathAndQuery, timeoutMs = 8000) {
  const targets =
    typeof window !== 'undefined' && window.location.origin !== RESOLVER_API_ORIGIN
      ? [`${RESOLVER_API_ORIGIN}${pathAndQuery}`, pathAndQuery]
      : [pathAndQuery]
  for (const target of targets) {
    try {
      const res = await fetch(target, { signal: AbortSignal.timeout(timeoutMs) })
      if (res.ok) {
        const ct = res.headers.get('content-type') || ''
        if (ct.includes('json')) {
          const data = await res.json().catch(() => null)
          if (data) return data
        }
      }
    } catch {}
  }
  return null
}

async function resolveCastleStreams({ id, kind, season, episode, title, year }) {
  const q = new URLSearchParams({
    tmdb: String(id),
    type: kind,
    season: String(season),
    episode: String(episode),
  })
  if (title) q.set('title', title)
  if (year) q.set('year', String(year))
  q.set('key', 'streak_stream_secret_2026')

  const filterStreams = (arr) =>
    (arr || []).filter((s) => {
      const u = (s.rawUrl || s.url || '').toLowerCase()
      return u && !u.includes('preview') && !u.includes('_preview_')
    })

  // 1. Try healthy dedicated Cloudflare Workers first (avoids burning Pages quota)
  const pool = typeof window !== 'undefined' ? window.__4movieProxyPool : null
  for (const workerOrigin of getActiveWorkers()) {
    try {
      const res = await fetch(`${workerOrigin}/castle?${q.toString()}`, { signal: AbortSignal.timeout(5000) })
      if (res.status === 429 || res.status >= 500) {
        pool?.markDead?.(workerOrigin)
        continue
      }
      if (res.ok) {
        const ct = res.headers.get('content-type') || ''
        if (!ct.includes('json')) continue
        const data = await res.json().catch(() => null)
        if (data && Array.isArray(data.streams) && !data.error) {
          if (data.streams.length === 0) return []
          if (data.ok) {
            if (!isTitleCompatible(title, data.matchedTitle)) {
              console.warn(`[WatchPlayer] Rejecting mismatched film: "${data.matchedTitle}" for "${title}"`)
              return []
            }
            const validStreams = filterStreams(data.streams)
            if (validStreams.length > 0) return validStreams
            return []
          }
        }
      }
    } catch {
      pool?.markDead?.(workerOrigin)
    }
  }

  // 2. Fallback to Edge API route (/api/castle on 4movie-api first)
  const data = await fetchResolverJson(`/api/castle?${q.toString()}`, 5000)
  if (data?.ok && Array.isArray(data.streams) && data.streams.length > 0) {
    if (!isTitleCompatible(title, data.matchedTitle)) {
      console.warn(`[WatchPlayer] Rejecting mismatched film: "${data.matchedTitle}" for "${title}"`)
      return []
    }
    const validStreams = filterStreams(data.streams)
    if (validStreams.length > 0) return validStreams
  }
  return []
}

async function resolveCbFleetStreams({ id, kind, season, episode }) {
  const mediaType = kind === 'tv' ? 'tv' : 'movie'
  const q = new URLSearchParams({
    id: String(id),
    type: mediaType,
    season: String(season),
    episode: String(episode),
  })

  // Run browser-side VidRock + Edge /api/cb in parallel without letting slow scrapers block playback
  const clientPromise = fetchCbClientStreams({
    tmdbId: id,
    type: mediaType,
    season,
    episode,
    mode: 'star',
  }).catch(() => [])

  const apiPromise = fetchResolverJson(`/api/cb?${q.toString()}`, 9500)
    .then((data) => (data?.ok && Array.isArray(data.streams) ? data.streams : []))
    .catch(() => [])

  const clientStreams = await clientPromise
  let apiStreams = []
  if (clientStreams.length > 0) {
    // Allow up to 1s grace for Edge multi-audio/regional providers; start immediately if slower
    apiStreams = await Promise.race([
      apiPromise,
      new Promise((resolve) => setTimeout(() => resolve([]), 1000)),
    ])
  } else {
    apiStreams = await apiPromise
  }

  const combined = [...clientStreams, ...apiStreams]
  if (combined.length > 0) return combined

  if (kind === 'tv') {
    q.set('anime', '1')
    const data = await fetchResolverJson(`/api/cb?${q.toString()}`, 9500)
    if (data?.ok && Array.isArray(data.streams) && data.streams.length > 0) {
      return data.streams
    }
  }
  return []
}

function formatDuration(mins) {
  if (!mins || isNaN(mins) || mins <= 0) return ''
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return h > 0 ? (m > 0 ? `${h}h ${m}m` : `${h}h`) : `${m}m`
}

export default function WatchPlayer({
  kind,
  id,
  season,
  episode,
  title,
  year,
  vote,
  backdrop,
  next,
  runtime,
  seasons: initialSeasons,
  episodes: initialEpisodes,
  onSelectSeason,
  onSelectEpisode,
  onClose,
  onNext,
  isEmbed = false,
}) {
  const allow4kOnEmbed =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('4k') === '1'
  const hide4k = Boolean(isEmbed && !allow4kOnEmbed)
  const visibleDirectServers = hide4k
    ? DIRECT_SERVERS.filter((s) => s.id !== 'hubcloud')
    : DIRECT_SERVERS
  const visibleServers = hide4k
    ? SERVERS.filter((s) => s.id !== 'hubcloud')
    : SERVERS

  const [progress, setProgress] = useState({ message: 'Starting…', pct: 8, module: '' })
  const [source, setSource] = useState(null)
  const [error, setError] = useState('')
  const [chrome, setChrome] = useState(true)
  const [isPlayerPaused, setIsPlayerPaused] = useState(false)
  const [server, setServer] = useState(() => {
    const s = readServer()
    return hide4k && s === 'hubcloud' ? 'castle' : s
  })
  const [modeMenuOpen, setModeMenuOpen] = useState(false)
  const [serverMenuOpen, setServerMenuOpen] = useState(false)
  const [availableTracks, setAvailableTracks] = useState([])
  const [selectedTrack, setSelectedTrack] = useState(null)
  const [audioMenuOpen, setAudioMenuOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [lastEmbedServer, setLastEmbedServer] = useState(() => {
    const s = readServer()
    return !DIRECT_SERVERS.some((d) => d.id === s) ? s : (EMBED_SERVERS[0]?.id || 'vidlink')
  })
  const [autoShiftNotice, setAutoShiftNotice] = useState('')
  const [retryNonce, setRetryNonce] = useState(0)
  const autoShiftNoticeTimerRef = useRef(null)
  const autoShiftTargetRef = useRef(null)
  const manualEmbedSelectedRef = useRef(EMBED_SERVERS.some((s) => s.id === readServer()))
  const failedServersRef = useRef(new Set())
  const preferredLangRef = useRef(null)
  const prefetchedEpisodesRef = useRef(new Map())
  const prefetchInFlightRef = useRef(new Set())

  const triggerAutoShiftNotice = useCallback(() => {}, [])

  // Internal season and episode tracking
  const [curSeason, setCurSeason] = useState(season || 1)
  const [curEpisode, setCurEpisode] = useState(episode || 1)
  const [drawerSeason, setDrawerSeason] = useState(season || 1)
  const [seasonsList, setSeasonsList] = useState(
    initialSeasons?.filter((s) => s.season_number > 0) || []
  )
  const [episodesMap, setEpisodesMap] = useState({})

  // Universal check: Does this media have episodes?
  const hasEpisodes = Boolean(
    kind !== 'movie' &&
    (
      kind === 'tv' ||
      kind === 'series' ||
      kind === 'show' ||
      kind === 'anime' ||
      (initialEpisodes && initialEpisodes.length > 0) ||
      (initialSeasons && initialSeasons.length > 0) ||
      Boolean(next)
    )
  )

  // Compute resolved next episode with robust fallback across all episodic media
  const resolvedNext =
    next ||
    (() => {
      if (!hasEpisodes) return null
      const activeList = episodesMap[curSeason] || initialEpisodes || []
      const currIdx = activeList.findIndex((ep) => ep.n === curEpisode)
      if (currIdx >= 0 && currIdx < activeList.length - 1) {
        return { s: curSeason, e: activeList[currIdx + 1].n }
      }
      if (seasonsList && seasonsList.length) {
        const nextS = seasonsList.find((x) => x.season_number === curSeason + 1)
        if (nextS) return { s: curSeason + 1, e: 1 }
      }
      return null
    })()

  // Reset server to primary (EARTH) and clear failed servers when media changes (new movie/series/episode)
  const prevMediaRef = useRef(`${kind}-${id}-${curSeason}-${curEpisode}`)
  useEffect(() => {
    const key = `${kind}-${id}-${curSeason}-${curEpisode}`
    if (prevMediaRef.current !== key) {
      prevMediaRef.current = key
      failedServersRef.current.clear()
      autoShiftTargetRef.current = null
      manualEmbedSelectedRef.current = false
      setServer('castle')
      setAvailableTracks([])
      setSelectedTrack(null)
    }
  }, [kind, id, curSeason, curEpisode])

  const containerRef = useRef(null)
  const playerRef = useRef(null)
  const [isEnded, setIsEnded] = useState(false)
  const [nextCountdown, setNextCountdown] = useState(null)
  const [cancelledAutoNext, setCancelledAutoNext] = useState(false)
  const countdownTimerRef = useRef(null)
  const embedStartTimeRef = useRef(Date.now())

  // TheIntroDB skip timestamps & playback tracking
  const [introData, setIntroData] = useState(null)
  const [hasSkippedIntro, setHasSkippedIntro] = useState(false)
  const [hasSkippedRecap, setHasSkippedRecap] = useState(false)
  const [hasSkippedPreview, setHasSkippedPreview] = useState(false)
  const [hasSkippedCredits, setHasSkippedCredits] = useState(false)
  const [currentPlaybackTime, setCurrentPlaybackTime] = useState(0)
  const [videoDuration, setVideoDuration] = useState(0)

  const isDirectMode = DIRECT_SERVERS.some((s) => s.id === server)
  const currentEmbedServer =
    EMBED_SERVERS.find((s) => s.id === server) ||
    EMBED_SERVERS.find((s) => s.id === lastEmbedServer) ||
    EMBED_SERVERS[0]

  function selectMode(m) {
    if (m === 'direct') {
      manualEmbedSelectedRef.current = false
      pickServer('castle')
    } else {
      manualEmbedSelectedRef.current = true
      pickServer(lastEmbedServer || EMBED_SERVERS[0]?.id || 'vidlink')
    }
  }

  // Lock mobile body & viewport to eliminate rubber-banding/elastic overflow and ensure 100dvh fit
  useEffect(() => {
    const origOverflow = document.body.style.overflow
    const origTouchAction = document.body.style.touchAction
    document.documentElement.classList.add('player-active')
    document.body.classList.add('player-active')
    document.body.style.overflow = 'hidden'
    document.body.style.touchAction = 'none'
    return () => {
      document.documentElement.classList.remove('player-active')
      document.body.classList.remove('player-active')
      document.body.style.overflow = origOverflow
      document.body.style.touchAction = origTouchAction
    }
  }, [])

  // Reset episode end, intro, and countdown states on episode change — restore user's preferred server if auto-shifted
  useEffect(() => {
    const pref = readServer()
    const prefIsEmbed = EMBED_SERVERS.some((x) => x.id === pref)
    manualEmbedSelectedRef.current = prefIsEmbed
    failedServersRef.current.clear()
    autoShiftTargetRef.current = null
    if (prefIsEmbed) {
      if (server !== pref) setServer(pref)
    } else if (EMBED_SERVERS.some((x) => x.id === server)) {
      setServer(DIRECT_SERVERS.some((d) => d.id === pref) ? pref : 'castle')
    }
    setIsEnded(false)
    setCancelledAutoNext(false)
    setNextCountdown(null)
    setHasSkippedIntro(false)
    setHasSkippedRecap(false)
    setHasSkippedPreview(false)
    setHasSkippedCredits(false)
    setCurrentPlaybackTime(0)
    setVideoDuration(0)
    setIntroData(null)
    embedStartTimeRef.current = Date.now()
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current)
      countdownTimerRef.current = null
    }
  }, [curSeason, curEpisode])

  // Fetch verified intro/credits timestamps from TheIntroDB via our Edge API (TV Shows & Movies)
  useEffect(() => {
    if (!id) {
      setIntroData(null)
      return
    }
    let cancelled = false
    const fetchIntro = async () => {
      try {
        const q = new URLSearchParams({
          tmdb: String(id),
        })
        if (hasEpisodes && curSeason && curEpisode) {
          q.set('season', String(curSeason))
          q.set('episode', String(curEpisode))
        }
        if (runtime && runtime > 0) {
          q.set('duration_ms', String(runtime * 60 * 1000))
        }
        const res = await fetch(`/api/intro?${q.toString()}`, {
          signal: AbortSignal.timeout(6000),
        })
        if (!res.ok) return
        const data = await res.json()
        if (!cancelled && data?.ok) {
          setIntroData(data)
        }
      } catch {
        if (!cancelled) setIntroData(null)
      }
    }
    fetchIntro()
    return () => {
      cancelled = true
    }
  }, [hasEpisodes, id, curSeason, curEpisode, runtime])

  // Skip Intro visibility (Exact TheIntroDB timestamps, or universal fallback for all episodic media)
  const showSkipIntro = Boolean(
    !hasSkippedIntro &&
    (
      (introData?.intro?.start != null && introData?.intro?.end != null &&
       currentPlaybackTime >= (introData.intro.start <= 30 ? 0 : introData.intro.start) &&
       currentPlaybackTime < introData.intro.end) ||
      (hasEpisodes && !introData?.intro && currentPlaybackTime >= 0 && currentPlaybackTime <= 180)
    )
  )

  // Skip Recap visibility
  const showSkipRecap = Boolean(
    hasEpisodes &&
    !hasSkippedRecap &&
    introData?.recap?.start != null &&
    introData?.recap?.end != null &&
    currentPlaybackTime >= introData.recap.start &&
    currentPlaybackTime < introData.recap.end
  )

  // Skip Preview visibility
  const showSkipPreview = Boolean(
    hasEpisodes &&
    !hasSkippedPreview &&
    introData?.preview?.start != null &&
    currentPlaybackTime >= introData.preview.start &&
    (!introData?.preview?.end || currentPlaybackTime < introData.preview.end)
  )

  // Skip Credits visibility (for Movies when end credits roll)
  const showSkipCredits = Boolean(
    !hasEpisodes &&
    !hasSkippedCredits &&
    introData?.credits?.start != null &&
    introData.credits.start >= 300 &&
    currentPlaybackTime >= introData.credits.start
  )

  const handleSkipIntro = useCallback(() => {
    setHasSkippedIntro(true)
    const target = introData?.intro?.end || (currentPlaybackTime + 85)
    if (playerRef.current?.seek) {
      playerRef.current.seek(target)
    }
  }, [introData, currentPlaybackTime])

  const handleSkipRecap = useCallback(() => {
    setHasSkippedRecap(true)
    const target = introData?.recap?.end || (currentPlaybackTime + 60)
    if (playerRef.current?.seek) {
      playerRef.current.seek(target)
    }
  }, [introData, currentPlaybackTime])

  const handleSkipPreview = useCallback(() => {
    setHasSkippedPreview(true)
    const target = introData?.preview?.end || (videoDuration > 60 ? videoDuration - 1 : currentPlaybackTime + 30)
    if (playerRef.current?.seek) {
      playerRef.current.seek(target)
    }
  }, [introData, currentPlaybackTime, videoDuration])

  const handleSkipCredits = useCallback(() => {
    setHasSkippedCredits(true)
    const target = introData?.credits?.end || (videoDuration > 10 ? videoDuration - 1 : currentPlaybackTime + 180)
    if (playerRef.current?.seek) {
      playerRef.current.seek(target)
    }
  }, [introData, currentPlaybackTime, videoDuration])

  // Reset skipped intro flag if user rewinds back
  useEffect(() => {
    if (hasSkippedIntro && currentPlaybackTime > 0) {
      const introStart = introData?.intro?.start != null ? introData.intro.start : 0
      if (currentPlaybackTime < introStart - 5) {
        setHasSkippedIntro(false)
      }
    }
  }, [currentPlaybackTime, hasSkippedIntro, introData])

  useEffect(() => {
    if (hasSkippedRecap && currentPlaybackTime > 0) {
      const recapStart = introData?.recap?.start != null ? introData.recap.start : 0
      if (currentPlaybackTime < recapStart - 5) {
        setHasSkippedRecap(false)
      }
    }
  }, [currentPlaybackTime, hasSkippedRecap, introData])

  useEffect(() => {
    if (hasSkippedPreview && currentPlaybackTime > 0) {
      const previewStart = introData?.preview?.start != null ? introData.preview.start : 0
      if (currentPlaybackTime < previewStart - 5) {
        setHasSkippedPreview(false)
      }
    }
  }, [currentPlaybackTime, hasSkippedPreview, introData])

  useEffect(() => {
    if (hasSkippedCredits && currentPlaybackTime > 0) {
      const creditsStart = introData?.credits?.start != null ? introData.credits.start : 0
      if (currentPlaybackTime < creditsStart - 5) {
        setHasSkippedCredits(false)
      }
    }
  }, [currentPlaybackTime, hasSkippedCredits, introData])

  // Credits / Outro detection (TheIntroDB timestamp, or 45s before video ends)
  // Must be at least 300s (5m) into the episode to prevent triggering during opening credits!
  const isCreditsTime = Boolean(
    hasEpisodes &&
    resolvedNext &&
    (
      (introData?.credits?.start != null &&
       introData.credits.start >= 300 &&
       currentPlaybackTime >= introData.credits.start) ||
      (videoDuration > 60 && currentPlaybackTime >= videoDuration - 45)
    )
  )

  // Show Netflix Up Next card when credits start or episode ends
  const showAutoNext = Boolean(
    hasEpisodes &&
    resolvedNext &&
    !cancelledAutoNext &&
    (isCreditsTime || isEnded)
  )

  // Reset dismissed auto-next if user rewinds back before credits
  useEffect(() => {
    if (cancelledAutoNext && currentPlaybackTime > 0) {
      const creditsStart = introData?.credits?.start || (videoDuration > 60 ? videoDuration - 50 : 0)
      if (creditsStart > 10 && currentPlaybackTime < creditsStart - 10) {
        setCancelledAutoNext(false)
      }
    }
  }, [currentPlaybackTime, cancelledAutoNext, introData, videoDuration])

  // Embed servers: trigger ended/credits state when elapsed playback reaches episode runtime
  useEffect(() => {
    if (isDirectMode || !hasEpisodes) return
    embedStartTimeRef.current = Date.now()
    const targetDuration = runtime && runtime > 0 ? runtime * 60 : 2700
    const creditsTrigger = introData?.credits?.start
      ? introData.credits.start
      : Math.max(targetDuration - 45, 60)
    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - embedStartTimeRef.current) / 1000)
      if (elapsed >= creditsTrigger && !isEnded) {
        setIsEnded(true)
      }
    }, 1000)
    return () => clearInterval(timer)
  }, [isDirectMode, hasEpisodes, runtime, isEnded, introData])

  // Listen for iframe ended events
  useEffect(() => {
    const onMsg = (e) => {
      try {
        const data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data
        if (data?.event === 'ended' || data?.type === 'ended' || data?.status === 'ended') {
          setIsEnded(true)
        }
      } catch {}
    }
    window.addEventListener('message', onMsg)
    return () => window.removeEventListener('message', onMsg)
  }, [])

  const handlePlayNextNow = useCallback(() => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current)
      countdownTimerRef.current = null
    }
    setNextCountdown(null)
    setIsEnded(false)
    setCurrentPlaybackTime(0)
    onNext?.(resolvedNext)
  }, [onNext, resolvedNext])

  function handleCancelAutoNext() {
    setCancelledAutoNext(true)
    setNextCountdown(null)
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current)
      countdownTimerRef.current = null
    }
  }

  // Auto-next countdown timer when credits or episode end is reached
  useEffect(() => {
    if (!showAutoNext) {
      if (countdownTimerRef.current) {
        clearInterval(countdownTimerRef.current)
        countdownTimerRef.current = null
      }
      setNextCountdown(null)
      return
    }

    const autoplay = (() => {
      try {
        const ap = localStorage.getItem('4movie.autoplay')
        if (ap !== null) return ap === 'true'
      } catch {}
      return true
    })()

    if (!autoplay) {
      setNextCountdown(null)
      return
    }

    if (nextCountdown === null) {
      setNextCountdown(5)
    }

    if (!countdownTimerRef.current) {
      countdownTimerRef.current = setInterval(() => {
        setNextCountdown((prev) => {
          if (prev === null) return 5
          const nextVal = prev - 1
          if (nextVal <= 0) {
            if (countdownTimerRef.current) {
              clearInterval(countdownTimerRef.current)
              countdownTimerRef.current = null
            }
            setTimeout(() => {
              setIsEnded(false)
              onNext?.(resolvedNext)
            }, 0)
            return 0
          }
          return nextVal
        })
      }, 1000)
    }

    return () => {
      if (countdownTimerRef.current) {
        clearInterval(countdownTimerRef.current)
        countdownTimerRef.current = null
      }
    }
  }, [showAutoNext, resolvedNext, onNext])

  function toggleFullscreen() {
    const target = containerRef.current || document.documentElement
    if (!document.fullscreenElement) {
      target.requestFullscreen?.().catch(() => {
        document.documentElement.requestFullscreen?.().catch(() => {})
      })
    } else {
      document.exitFullscreen?.().catch(() => {})
    }
  }

  // Load user's saved default server from /settings when opening a title
  useEffect(() => {
    const pref = readServer()
    manualEmbedSelectedRef.current = EMBED_SERVERS.some((e) => e.id === pref)
    setServer(pref)
  }, [id, kind])

  // Background pre-resolve next TV episode during final ~65s of playback for instant transitions
  useEffect(() => {
    if (!hasEpisodes || !isDirectMode || !resolvedNext || videoDuration <= 90) return
    if (videoDuration - currentPlaybackTime > 65) return
    const nextS = resolvedNext.s ?? resolvedNext.season ?? resolvedNext.season_number
    const nextE = resolvedNext.e ?? resolvedNext.episode ?? resolvedNext.episode_number
    if (!nextS || !nextE) return
    if (nextS === curSeason && nextE === curEpisode) return

    const cacheKey = `${id}:${nextS}:${nextE}`
    if (prefetchedEpisodesRef.current.has(cacheKey) || prefetchInFlightRef.current.has(cacheKey)) return
    prefetchInFlightRef.current.add(cacheKey)

    let cancelled = false
    ;(async () => {
      try {
        let resolvedServer = server === 'cb' ? 'cb' : 'castle'
        let nextStreams =
          resolvedServer === 'cb'
            ? await resolveCbFleetStreams({ id, kind, season: nextS, episode: nextE })
            : await resolveCastleStreams({ id, kind, season: nextS, episode: nextE, title, year })

        if (!cancelled && (!nextStreams || nextStreams.length === 0) && resolvedServer === 'castle') {
          resolvedServer = 'cb'
          nextStreams = await resolveCbFleetStreams({ id, kind, season: nextS, episode: nextE })
        }

        if (!cancelled && Array.isArray(nextStreams) && nextStreams.length > 0) {
          prefetchedEpisodesRef.current.set(cacheKey, {
            streams: nextStreams,
            resolvedDirectServer: resolvedServer,
            at: Date.now(),
          })
        }
      } catch {} finally {
        prefetchInFlightRef.current.delete(cacheKey)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [hasEpisodes, isDirectMode, resolvedNext, videoDuration, currentPlaybackTime, id, kind, curSeason, curEpisode, title, year, server])

  useEffect(() => {
    if (season != null) {
      setCurSeason(season)
      setDrawerSeason(season)
      setCurrentPlaybackTime(0)
    }
  }, [season])

  useEffect(() => {
    if (episode != null) {
      setCurEpisode(episode)
      setCurrentPlaybackTime(0)
    }
  }, [episode])

  useEffect(() => {
    if (initialSeasons?.length) {
      setSeasonsList(initialSeasons.filter((s) => s.season_number > 0))
    }
  }, [initialSeasons])

  useEffect(() => {
    if (initialEpisodes?.length) {
      setEpisodesMap((prev) => ({ ...prev, [season || curSeason || 1]: initialEpisodes }))
    }
  }, [initialEpisodes, season, curSeason])

  // Fetch show details if seasonsList is empty and kind is tv
  useEffect(() => {
    if (kind !== 'tv' || !id || seasonsList.length > 0) return
    let cancelled = false
    fetch(`/api/tmdb/tv/${id}`)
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

  // Fetch episodes for curSeason and drawerSeason if not cached
  useEffect(() => {
    if (kind !== 'tv' || !id) return
    let cancelled = false
    const needed = Array.from(new Set([curSeason, drawerSeason].filter(Boolean)))
    needed.forEach((sNum) => {
      if (episodesMap[sNum]?.length) return
      fetch(`/api/tmdb/tv/${id}/season/${sNum}`)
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
            setEpisodesMap((prev) => ({ ...prev, [sNum]: list }))
          }
        })
        .catch(() => {})
    })
    return () => {
      cancelled = true
    }
  }, [kind, id, curSeason, drawerSeason, episodesMap])

  function pickServer(v) {
    failedServersRef.current.clear()
    autoShiftTargetRef.current = null
    const isEmbed = EMBED_SERVERS.some((s) => s.id === v)
    manualEmbedSelectedRef.current = isEmbed
    setServer(v)
    if (isEmbed) {
      setLastEmbedServer(v)
    }
    // Server choice is scoped strictly to the current active session in memory.
    // Never persist to global localStorage so other movies/series and simultaneous tabs always use the Strict Hierarchy!
  }

  function normalizeTrackPlaybackUrl(rawTrackUrl, rawUpstreamUrl, lang, audioIdx, hasMultiTracks) {
    let trackUrl = rawTrackUrl || ''
    if (!trackUrl) return ''
    if (hasMultiTracks && trackUrl.includes('/hls-proxy') && !trackUrl.includes('audio=')) {
      trackUrl += (trackUrl.includes('?') ? '&' : '?') + `audio=${encodeURIComponent(lang || 'und')}&audioIndex=${audioIdx}`
    }
    try {
      const pool = typeof window !== 'undefined' ? window.__4movieProxyPool : null
      const originBase = typeof window !== 'undefined' ? window.location.origin : 'https://4movie.in'
      const apiOrigin = pool?.apiOrigin || 'https://4movie-api.pages.dev'
      const upstream = rawUpstreamUrl || trackUrl
      if (upstream.includes('myhls_mps') && pool?.rewriteUrl) {
        return pool.rewriteUrl(trackUrl, apiOrigin)
      }
      if (pool && trackUrl.includes('.workers.dev/hls-proxy')) {
        const parsed = new URL(trackUrl, originBase)
        if (pool.isDead?.(parsed.origin)) {
          const healthy = pool.getHealthy?.(parsed.origin) || []
          const targetOrigin = healthy.length > 0 ? healthy[0] : apiOrigin
          return pool.rewriteUrl(trackUrl, targetOrigin)
        }
      }
    } catch {}
    return trackUrl
  }

  function mergeUniqueSubtitles(existing = [], incoming = []) {
    const seen = new Set()
    const out = []
    for (const s of [...(existing || []), ...(incoming || [])]) {
      if (!s?.url || seen.has(s.url)) continue
      seen.add(s.url)
      out.push(s)
    }
    return out
  }

  const resolvedSubsRef = useRef({ key: '', tracks: [] })
  const currentMediaKey = `${kind === 'tv' ? 'tv' : 'movie'}:${id}:${curSeason || ''}:${curEpisode || ''}`
  const getCachedSubtitles = () =>
    resolvedSubsRef.current.key === currentMediaKey ? resolvedSubsRef.current.tracks : []

  useEffect(() => {
    if (!id) return
    let cancelled = false
    const mediaKind = kind === 'tv' ? 'tv' : 'movie'
    const mediaKey = currentMediaKey
    if (resolvedSubsRef.current.key !== mediaKey) {
      resolvedSubsRef.current = { key: mediaKey, tracks: [] }
    }

    async function loadMediaSubtitles() {
      let tracks = []
      try {
        tracks = await resolveSubtitles({
          kind: mediaKind,
          id,
          season: curSeason,
          episode: curEpisode,
        })
      } catch {}

      if ((!tracks || !tracks.length) && typeof fetch === 'function') {
        try {
          const q = new URLSearchParams({ kind: mediaKind, id: String(id) })
          if (mediaKind === 'tv' && curSeason && curEpisode) {
            q.set('season', String(curSeason))
            q.set('episode', String(curEpisode))
          }
          const res = await fetch(`/api/subtitles/search?${q.toString()}`)
          if (res.ok) {
            const data = await res.json()
            if (Array.isArray(data?.tracks)) tracks = data.tracks
          }
        } catch {}
      }

      if (cancelled || !tracks?.length) return
      resolvedSubsRef.current = { key: mediaKey, tracks }
      setSource((prev) =>
        prev ? { ...prev, subtitles: mergeUniqueSubtitles(prev.subtitles, tracks) } : prev
      )
    }

    loadMediaSubtitles()
    return () => {
      cancelled = true
    }
  }, [kind, id, curSeason, curEpisode])

  function handleSelectTrack(track) {
    if (track?.languageName && track.language !== 'und') {
      preferredLangRef.current = track.languageName
    } else if (track?.language && track.language !== 'und') {
      preferredLangRef.current = track.language
    }
    setSelectedTrack(track)
    setAudioMenuOpen(false)
    const audioIdx = typeof track.audioIndex === 'number' ? track.audioIndex : 0
    const trackUrl = normalizeTrackPlaybackUrl(
      track.url || '',
      track.rawUrl || '',
      track.language || 'und',
      audioIdx,
      availableTracks.length > 1
    )
    const isDirectVid =
      track.type !== 'hls' &&
      track.format !== 'hls' &&
      (track.format === 'video' ||
        track.type === 'video' ||
        (!trackUrl.includes('.m3u8') && !track.rawUrl?.includes('.m3u8') && !trackUrl.includes('/hls-proxy')))
    setSource((prev) => ({
      type: isDirectVid ? 'video' : 'hls',
      url: trackUrl,
      subtitles: mergeUniqueSubtitles(track.subtitles, prev?.subtitles?.length ? prev.subtitles : getCachedSubtitles()),
      module: { name: track.name },
    }))
  }

  const handleStreamError = useCallback((err) => {
    console.warn('[WatchPlayer] StreamPlayer reported fatal error, attempting recovery:', err)
    recordSourceFailure(server, err?.message || 'Fatal stream playback error')

    // 0. Check if an alternate track exists on the current direct server that has not been tried yet
    if (availableTracks.length > 1 && selectedTrack) {
      const untriedTrack = availableTracks.find(
        (t) => t.id !== selectedTrack.id && t.url !== selectedTrack.url && !failedServersRef.current.has(t.url)
      )
      if (untriedTrack) {
        failedServersRef.current.add(selectedTrack.url)
        triggerAutoShiftNotice(`Stream error — switching to alternate track (${untriedTrack.name || untriedTrack.language || 'HD'})…`)
        handleSelectTrack(untriedTrack)
        return
      }
    }

    // Register this server as failed for this media title
    failedServersRef.current.add(server)

    // 1. Strictly follow direct hierarchy: EARTH -> STAR -> MILKY WAY -> VENUS -> MARS -> JUPITER
    // Note: MOON [4K UHD] and NOVA [ANIME] are omitted from general auto-failover
    const DIRECT_CHAIN = ['castle', 'cb', 'saturn', 'venus', 'mars', 'jupiter']
    const directCandidates = DIRECT_CHAIN.filter((sId) => !failedServersRef.current.has(sId))
    if (directCandidates.length > 0) {
      const nextServerId = directCandidates[0]
      const fromName = getDirectServerName(server)
      const toName = getDirectServerName(nextServerId)
      triggerAutoShiftNotice(`${fromName} stream failed — auto shifting to ${toName}…`)
      setAvailableTracks([])
      setSelectedTrack(null)
      setServer(nextServerId)
      return
    }

    // 2. Direct servers exhausted — auto shift to remaining high-speed embed mirrors sorted by health
    const remainingEmbeds = sortServersByHealth(
      EMBED_SERVERS.filter((s) => !failedServersRef.current.has(s.id))
    )
    if (remainingEmbeds.length > 0) {
      const nextEmbed = remainingEmbeds[0]
      const fromName = SERVERS.find((s) => s.id === server)?.name || 'Direct servers'
      triggerAutoShiftNotice(`${fromName} unavailable — shifted to ${nextEmbed.name}`)
      setAvailableTracks([])
      setSelectedTrack(null)
      recordSourceAttempt(nextEmbed.id)
      autoShiftTargetRef.current = nextEmbed.id
      setServer(nextEmbed.id)
      setLastEmbedServer(nextEmbed.id)
      setSource({
        type: 'iframe',
        url: nextEmbed.url(kind, id, curSeason, curEpisode),
        subtitles: [],
        module: { name: nextEmbed.name },
      })
      setProgress({ message: `Loading ${nextEmbed.name}…`, pct: 100 })
      return
    }

    // 3. All sources exhausted
    setSource(null)
    setError('All streaming sources (Earth, Moon, Mars, Jupiter, and mirrors) are currently unreachable for this title. Please try another server or check back soon.')
  }, [server, kind, id, curSeason, curEpisode, availableTracks, selectedTrack, triggerAutoShiftNotice])

  function handleEpisodeClick(s, e) {
    failedServersRef.current.clear()
    autoShiftTargetRef.current = null
    setAvailableTracks([])
    setSelectedTrack(null)
    setCurrentPlaybackTime(0)
    setCurSeason(s)
    setDrawerSeason(s)
    setCurEpisode(e)
    onSelectEpisode?.(s, e)
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setDrawerOpen(false)
    }
  }

  useEffect(() => {
    // If this effect was triggered by an auto-shift that already prepared and mounted the source, don't re-run or clear source!
    if (autoShiftTargetRef.current === server) {
      autoShiftTargetRef.current = null
      return
    }

    let cancelled = false
    async function run() {
      setSource(null)
      setError('')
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
      const isEmbedServer = EMBED_SERVERS.some((s) => s.id === server)

      if (isEmbedServer && picked?.url) {
        setAvailableTracks([])
        setSelectedTrack(null)
        recordSourceAttempt(picked.id)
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

      // Default & Primary Path: Always prefer direct servers first (EARTH, STAR, MILKY WAY, VENUS, MARS, JUPITER)
      // If media is not available on direct servers, auto shift to embed mirrors
      let streams = []
      let resolvedDirectServer = null

      const tryCastle = async () => {
        report({ message: 'Resolving EARTH (Primary Direct)…', pct: 30 })
        return await resolveCastleStreams({
          id,
          kind,
          season: curSeason,
          episode: curEpisode,
          title,
          year,
        })
      }

      const tryHubCloudRaw = async () => {
        const q = new URLSearchParams({
          tmdb: String(id),
          type: kind,
          season: String(curSeason),
          episode: String(curEpisode),
        })
        if (title) q.set('title', title)
        if (year) q.set('year', String(year))
        q.set('key', 'streak_stream_secret_2026')
        q.set('v', '2')

        // 1. Prefer same-origin /api/hubcloud first (uses updated 4k.4movie.in resolver directly), fallback to RESOLVER_API_ORIGIN
        let hubData = null
        try {
          const r = await fetch(`/api/hubcloud?${q.toString()}`, { signal: AbortSignal.timeout(10000) })
          if (r.ok && (r.headers.get('content-type') || '').includes('json')) {
            const d = await r.json().catch(() => null)
            if (d?.ok && Array.isArray(d.streams) && d.streams.length > 0) hubData = d
          }
        } catch {}
        if (!hubData) {
          hubData = await fetchResolverJson(`/api/hubcloud?${q.toString()}`, 9500)
        }
        if (hubData?.ok && Array.isArray(hubData.streams) && hubData.streams.length > 0) {
          return hubData.streams
        }

        // 2. Try healthy dedicated Cloudflare Workers that support /hubcloud JSON
        const pool = typeof window !== 'undefined' ? window.__4movieProxyPool : null
        for (const workerOrigin of getActiveWorkers()) {
          try {
            const res = await fetch(`${workerOrigin}/hubcloud?${q.toString()}`, { signal: AbortSignal.timeout(5000) })
            if (res.status === 429 || res.status >= 500) {
              pool?.markDead?.(workerOrigin)
              continue
            }
            if (res.ok) {
              const ct = res.headers.get('content-type') || ''
              if (!ct.includes('json')) continue
              const data = await res.json().catch(() => null)
              if (data?.ok && Array.isArray(data.streams) && data.streams.length > 0) {
                if (!isTitleCompatible(title, data.matchedTitle)) {
                  console.warn(`[WatchPlayer] Rejecting mismatched film: "${data.matchedTitle}" for "${title}"`)
                  continue
                }
                return data.streams
              }
            }
          } catch {
            pool?.markDead?.(workerOrigin)
          }
        }

        return []
      }

      // VENUS: HubCloud normal one without any mods (1080p / Multi-Audio)
      const tryVenus = async () => {
        report({ message: 'Searching VENUS (Direct)…', pct: 45 })
        const allStreams = await tryHubCloudRaw()
        if (!allStreams || allStreams.length === 0) return []
        // Strictly filter for normal non-4K streams
        const normalStreams = allStreams.filter(
          (s) => s.quality !== '4K' && s.id !== 'hubcloud-4k' && s.type !== 'fmp4'
        )
        if (normalStreams.length === 0) return []
        return normalStreams.map((s) => ({
          ...s,
          id: s.id ? s.id.replace(/hubcloud/g, 'venus') : 'venus-1080p',
          server: 'VENUS',
          name: s.name ? s.name.replace(/MOON/g, 'VENUS') : 'VENUS [1080p] · Dual Audio Direct',
        }))
      }

      // MOON [4K UHD]: Dedicated 4K server only when user explicitly chooses 4K
      const tryMoon4K = async () => {
        report({ message: 'Searching MOON [4K UHD]…', pct: 50 })
        const allStreams = await tryHubCloudRaw()
        if (!allStreams || allStreams.length === 0) return []
        // Prioritize 4K streams
        const fourKStreams = allStreams.filter(
          (s) => s.quality === '4K' || s.id === 'hubcloud-4k' || s.type === 'fmp4'
        )
        if (fourKStreams.length > 0) {
          return fourKStreams.map((s) => ({
            ...s,
            server: 'MOON',
          }))
        }
        return []
      }

      const tryMars = async () => {
        report({ message: 'Resolving MARS (Direct)…', pct: 65 })
        const q = new URLSearchParams({
          id: String(id),
          type: kind,
          season: String(curSeason),
          episode: String(curEpisode),
        })
        if (title) q.set('title', title)
        if (year) q.set('year', String(year))

        const apiPromise = fetchResolverJson(`/api/mars?${q.toString()}`, 3500)
          .then((data) => (data?.ok && Array.isArray(data.streams) && data.streams.length > 0 ? data.streams : null))
          .catch(() => null)

        const clientPromise = fetchMarsDirect({
          tmdbId: id,
          type: kind,
          season: curSeason,
          episode: curEpisode,
          title,
          year,
        }).catch(() => null)

        const results = await Promise.allSettled([apiPromise, clientPromise])
        for (const r of results) {
          if (r.status === 'fulfilled' && Array.isArray(r.value) && r.value.length > 0) {
            return r.value
          }
        }
        return []
      }

      const rebrandStreams = (arr, serverLabel) =>
        (arr || []).map((s, idx) => ({
          ...s,
          id: `${serverLabel.toLowerCase()}_${idx}_${s.id || idx}`,
          server: serverLabel,
          name: s.name ? s.name.replace(/^STAR\b/, serverLabel) : `${serverLabel} [Direct]`,
        }))

      const tryCbFleet = async () => {
        report({ message: 'Searching STAR (Direct)…', pct: 42 })
        return await resolveCbFleetStreams({
          id,
          kind,
          season: curSeason,
          episode: curEpisode,
        })
      }

      // MILKY WAY: Browser-side Regional / Secondary HLS CDN (Hindi, Tamil, Telugu & hscow mirrors)
      const tryMilkyWay = async () => {
        report({ message: 'Searching MILKY WAY (Direct HLS)…', pct: 48 })
        const mediaType = kind === 'tv' ? 'tv' : 'movie'
        return await fetchCbClientStreams({
          tmdbId: id,
          type: mediaType,
          season: curSeason,
          episode: curEpisode,
          mode: 'saturn',
        }).catch(() => [])
      }

      // NOVA: Dedicated Anime Direct (AniKage + AniZen 1080p .m3u8 HLS + Browser VidRock HLS + Reanime fallback)
      const tryNova = async () => {
        report({ message: 'Searching NOVA [Anime] (1080p HLS)…', pct: 55 })
        const mediaType = kind === 'tv' ? 'tv' : 'movie'
        const baseParams = {
          id: String(id),
          type: mediaType,
          season: String(curSeason),
          episode: String(curEpisode),
        }
        const qHlsAnime = new URLSearchParams({ ...baseParams, provider: 'anikage,anizen' })
        const qEdgeAnime = new URLSearchParams({ ...baseParams, anime: '1' })

        const [hlsEdgeAnime, clientAnime] = await Promise.all([
          fetch(`/api/cb?${qHlsAnime.toString()}`, { signal: AbortSignal.timeout(9000) })
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => (d?.ok && Array.isArray(d.streams) ? rebrandStreams(d.streams, 'NOVA') : []))
            .catch(() => []),
          fetchCbClientStreams({
            tmdbId: id,
            type: mediaType,
            season: curSeason,
            episode: curEpisode,
            mode: 'nova',
          }).catch(() => []),
        ])

        const combinedHls = [...hlsEdgeAnime, ...clientAnime]
        if (combinedHls.length > 0) return combinedHls

        // Last resort: Edge Reanime / AniZone via 4movie-api
        const fallbackAnime = await fetchResolverJson(`/api/cb?${qEdgeAnime.toString()}`, 8500)
          .then((d) => (d?.ok && Array.isArray(d.streams) ? rebrandStreams(d.streams, 'NOVA') : []))
          .catch(() => [])
        return fallbackAnime
      }

      const tryJupiter = async () => {
        report({ message: 'Resolving JUPITER…', pct: 75 })
        const q = new URLSearchParams({
          id: String(id),
          type: kind,
          season: String(curSeason),
          episode: String(curEpisode),
        })
        if (title) q.set('title', title)
        if (year) q.set('year', String(year))

        const jupData = await fetchResolverJson(`/api/jupiter?${q.toString()}`, 8000)
        if (jupData?.ok && Array.isArray(jupData.streams) && jupData.streams.length > 0) {
          return jupData.streams
        }

        try {
          const clientStreams = await fetchJupiterDirect({
            tmdbId: id,
            type: kind,
            season: curSeason,
            episode: curEpisode,
            title,
            year,
          })
          if (Array.isArray(clientStreams) && clientStreams.length > 0) {
            return clientStreams
          }
        } catch {}

        return []
      }

      // Strictly follow direct hierarchy; dedicated servers (MILKY WAY, NOVA, MOON) try selected first
      const BASE_DIRECT_CHAIN = ['castle', 'cb', 'saturn', 'venus', 'mars', 'jupiter']
      const serverOrder = DIRECT_SERVER_NAMES[server]
        ? [server, ...BASE_DIRECT_CHAIN.filter((sId) => sId !== server)]
        : BASE_DIRECT_CHAIN

      const DIRECT_RUNNERS = {
        castle: { label: 'EARTH (Primary Direct)', pct: 35, nextPct: 45, nextName: 'STAR', run: tryCastle },
        cb: { label: 'STAR', pct: 45, nextPct: 50, nextName: 'MILKY WAY', run: tryCbFleet },
        saturn: { label: 'MILKY WAY (Direct HLS)', pct: 50, nextPct: 55, nextName: 'VENUS', run: tryMilkyWay },
        venus: { label: 'VENUS (Secondary Direct)', pct: 55, nextPct: 65, nextName: 'MARS', run: tryVenus },
        mars: { label: 'MARS (Third Direct)', pct: 65, nextPct: 75, nextName: 'JUPITER', run: tryMars },
        jupiter: { label: 'JUPITER (Fourth Direct)', pct: 75, nextPct: 85, nextName: 'mirror', run: tryJupiter },
        nova: { label: 'NOVA [Anime]', pct: 50, nextPct: 60, nextName: 'EARTH', run: tryNova },
        hubcloud: { label: 'MOON [4K UHD]', pct: 50, nextPct: 60, nextName: 'EARTH', run: tryMoon4K },
      }

      // Use background pre-resolved streams if the user transitioned from a TV episode whose next episode was prefetched
      const prefetchKey = `${id}:${curSeason}:${curEpisode}`
      const prefetched = hasEpisodes ? prefetchedEpisodesRef.current.get(prefetchKey) : null
      if (
        prefetched &&
        Date.now() - prefetched.at < 12 * 60 * 1000 &&
        Array.isArray(prefetched.streams) &&
        prefetched.streams.length > 0 &&
        (server === 'castle' || server === 'auto' || server === prefetched.resolvedDirectServer) &&
        !failedServersRef.current.has(prefetched.resolvedDirectServer)
      ) {
        prefetchedEpisodesRef.current.delete(prefetchKey)
        streams = prefetched.streams
        resolvedDirectServer = prefetched.resolvedDirectServer
        recordSourceSuccess(resolvedDirectServer, 0)
      }

      if (streams.length === 0) {
        let hedgedCbPromise = null
        try {
          for (const sId of serverOrder) {
            if (cancelled) return
            if (failedServersRef.current.has(sId)) continue
            const runner = DIRECT_RUNNERS[sId]
            if (!runner) continue

            report({ message: `Searching ${runner.label}…`, pct: runner.pct })
            recordSourceAttempt(sId)
            const startT = performance.now()

            if (sId === 'castle' && serverOrder.includes('cb') && !failedServersRef.current.has('cb') && !hedgedCbPromise) {
              // Staggered parallel hedge: if EARTH hasn't resolved after 1.5s, warm STAR in background
              const hedgeTimer = setTimeout(() => {
                if (!cancelled && !hedgedCbPromise) {
                  hedgedCbPromise = resolveCbFleetStreams({
                    id,
                    kind,
                    season: curSeason,
                    episode: curEpisode,
                  }).catch(() => [])
                }
              }, 1500)
              try {
                streams = await runner.run()
              } finally {
                clearTimeout(hedgeTimer)
              }
            } else if (sId === 'cb' && hedgedCbPromise) {
              streams = await hedgedCbPromise
              hedgedCbPromise = null
            } else {
              streams = await runner.run()
            }

            if (streams.length > 0) {
              recordSourceSuccess(sId, Math.round(performance.now() - startT))
              resolvedDirectServer = sId
              break
            }
            recordSourceFailure(sId, 'Empty streams / unavailable')
            failedServersRef.current.add(sId)
            report({
              message: `${getDirectServerName(sId)} unavailable — auto shifting to ${runner.nextName}…`,
              pct: runner.nextPct,
            })
          }
        } catch (e) {
          console.warn('Direct stream fetch failed:', e)
        }
      }

      if (cancelled) return

      if (streams.length > 0 && resolvedDirectServer) {
        if (server !== resolvedDirectServer) {
          if (DIRECT_SERVERS.some((s) => s.id === server) && server !== 'auto') {
            const fromName = getDirectServerName(server)
            const toName = getDirectServerName(resolvedDirectServer)
            triggerAutoShiftNotice(`${fromName} unavailable — shifted to ${toName}`)
          }
          autoShiftTargetRef.current = resolvedDirectServer
          setServer(resolvedDirectServer)
        }

        const normalized = streams.map((s, idx) => {
          const lang = s.language || 'und'
          const audioIdx = typeof s.audioIndex === 'number' ? s.audioIndex : idx
          const trackUrl = normalizeTrackPlaybackUrl(
            s.url || '',
            s.rawUrl || '',
            lang,
            audioIdx,
            streams.length > 1
          )
          return {
            ...s,
            id: s.id || `${id}_${lang}_${audioIdx}`,
            audioIndex: audioIdx,
            url: trackUrl,
          }
        })
        let prefQ = 'Auto'
        try {
          prefQ = localStorage.getItem('streak_preferred_quality') || localStorage.getItem('4movie.quality') || 'Auto'
        } catch {}

        let primary = normalized[0]
        const prefLang = preferredLangRef.current
        if (prefLang) {
          const langMatch = normalized.find((s) => s.languageName === prefLang || s.language === prefLang)
          if (langMatch) primary = langMatch
        } else if (resolvedDirectServer === 'venus') {
          const match1080 = normalized.find((s) => s.quality === '1080p' || (s.name && s.name.includes('1080p')))
          if (match1080) primary = match1080
        } else if (resolvedDirectServer === 'hubcloud') {
          const match4k = normalized.find((s) => s.quality === '4K' || (s.name && s.name.includes('4K')))
          if (match4k) primary = match4k
        } else if (prefQ === '1080p') {
          const match1080 = normalized.find((s) => s.quality === '1080p' || (s.name && s.name.includes('1080p')))
          if (match1080) primary = match1080
        }
        if (primary?.languageName && primary.language !== 'und') {
          preferredLangRef.current = primary.languageName
        }

        const isDirectVid =
          primary.type !== 'hls' &&
          primary.format !== 'hls' &&
          (primary.format === 'video' ||
            primary.type === 'video' ||
            (!primary.url?.includes('.m3u8') && !primary.rawUrl?.includes('.m3u8') && !primary.url?.includes('/hls-proxy')))

        setAvailableTracks(normalized)
        setSelectedTrack(primary)
        setSource({
          type: isDirectVid ? 'video' : 'hls',
          url: primary.url,
          subtitles: mergeUniqueSubtitles(primary.subtitles, getCachedSubtitles()),
          module: { name: primary.name },
        })
        setProgress({ message: 'Stream ready!', pct: 100 })
        return
      }

      // Auto shift to mirror server if media is unavailable on all direct servers (Earth, Venus, Mars & Jupiter)
      const healthyEmbeds = sortServersByHealth(
        EMBED_SERVERS.filter((s) => !failedServersRef.current.has(s.id))
      )
      const fallback = healthyEmbeds[0] || EMBED_SERVERS[0]
      if (fallback?.url) {
        const fromName = server === 'auto' ? 'Direct servers' : getDirectServerName(server)
        triggerAutoShiftNotice(`${fromName} unavailable — shifted to ${fallback.name}`)
        report({ message: `${fromName} unavailable — auto shifting to mirror server…`, pct: 85 })
        setAvailableTracks([])
        setSelectedTrack(null)
        recordSourceAttempt(fallback.id)
        autoShiftTargetRef.current = fallback.id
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
  }, [kind, id, curSeason, curEpisode, server, retryNonce])

  const chromeTimerRef = useRef(null)

  const showChrome = useCallback((forceStay = false) => {
    setChrome(true)
    if (chromeTimerRef.current) {
      clearTimeout(chromeTimerRef.current)
      chromeTimerRef.current = null
    }
    // Only auto-hide if no dropdown/drawer is currently open AND not paused!
    if (!forceStay && !drawerOpen && !serverMenuOpen && !modeMenuOpen && !audioMenuOpen && !isPlayerPaused) {
      chromeTimerRef.current = setTimeout(() => {
        setChrome(false)
      }, 4000)
    }
  }, [drawerOpen, serverMenuOpen, modeMenuOpen, audioMenuOpen, isPlayerPaused])

  // Synchronize chrome visibility when menus open or close, or playback pauses
  useEffect(() => {
    if (drawerOpen || serverMenuOpen || modeMenuOpen || audioMenuOpen || isPlayerPaused) {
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
  }, [drawerOpen, serverMenuOpen, modeMenuOpen, audioMenuOpen, isPlayerPaused, chrome])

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
      }
    }
    document.addEventListener('click', handleDocumentClick)
    document.addEventListener('touchend', handleDocumentClick)
    return () => {
      document.removeEventListener('click', handleDocumentClick)
      document.removeEventListener('touchend', handleDocumentClick)
    }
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
        onClose?.()
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault()
        toggleFullscreen()
      } else if (e.key === 'e' || e.key === 'E') {
        if (hasEpisodes) {
          e.preventDefault()
          setDrawerOpen((v) => {
            if (!v) setDrawerSeason(curSeason)
            return !v
          })
        }
      } else if (showSkipIntro && (e.key === 'i' || e.key === 'I' || e.key === 's' || e.key === 'S')) {
        e.preventDefault()
        handleSkipIntro()
      } else if (showSkipRecap && (e.key === 'i' || e.key === 'I' || e.key === 's' || e.key === 'S')) {
        e.preventDefault()
        handleSkipRecap()
      } else if (showSkipPreview && (e.key === 'i' || e.key === 'I' || e.key === 's' || e.key === 'S')) {
        e.preventDefault()
        handleSkipPreview()
      } else if (showSkipCredits && (e.key === 'i' || e.key === 'I' || e.key === 's' || e.key === 'S')) {
        e.preventDefault()
        handleSkipCredits()
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault()
        setServerMenuOpen((v) => !v)
      }
      if (showAutoNext && resolvedNext && (e.key === 'n' || e.key === 'N' || e.key === 'Enter')) {
        e.preventDefault()
        handlePlayNextNow()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, drawerOpen, serverMenuOpen, modeMenuOpen, audioMenuOpen, hasEpisodes, showAutoNext, resolvedNext, handlePlayNextNow, showSkipIntro, showSkipRecap, showSkipPreview, showSkipCredits, handleSkipIntro, handleSkipRecap, handleSkipPreview, handleSkipCredits])

  // Completely stop all video, audio, and iframe playback when WatchPlayer closes or unmounts (e.g. going back)
  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.querySelectorAll('video, audio').forEach((el) => {
          try {
            el.pause()
            el.muted = true
            el.removeAttribute('src')
            el.srcObject = null
            el.load()
          } catch {}
        })
        document.querySelectorAll('iframe').forEach((el) => {
          try {
            el.src = 'about:blank'
          } catch {}
        })
      }
    }
  }, [])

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
      if (typeof current === 'number') setCurrentPlaybackTime(current)
      if (typeof duration === 'number') setVideoDuration(duration)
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
    },
    [id, kind, title, backdrop, curSeason, curEpisode]
  )

  const activeEpisodes = episodesMap[curSeason] || initialEpisodes || []
  const drawerEpisodes = episodesMap[drawerSeason] || (drawerSeason === curSeason ? initialEpisodes : null) || []
  const currentEpInfo = activeEpisodes.find((ep) => ep.n === curEpisode)
  const currentEpTitle = currentEpInfo?.title || ''

  const nextSeasonEpisodes = episodesMap[resolvedNext?.s] || (curSeason === resolvedNext?.s ? initialEpisodes : null) || []
  const nextEpInfo = nextSeasonEpisodes.find((ep) => ep.n === resolvedNext?.e)
  const nextEpTitle = nextEpInfo?.title || ''
  const nextStillUrl = nextEpInfo?.still
    ? `https://image.tmdb.org/t/p/w300${nextEpInfo.still}`
    : backdrop || ''

  const label =
    hasEpisodes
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
    currentPlaybackTime > 2
      ? currentPlaybackTime
      : (savedProgress?.current &&
         savedProgress.current > 15 &&
         (!savedProgress.duration || savedProgress.current < savedProgress.duration - 30)
          ? savedProgress.current
          : 0)

  return (
    <div
      ref={containerRef}
      className={`watchPlayer ${chrome || drawerOpen || serverMenuOpen || modeMenuOpen || audioMenuOpen ? 'is-chrome' : ''}`}
      onMouseMove={() => showChrome()}
      onPointerDownCapture={() => showChrome()}
      onTouchStartCapture={() => showChrome()}
      onClickCapture={() => showChrome()}
      onClick={() => {
        showChrome()
        if (modeMenuOpen) setModeMenuOpen(false)
        if (serverMenuOpen) setServerMenuOpen(false)
        if (audioMenuOpen) setAudioMenuOpen(false)
      }}
    >
      {/* Top Watch Header */}
      <div
        className="watchBar"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
      >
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
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <p>{title}</p>
                {introData?.hasData ? (
                  <a
                    href={
                      introData.tvdb_id
                        ? hasEpisodes
                          ? `https://theintrodb.org/tv/${introData.tvdb_id}`
                          : `https://theintrodb.org/movie/${introData.tvdb_id}`
                        : `https://theintrodb.org/search?q=${encodeURIComponent(title || '')}`
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tidbVerifiedBadge"
                    title="Verified skip timestamps by TheIntroDB • Click to view database entry"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" style={{ marginRight: 3 }}>
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                    <span>TIDB</span>
                  </a>
                ) : null}
              </div>
              {hasEpisodes ? (
                <span>
                  {[
                    label,
                    runtime ? formatDuration(runtime) : '',
                    vote ? `★ ${Number(vote).toFixed(1)}` : '',
                  ].filter(Boolean).join(' · ')}
                </span>
              ) : (
                <span>
                  {[
                    year,
                    runtime ? formatDuration(runtime) : '',
                    vote ? `★ ${Number(vote).toFixed(1)}` : '',
                  ].filter(Boolean).join(' · ')}
                </span>
              )}
            </div>
          </div>

          {/* 7movies-Style Center Dropdown Selectors */}
          <div
            className="unified-server-control"
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
          >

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
                <div
                  className="unified-server-menu mode-menu"
                  onClick={(e) => e.stopPropagation()}
                  onTouchStart={(e) => e.stopPropagation()}
                >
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
                    ? (DIRECT_SERVERS.find((d) => d.id === server)?.name || 'Direct')
                    : (currentEmbedServer?.name || 'Server')}
                </span>
                <Icon name="chevron-down" size={13} className="unified-dropdown-chevron" />
              </button>
              {serverMenuOpen && (
                <div
                  className="unified-server-menu server-menu"
                  onClick={(e) => e.stopPropagation()}
                  onTouchStart={(e) => e.stopPropagation()}
                >
                  {(isDirectMode ? visibleDirectServers : sortServersByHealth(EMBED_SERVERS)).map((s) => {
                    const isSelected = s.id === server
                    const health = getSourceHealth(s.id)
                    const dotColor = health === 'healthy' ? '#10b981' : health === 'degraded' ? '#f59e0b' : health === 'dying' ? '#ef4444' : '#94a3b8'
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
                        <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span
                            style={{
                              width: '7px',
                              height: '7px',
                              borderRadius: '50%',
                              background: dotColor,
                              boxShadow: health === 'healthy' ? '0 0 6px rgba(16, 185, 129, 0.6)' : 'none',
                            }}
                          />
                          {s.name}
                        </span>
                        {isSelected && <Icon name="check" size={14} />}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Audio Track Selector for multi-audio streams (only shown when >1 distinct language exists) */}
            {(() => {
              const audioMenuTracks = getDistinctAudioTracks(availableTracks, selectedTrack)
              if (audioMenuTracks.length <= 1) return null
              return (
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
                    <div
                      className="unified-server-menu audio-menu"
                      onClick={(e) => e.stopPropagation()}
                      onTouchStart={(e) => e.stopPropagation()}
                    >
                      {audioMenuTracks.map((tr) => {
                        const isSelected = selectedTrack
                          ? (selectedTrack.id && tr.id
                              ? selectedTrack.id === tr.id
                              : (selectedTrack.languageName && tr.languageName
                                  ? selectedTrack.languageName === tr.languageName
                                  : selectedTrack.url === tr.url))
                          : false
                        return (
                          <button
                            key={tr.id || tr.languageName || tr.language || tr.name}
                            type="button"
                            className={`unified-server-item ${isSelected ? 'is-selected' : ''}`}
                            onClick={() => {
                              handleSelectTrack(tr)
                              setAudioMenuOpen(false)
                            }}
                          >
                            <span>{tr.languageName || tr.name}</span>
                            {isSelected && <Icon name="check" size={14} />}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })()}
          </div>
        </div>

      {/* Floating Episodes FAB (Right Edge) for Episodic Media */}
      {hasEpisodes && !drawerOpen && (
        <button
          type="button"
          className="unified-watch-episodes-toggle"
          onClick={(e) => {
            e.stopPropagation()
            setDrawerSeason(curSeason)
            setDrawerOpen(true)
          }}
          title="Browse Episodes (E)"
          aria-label="Browse Episodes"
        >
          <Icon name="grid" size={20} />
        </button>
      )}

      {/* In-Player Episodes Drawer */}
      {hasEpisodes && drawerOpen && (
        <div
          className="unified-watch-episodes-panel"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="unified-episodes-head">
            <div className="unified-episodes-head-copy">
              <div className="unified-episodes-eyebrow">
                SEASON {drawerSeason} · {drawerEpisodes.length} EPISODES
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
                value={drawerSeason}
                onChange={(e) => {
                  const s = Number(e.target.value)
                  setDrawerSeason(s)
                }}
                aria-label="Select Season"
                className="unified-episodes-season-select"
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
            {drawerEpisodes.map((ep) => {
              const isSelected = curSeason === drawerSeason && curEpisode === ep.n
              const stillUrl = ep.still
                ? `https://image.tmdb.org/t/p/w300${ep.still}`
                : backdrop || ''
              return (
                <div
                  key={ep.n}
                  className={`unified-episode-card ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => handleEpisodeClick(drawerSeason, ep.n)}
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


      {/* 7movies-style Loading State with Real-Time Progress */}
      {!source && !error && (
        <div className="watchLoad">
          <div className="watchLoad-brand">
            4MOVIE<span>.</span>
          </div>
          <div className="watchLoad-line">
            {progress?.message ? String(progress.message).toUpperCase() : 'CONNECTING TO SERVER…'}
          </div>
          <div className="watchLoadBar">
            <span />
          </div>
        </div>
      )}

      {/* Comprehensive Error Recovery Screen */}
      {error && (
        <div className="watchErrorCard">
          <div className="watchErrorIcon">
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
          </div>
          <h3 className="watchErrorTitle">Source Unavailable</h3>
          <p className="watchErrorDesc">
            {error || 'The requested stream is currently unavailable from this source. You can switch to an alternate high-speed mirror or retry.'}
          </p>

          <div className="watchErrorActions">
            {(() => {
              const bestMirror = sortServersByHealth(EMBED_SERVERS)[0] || EMBED_SERVERS[0]
              return (
                <button
                  type="button"
                  className="watchErrorBtn is-primary"
                  onClick={() => {
                    failedServersRef.current.clear()
                    autoShiftTargetRef.current = null
                    setError('')
                    setSource(null)
                    setServer(bestMirror.id)
                    setLastEmbedServer(bestMirror.id)
                    setRetryNonce((n) => n + 1)
                  }}
                >
                  Switch to {bestMirror.name} (Recommended Mirror)
                </button>
              )
            })()}

            <button
              type="button"
              className="watchErrorBtn is-secondary"
              onClick={() => {
                failedServersRef.current.clear()
                autoShiftTargetRef.current = null
                setError('')
                setSource(null)
                setServer('castle')
                setRetryNonce((n) => n + 1)
              }}
            >
              Retry EARTH (Direct HD)
            </button>

            <button
              type="button"
              className="watchErrorBtn is-ghost"
              onClick={onClose}
            >
              Back to Details
            </button>
          </div>

          <div className="watchErrorServerList">
            <span>Or choose another server:</span>
            <div className="watchErrorServerChips">
              {visibleServers.filter((s) => s.id !== 'auto').map((s) => {
                const health = getSourceHealth(s.id)
                const dotColor = health === 'healthy' ? '#10b981' : health === 'degraded' ? '#f59e0b' : health === 'dying' ? '#ef4444' : '#94a3b8'
                return (
                  <button
                    key={s.id}
                    type="button"
                    className={`watchErrorServerChip ${server === s.id ? 'is-active' : ''}`}
                    onClick={() => {
                      failedServersRef.current.delete(s.id)
                      autoShiftTargetRef.current = null
                      setError('')
                      setSource(null)
                      setServer(s.id)
                      setRetryNonce((n) => n + 1)
                    }}
                  >
                    <span
                      style={{
                        display: 'inline-block',
                        width: '6px',
                        height: '6px',
                        borderRadius: '50%',
                        background: dotColor,
                        marginRight: '6px',
                      }}
                    />
                    {s.name}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {source &&
        (source.type !== 'iframe' ||
        /\.m3u8(\?|$)/i.test(source.url) ||
        source.url.includes('/hls-proxy') ? (
          <StreamPlayer
            key={`${kind}-${id}-${curSeason}-${curEpisode}-${server}-${source.url}`}
            url={source.url}
            title={label}
            mainTitle={title}
            year={year}
            vote={vote}
            runtime={hasEpisodes ? (episodesMap[curSeason]?.find((e) => e.n === curEpisode)?.runtime || runtime) : runtime}
            episodeLabel={hasEpisodes ? label : ''}
            onPauseChange={setIsPlayerPaused}
            subtitles={source.subtitles}
            tracks={availableTracks}
            currentTrack={selectedTrack}
            onSelectTrack={handleSelectTrack}
            servers={visibleServers}
            currentServer={server}
            onSelectServer={pickServer}
            initialTime={initialTime}
            next={resolvedNext}
            onNext={handlePlayNextNow}
            onEnded={() => {
              setIsEnded(true)
              setIsPlayerPaused(false)
            }}
            onTime={onTime}
            onError={handleStreamError}
            onActivity={showChrome}
            playerRef={playerRef}
            introData={introData}
            showSkipIntro={showSkipIntro}
            onSkipIntro={handleSkipIntro}
            showSkipRecap={showSkipRecap}
            onSkipRecap={handleSkipRecap}
            showSkipPreview={showSkipPreview}
            onSkipPreview={handleSkipPreview}
            showSkipCredits={showSkipCredits}
            onSkipCredits={handleSkipCredits}
          />
        ) : (
          <IframeWithFallback
            key={`${kind}-${id}-${curSeason}-${curEpisode}`}
            src={source.url}
            kind={kind}
            id={id}
            season={curSeason}
            episode={curEpisode}
            onFallback={(name, nextUrl, serverId) => {
              if (serverId) {
                autoShiftTargetRef.current = serverId
                setServer(serverId)
                setLastEmbedServer(serverId)
                setSource((prev) => ({
                  ...prev,
                  url: nextUrl,
                  module: { name },
                }))
              }
            }}
            onAllExhausted={() => {
              setSource(null)
              setError('All streaming mirrors are currently unreachable for this title. Please choose another server or try again.')
            }}
            onLoad={() => {}}
          />
        ))}

      {/* Netflix-Style Skip Intro Button */}
      {showSkipIntro && (
        <button
          type="button"
          className="netflixSkipBtn"
          onClick={(e) => {
            e.stopPropagation()
            handleSkipIntro()
          }}
          title="Skip Intro (I or S)"
          aria-label="Skip Intro"
        >
          <Icon name="fast-forward" size={15} />
          <span>Skip Intro</span>
        </button>
      )}

      {/* Netflix-Style Skip Recap Button */}
      {showSkipRecap && (
        <button
          type="button"
          className="netflixSkipBtn is-recap"
          onClick={(e) => {
            e.stopPropagation()
            handleSkipRecap()
          }}
          title="Skip Recap (I or S)"
          aria-label="Skip Recap"
        >
          <Icon name="fast-forward" size={15} />
          <span>Skip Recap</span>
        </button>
      )}

      {/* Netflix-Style Skip Preview Button */}
      {showSkipPreview && (
        <button
          type="button"
          className="netflixSkipBtn is-preview"
          onClick={(e) => {
            e.stopPropagation()
            handleSkipPreview()
          }}
          title="Skip Preview (I or S)"
          aria-label="Skip Preview"
        >
          <Icon name="fast-forward" size={15} />
          <span>Skip Preview</span>
        </button>
      )}

      {/* Netflix-Style Skip Credits Button (For Movies) */}
      {showSkipCredits && (
        <button
          type="button"
          className="netflixSkipBtn is-credits"
          onClick={(e) => {
            e.stopPropagation()
            handleSkipCredits()
          }}
          title="Skip Credits (I or S)"
          aria-label="Skip Credits"
        >
          <Icon name="fast-forward" size={15} />
          <span>Skip Credits</span>
        </button>
      )}

      {/* Netflix-Style Up Next / Auto-Next Card */}
      {showAutoNext && (
        <div className="autoNextCard" onClick={(e) => e.stopPropagation()}>
          <div className="autoNextHeader">
            <span className="autoNextBadge">UP NEXT</span>
            {nextCountdown !== null && (
              <span className="autoNextCountdown">
                in <strong>{nextCountdown}s</strong>
              </span>
            )}
          </div>
          <div className="autoNextBody">
            {nextStillUrl ? (
              <div className="autoNextThumb">
                <img src={nextStillUrl} alt={nextEpTitle || `Episode ${resolvedNext.e}`} loading="lazy" />
                <span className="autoNextThumbEp">E{resolvedNext.e}</span>
              </div>
            ) : null}
            <div className="autoNextTitle">
              <strong>S{resolvedNext.s} E{resolvedNext.e}</strong>
              {nextEpTitle ? <span className="autoNextEpName">{nextEpTitle}</span> : null}
            </div>
          </div>
          <div className="autoNextActions">
            <button
              type="button"
              className="autoNextPlayBtn"
              onClick={handlePlayNextNow}
            >
              <Icon name="play" size={13} />
              <span>Next Episode</span>
            </button>
            <button
              type="button"
              className="autoNextCancelBtn"
              onClick={handleCancelAutoNext}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
