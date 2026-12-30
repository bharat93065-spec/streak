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


const R2_PUBLIC_ORIGIN = 'https://pub-15964aa99e424a18929f1fa0521c9cd6.r2.dev'
const R2_CDN_ORIGIN = 'https://cdn.4movie.sbs'
const R2_CATALOG_URL = `${R2_CDN_ORIGIN}/catalog.json`
const rewriteR2ToCdn = (u) =>
  typeof u === 'string' && u.startsWith(R2_PUBLIC_ORIGIN)
    ? R2_CDN_ORIGIN + u.slice(R2_PUBLIC_ORIGIN.length)
    : u

async function getCachedR2Catalog() {
  if (typeof window === 'undefined') return null
  const cache = window.__4movieR2Catalog
  if (cache && cache.data && Date.now() - cache.ts < 5 * 60 * 1000) {
    return cache.data
  }
  if (cache?.promise) return cache.promise
  const promise = fetch(R2_CATALOG_URL, {
    cache: 'no-store',
    signal: AbortSignal.timeout(2500),
  })
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (data && typeof data === 'object') {
        window.__4movieR2Catalog = { data, ts: Date.now(), promise: null }
        return data
      }
      window.__4movieR2Catalog = null
      return null
    })
    .catch(() => {
      window.__4movieR2Catalog = null
      return null
    })
  window.__4movieR2Catalog = { data: cache?.data || null, ts: cache?.ts || 0, promise }
  return promise
}

const DIRECT_SERVERS = [
  { id: 'venus', name: 'VENUS (NO ADS)', isDirect: true },
  { id: 'hubcloud', name: 'MOON [4K UHD] (NO ADS)', isDirect: true },
  { id: 'castle', name: 'EARTH (NO ADS)', isDirect: true },
  { id: 'cb', name: 'STAR (NO ADS)', isDirect: true },
  { id: 'saturn', name: 'MILKY WAY (NO ADS)', isDirect: true },
  { id: 'mars', name: 'MARS (NO ADS)', isDirect: true },
  { id: 'jupiter', name: 'JUPITER (NO ADS)', isDirect: true },
  { id: 'nova', name: 'NOVA [ANIME] (NO ADS)', isDirect: true },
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
  onControlsChange,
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
  const stickySeriesServerRef = useRef(null)
  const preferredLangRef = useRef(null)
  const prefetchedEpisodesRef = useRef(new Map())
  const prefetchInFlightRef = useRef(new Set())

  const triggerAutoShiftNotice = useCallback(() => {}, [])

  // Internal season and episode tracking
  const [curSeason, setCurSeason] = useState(season || 1)
  const [curEpisode, setCurEpisode] = useState(episode || 1)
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

  // Fetch episodes for curSeason if not cached
  useEffect(() => {
    if (kind !== 'tv' || !id) return
    let cancelled = false
    const needed = [curSeason].filter(Boolean)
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
  }, [kind, id, curSeason, episodesMap])

  function pickServer(v) {
    failedServersRef.current.clear()
    autoShiftTargetRef.current = null
    const isEmbed = EMBED_SERVERS.some((s) => s.id === v)
    manualEmbedSelectedRef.current = isEmbed
    stickySeriesServerRef.current = isEmbed || v === 'auto' ? null : v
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
    setCurEpisode(e)
    onSelectEpisode?.(s, e)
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

      // Strictly follow direct hierarchy; for TV episodes, try the previous working server solo first
      const BASE_DIRECT_CHAIN = ['castle', 'cb', 'saturn', 'venus', 'mars', 'jupiter']
      const preferredOrderServer =
        kind === 'tv' && stickySeriesServerRef.current && DIRECT_SERVER_NAMES[stickySeriesServerRef.current]
          ? stickySeriesServerRef.current
          : DIRECT_SERVER_NAMES[server]
            ? server
            : null
      const serverOrder = preferredOrderServer
        ? [preferredOrderServer, ...BASE_DIRECT_CHAIN.filter((sId) => sId !== preferredOrderServer)]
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

      // 0. Primary Self-Hosted R2 Lookup (instant, zero ads, zero third-party outage)
      // Checks cached catalog.json before racing any third-party direct servers.
      const shouldPreferSelfHost =
        server === 'auto' || server === 'castle' || server === 'venus' || server === 'hubcloud'
      if (streams.length === 0 && shouldPreferSelfHost && id) {
        const selfKey = kind === 'tv' ? `tv:${id}:s${curSeason}:e${curEpisode}` : String(id)
        const catalog = await getCachedR2Catalog()
        if (cancelled) return
        const selfEntry = catalog?.[selfKey]
        if (selfEntry?.streams) {
          const edgeProxy = (raw, alt1080) => {
            const u = rewriteR2ToCdn(raw)
            const a = rewriteR2ToCdn(alt1080)
            if (!u || (!u.includes('.r2.dev/') && !u.includes('cdn.4movie.sbs/'))) return u
            // Load R2 streams directly via custom domain (ACAO: *); only use /api/hls-proxy when stitching alt1080 into a 4K master manifest.
            if (a && (a.includes('.r2.dev/') || a.includes('cdn.4movie.sbs/'))) {
              return `/api/hls-proxy?url=${encodeURIComponent(u)}&alt1080=${encodeURIComponent(a.replace(/master\.m3u8$/, 'index.m3u8'))}`
            }
            return u
          }
          const stream4k = rewriteR2ToCdn(selfEntry.streams['4k'])
          const stream1080 = rewriteR2ToCdn(selfEntry.streams['1080p'])
          const has4k = Boolean(stream4k) && !hide4k
          const has1080 = Boolean(stream1080)
          let prefQ = 'Auto'
          try { prefQ = localStorage.getItem('streak_preferred_quality') || 'Auto' } catch {}
          const want4k = has4k && !failedServersRef.current.has('hubcloud')
          const want1080 = has1080 && !failedServersRef.current.has('venus')

          const built = []
          if (want4k) {
            built.push({
              id: 'hubcloud-4k',
              name: 'MOON [4K UHD] · Self-Hosted Direct',
              server: 'MOON',
              language: 'en',
              languageName: 'English [4K UHD]',
              quality: '4K',
              url: edgeProxy(stream4k, stream1080),
              rawUrl: stream4k,
              type: 'hls',
              format: 'hls',
              subtitles: [],
            })
          }
          if (want1080) {
            built.push({
              id: 'venus-1080p',
              name: 'VENUS [1080p] · Self-Hosted Direct',
              server: 'VENUS',
              language: 'en',
              languageName: 'English [1080p]',
              quality: '1080p',
              url: edgeProxy(stream1080),
              rawUrl: stream1080,
              type: 'hls',
              format: 'hls',
              subtitles: [],
            })
          }
          if (built.length > 0) {
            resolvedDirectServer = want4k ? 'hubcloud' : 'venus'
            streams = built
            recordSourceSuccess(resolvedDirectServer, 0)
            report({
              message: `Starting ${want4k ? 'MOON [4K UHD]' : 'VENUS [1080p]'} (Self-Hosted Direct)…`,
              pct: 80,
            })
          }
        }
      }

      if (streams.length === 0) {
        try {
          const isDedicatedPick = server === 'hubcloud' || server === 'nova'
          const candidates = serverOrder.filter(
            (sId) => !failedServersRef.current.has(sId) && DIRECT_RUNNERS[sId]
          )

          // Helper: race a batch of direct runners in parallel and resolve on the first non-empty hit.
          const raceBatch = (batch) =>
            new Promise((resolve) => {
              if (!batch.length) return resolve(null)
              let remaining = batch.length
              let settled = false
              let bestFallback = null
              let graceTimer = null

              const finish = (hit) => {
                if (settled) return
                settled = true
                if (graceTimer) clearTimeout(graceTimer)
                resolve(hit)
              }

              batch.forEach((sId, idx) => {
                const runner = DIRECT_RUNNERS[sId]
                recordSourceAttempt(sId)
                const startT = performance.now()
                Promise.resolve()
                  .then(() => runner.run())
                  .then((res) => {
                    if (cancelled) return
                    const arr = Array.isArray(res) ? res : []
                    if (arr.length > 0) {
                      const ms = Math.round(performance.now() - startT)
                      recordSourceSuccess(sId, ms)
                      if (idx === 0) {
                        finish({ sId, streams: arr })
                      } else if (!settled) {
                        // Non-primary server won — give #1 priority a tiny 180ms grace window
                        if (!bestFallback || idx < bestFallback.idx) {
                          bestFallback = { sId, streams: arr, idx }
                        }
                        if (!graceTimer) {
                          graceTimer = setTimeout(() => {
                            if (bestFallback) finish({ sId: bestFallback.sId, streams: bestFallback.streams })
                          }, 180)
                        }
                      }
                    } else {
                      recordSourceFailure(sId, 'Empty streams / unavailable')
                      failedServersRef.current.add(sId)
                    }
                  })
                  .catch(() => {
                    if (cancelled) return
                    recordSourceFailure(sId, 'Direct fetch error')
                    failedServersRef.current.add(sId)
                  })
                  .finally(() => {
                    remaining -= 1
                    if (remaining === 0 && !settled) {
                      finish(bestFallback ? { sId: bestFallback.sId, streams: bestFallback.streams } : null)
                    }
                  })
              })
            })

          // Try dedicated picks (MOON 4K / NOVA Anime) or the previous working TV episode server solo first
          const stickyCandidate =
            kind === 'tv' && stickySeriesServerRef.current && candidates.includes(stickySeriesServerRef.current)
              ? stickySeriesServerRef.current
              : null
          const soloFirstId = isDedicatedPick && candidates[0] === server
            ? server
            : stickyCandidate
          let queue = candidates
          if (soloFirstId) {
            queue = candidates.filter((sId) => sId !== soloFirstId)
            const runner = DIRECT_RUNNERS[soloFirstId]
            report({
              message: stickyCandidate === soloFirstId
                ? `Loading next episode on ${getDirectServerName(soloFirstId)}…`
                : `Searching ${runner.label}…`,
              pct: runner.pct,
            })
            recordSourceAttempt(soloFirstId)
            const startT = performance.now()
            const soloRes = await runner.run().catch(() => [])
            if (cancelled) return
            if (Array.isArray(soloRes) && soloRes.length > 0) {
              recordSourceSuccess(soloFirstId, Math.round(performance.now() - startT))
              streams = soloRes
              resolvedDirectServer = soloFirstId
            } else {
              recordSourceFailure(soloFirstId, 'Empty streams / unavailable')
              failedServersRef.current.add(soloFirstId)
            }
          }

          // Race remaining direct servers in parallel waves of 3
          const WAVE_SIZE = 3
          for (let i = 0; i < queue.length && streams.length === 0; i += WAVE_SIZE) {
            if (cancelled) return
            const wave = queue.slice(i, i + WAVE_SIZE)
            const waveNames = wave.map((sId) => getDirectServerName(sId)).join(' · ')
            report({
              message: `Racing ${waveNames} (Direct)…`,
              pct: i === 0 ? 40 : 65,
            })
            const winner = await raceBatch(wave)
            if (cancelled) return
            if (winner?.streams?.length > 0) {
              streams = winner.streams
              resolvedDirectServer = winner.sId
              break
            }
            if (i + WAVE_SIZE < queue.length) {
              report({
                message: `${waveNames} unavailable — racing backup direct servers…`,
                pct: 62,
              })
            }
          }
        } catch (e) {
          console.warn('Direct stream fetch failed:', e)
        }
      }

      if (cancelled) return

      if (streams.length > 0 && resolvedDirectServer) {
        if (kind === 'tv') {
          stickySeriesServerRef.current = resolvedDirectServer
        }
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

        const LANG_ALIASES = {
          en: ['en', 'eng', 'english'],
          hi: ['hi', 'hin', 'hindi'],
          es: ['es', 'spa', 'spanish'],
          fr: ['fr', 'fra', 'fre', 'french'],
          de: ['de', 'deu', 'ger', 'german'],
          it: ['it', 'ita', 'italian'],
          pt: ['pt', 'por', 'portuguese'],
          ar: ['ar', 'ara', 'arabic'],
          ja: ['ja', 'jpn', 'japanese'],
          ko: ['ko', 'kor', 'korean'],
        }
        const trackMatchesLang = (s, target) => {
          const t = String(target || '').trim().toLowerCase()
          if (!t) return false
          const code = String(s?.language || '').toLowerCase()
          const name = String(s?.languageName || s?.name || '').toLowerCase()
          const aliases = LANG_ALIASES[t] || [t]
          return aliases.some((a) => code === a || name.includes(a))
        }
        const isEnglishTrack = (s) => trackMatchesLang(s, 'en')
        const isJapaneseTrack = (s) => trackMatchesLang(s, 'ja')

        let savedLangPref = ''
        try {
          savedLangPref = String(localStorage.getItem('4movie.subtitles.lang') || '').trim().toLowerCase()
        } catch {}

        let primary = normalized[0]
        const prefLang = preferredLangRef.current || savedLangPref
        if (prefLang) {
          const langPool = normalized.filter((s) => trackMatchesLang(s, prefLang))
          if (langPool.length > 0) {
            if (resolvedDirectServer === 'hubcloud') {
              primary = langPool.find((s) => s.quality === '4K' || (s.name && s.name.includes('4K'))) || langPool[0]
            } else if (resolvedDirectServer === 'venus' || prefQ === '1080p') {
              primary = langPool.find((s) => s.quality === '1080p' || (s.name && s.name.includes('1080p'))) || langPool[0]
            } else {
              primary = langPool[0]
            }
          } else {
            primary = normalized.find(isEnglishTrack) || normalized.find(isJapaneseTrack) || normalized[0]
          }
        } else {
          // Always prefer English as the primary audio track, falling back to Japanese before regional dubs.
          const englishPool = normalized.filter(isEnglishTrack)
          const candidatePool = englishPool.length > 0
            ? englishPool
            : normalized.filter(isJapaneseTrack).length > 0
              ? normalized.filter(isJapaneseTrack)
              : normalized

          if (resolvedDirectServer === 'hubcloud') {
            primary = candidatePool.find((s) => s.quality === '4K' || (s.name && s.name.includes('4K'))) || candidatePool[0]
          } else if (resolvedDirectServer === 'venus' || prefQ === '1080p') {
            primary = candidatePool.find((s) => s.quality === '1080p' || (s.name && s.name.includes('1080p'))) || candidatePool[0]
          } else {
            primary = candidatePool[0]
          }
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
    // Only auto-hide if no dropdown is currently open AND not paused!
    if (!forceStay && !serverMenuOpen && !modeMenuOpen && !audioMenuOpen && !isPlayerPaused) {
      chromeTimerRef.current = setTimeout(() => {
        setChrome(false)
      }, 4000)
    }
  }, [serverMenuOpen, modeMenuOpen, audioMenuOpen, isPlayerPaused])

  // Synchronize chrome visibility when menus open or close, or playback pauses
  useEffect(() => {
    if (serverMenuOpen || modeMenuOpen || audioMenuOpen || isPlayerPaused) {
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
  }, [serverMenuOpen, modeMenuOpen, audioMenuOpen, isPlayerPaused, chrome])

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
  }, [onClose, serverMenuOpen, modeMenuOpen, audioMenuOpen, hasEpisodes, showAutoNext, resolvedNext, handlePlayNextNow, showSkipIntro, showSkipRecap, showSkipPreview, showSkipCredits, handleSkipIntro, handleSkipRecap, handleSkipPreview, handleSkipCredits])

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

  const onControlsChangeRef = useRef(onControlsChange)
  onControlsChangeRef.current = onControlsChange
  useEffect(() => {
    if (!onControlsChangeRef.current) return
    const audioMenuTracks = getDistinctAudioTracks(availableTracks, selectedTrack)
    onControlsChangeRef.current({
      isDirectMode,
      server,
      directLabel: getDirectServerName(server),
      embedLabel: currentEmbedServer?.name || 'Embeds',
      directServers: visibleDirectServers.map((s) => ({
        ...s,
        health: getSourceHealth(s.id),
      })),
      embedServers: sortServersByHealth(EMBED_SERVERS).map((s) => ({
        ...s,
        health: getSourceHealth(s.id),
      })),
      tracks: audioMenuTracks,
      selectedTrack,
      onPickServer: pickServer,
      onSelectTrack: handleSelectTrack,
    })
  }, [isDirectMode, server, availableTracks, selectedTrack, currentEmbedServer?.name, visibleDirectServers])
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
      className={`watchPlayer ${chrome || serverMenuOpen || modeMenuOpen || audioMenuOpen ? 'is-chrome' : ''}`}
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
            directServers={visibleDirectServers}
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
