'use client'
import { useEffect, useRef, useState, useCallback } from 'react'
import { createPortal } from 'react-dom'
import Artplayer from 'artplayer'
import Hls from 'hls.js'
import { getDistinctAudioTracks } from '../lib/audioTracks'
import { ISO639_LANG_MAP as ISO639_MAP, selectAudioTrackInTs, unwrapFakeImageTs } from '../lib/tsAudioSelect'
import { stripSubtitleAds } from '../lib/subtitleClean'
import PlayerSettingsPopover from './PlayerSettingsPopover'

function HlsCtor() {
  if (typeof Hls?.isSupported === 'function') return Hls
  if (typeof Hls?.default?.isSupported === 'function') return Hls.default
  return null
}

const DIRECT_ONLY_PROXY_RE = /hitv|devcorp|onetouch|akm-cdn|hakunaymatata|netmirror|bcdnxw|stellarconductornexus|hscow\.com|fcxmb\.com|planetaryodyssey|flixcloud|aoneroom|xin-cdn|vidrock|imgcdn|workers\.dev/i
const SAME_ORIGIN_ONLY_PROXY_RE = /bakayaro|nexabloom|crystaldrift|mysubsplay/i
const EDGE_API_ONLY_PROXY_RE = /r2\.dev/i

function isDirectOnlyProxyUrl(u) {
  return typeof u === 'string' && DIRECT_ONLY_PROXY_RE.test(u)
}

function isSameOriginOnlyProxyUrl(u) {
  return typeof u === 'string' && SAME_ORIGIN_ONLY_PROXY_RE.test(u)
}

function isEdgeApiOnlyProxyUrl(u) {
  return typeof u === 'string' && EDGE_API_ONLY_PROXY_RE.test(u)
}

function srtToVtt(raw) {
  let text = String(raw || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim()
  if (!text) return ''
  if (text.startsWith('WEBVTT')) return stripSubtitleAds(text)
  text = text.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2')
  text = text.replace(/(\d{2}:\d{2}),(\d{3})/g, '00:$1.$2')
  return stripSubtitleAds(`WEBVTT\n\n${text}\n`)
}

function normalizeSubUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return rawUrl
  // dl.opensubtitles.org blocks datacenter/edge IPs with 401/403; Stremio mirrors the same file IDs over CORS-friendly Cloudflare CDN.
  const osMatch = rawUrl.match(/^https?:\/\/dl\.opensubtitles\.org\/.*\/file\/(\d+)/i)
  if (osMatch?.[1]) {
    return `https://subs5.strem.io/en/download/subencoding-stremio-utf8/src-api/file/${osMatch[1]}`
  }
  return rawUrl
}

async function loadSub(url) {
  if (!url || url.startsWith('blob:') || url.startsWith('data:')) return url
  const effectiveUrl = normalizeSubUrl(url)
  try {
    let r = null
    if (!effectiveUrl.includes('/api/subtitles?')) {
      try {
        r = await fetch(`/api/subtitles?url=${encodeURIComponent(effectiveUrl)}`, {
          signal: AbortSignal.timeout(5000),
        })
      } catch {}
    }
    if (!r || !r.ok) {
      try {
        r = await fetch(effectiveUrl, { signal: AbortSignal.timeout(3500) })
      } catch {}
    }
    if ((!r || !r.ok) && effectiveUrl !== url) {
      try {
        r = await fetch(url, { signal: AbortSignal.timeout(3500) })
      } catch {}
    }
    if (!r || !r.ok) {
      const proxyUrl = `/api/hls-proxy?url=${encodeURIComponent(effectiveUrl)}`
      r = await fetch(proxyUrl, { signal: AbortSignal.timeout(5000) })
    }
    if (r && r.ok) {
      const text = await r.text()
      const vtt = srtToVtt(text)
      if (vtt) {
        return URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }))
      }
    }
  } catch {
    /* fallback to original url */
  }
  return effectiveUrl
}

const LANG_NAME = {
  en: 'English', es: 'Spanish', fr: 'French', de: 'German', it: 'Italian',
  pt: 'Portuguese', ar: 'Arabic', tr: 'Turkish', ru: 'Russian', ja: 'Japanese',
  ko: 'Korean', zh: 'Chinese', cs: 'Czech', nl: 'Dutch', pl: 'Polish',
  hu: 'Hungarian', ro: 'Romanian', el: 'Greek', hr: 'Croatian', sr: 'Serbian',
  sl: 'Slovenian', sv: 'Swedish', no: 'Norwegian', da: 'Danish', fi: 'Finnish',
  is: 'Icelandic', he: 'Hebrew', fa: 'Persian', hi: 'Hindi', ta: 'Tamil',
  th: 'Thai', vi: 'Vietnamese', id: 'Indonesian', ms: 'Malay', uk: 'Ukrainian',
  bg: 'Bulgarian', sq: 'Albanian', mk: 'Macedonian', ka: 'Georgian',
  hy: 'Armenian', eu: 'Basque', ca: 'Catalan', gl: 'Galician', sk: 'Slovak',
  lt: 'Lithuanian', lv: 'Latvian', et: 'Estonian',
}

function trackLabel(s, i) {
  if (s.language && s.language.length > 2 && s.language.toLowerCase() !== 'unknown' && s.language.toLowerCase() !== 'und') {
    return s.language
  }
  if (s.label && s.label.length > 2 && s.label !== s.lang) {
    return s.label
  }
  const code = String(s.lang || '').toLowerCase()
  const named = LANG_NAME[code]
  if (named) return named
  return s.label || s.language || s.lang || `Caption ${i + 1}`
}

function formatSecs(secs) {
  if (!secs || !isFinite(secs) || secs < 0) return '0:00'
  const total = Math.floor(secs)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) {
    return `${h}:${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`
  }
  return `${m}:${s < 10 ? '0' : ''}${s}`
}

export default function StreamPlayer({
  url,
  title,
  mainTitle,
  year,
  vote,
  runtime,
  episodeLabel,
  onPauseChange,
  subtitles = [],
  tracks = [],
  currentTrack,
  onSelectTrack,
  servers = [],
  directServers,
  currentServer,
  onSelectServer,
  initialTime = 0,
  next,
  onNext,
  onEnded,
  onTime,
  onError,
  onActivity,
  playerRef,
  showSkipIntro = false,
  onSkipIntro,
  showSkipRecap = false,
  onSkipRecap,
  showSkipPreview = false,
  onSkipPreview,
  showSkipCredits = false,
  onSkipCredits,
  introData,
}) {
  const el = useRef(null)
  const containerRef = useRef(null)
  const artRef = useRef(null)
  const lastTimeRef = useRef(initialTime || 0)
  const lastTitleRef = useRef(title)
  const uploadedSubsRef = useRef([])
  const asyncSubsHandlerRef = useRef(null)
  const currentTrackRef = useRef(currentTrack)
  useEffect(() => {
    currentTrackRef.current = currentTrack
  }, [currentTrack])

  // Clear any legacy brightness overrides from localStorage
  useEffect(() => {
    try {
      localStorage.removeItem('4movie.brightness')
    } catch {}
  }, [])

  // Paused Screen Overlay State
  const [isPaused, setIsPaused] = useState(false)
  const [artPlayerEl, setArtPlayerEl] = useState(null)
  const [videoTime, setVideoTime] = useState(initialTime || 0)
  const [videoDuration, setVideoDuration] = useState(0)

  // P1 Settings Popover State (7movies reference)
  const [p1Open, setP1Open] = useState(false)
  const [p1View, setP1View] = useState('main')
  const [p1OpenedFromCC, setP1OpenedFromCC] = useState(false)
  const [mobileDockSlot, setMobileDockSlot] = useState(null)
  const [isFullscreenNow, setIsFullscreenNow] = useState(false)

  useEffect(() => {
    const syncDock = () => {
      const inFullWindow = Boolean(document.querySelector('.Player.is-open.is-full-window'))
      const inNativeFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement)
      setIsFullscreenNow(inNativeFs || inFullWindow)
      const slot = document.getElementById('theater-mobile-settings-slot')
      setMobileDockSlot(window.innerWidth <= 960 && slot ? slot : null)
    }
    syncDock()
    window.addEventListener('resize', syncDock)
    document.addEventListener('fullscreenchange', syncDock)
    document.addEventListener('webkitfullscreenchange', syncDock)
    const playerEl = document.querySelector('.Player')
    let mo = null
    if (playerEl && typeof MutationObserver !== 'undefined') {
      mo = new MutationObserver(syncDock)
      mo.observe(playerEl, { attributes: true, attributeFilter: ['class'] })
    }
    return () => {
      window.removeEventListener('resize', syncDock)
      document.removeEventListener('fullscreenchange', syncDock)
      document.removeEventListener('webkitfullscreenchange', syncDock)
      if (mo) mo.disconnect()
    }
  }, [p1Open])
  const [p1Speed, setP1Speed] = useState(1)
  const [p1Picture, setP1Picture] = useState(() => {
    if (typeof window === 'undefined') return 'default'
    try {
      const saved = localStorage.getItem('streak.aspectRatio')
      return saved === 'cover' || saved === 'fill' ? saved : 'default'
    } catch { return 'default' }
  })
  const [p1SkipBy, setP1SkipBy] = useState(() => {
    if (typeof window === 'undefined') return 10
    try {
      const saved = Number(localStorage.getItem('4movie.skipBy'))
      return [5, 10, 15, 30].includes(saved) ? saved : 10
    } catch { return 10 }
  })
  const p1SkipByRef = useRef(p1SkipBy)
  useEffect(() => { p1SkipByRef.current = p1SkipBy }, [p1SkipBy])
  const [p1SleepMinutes, setP1SleepMinutes] = useState(0)
  const [p1SleepRemaining, setP1SleepRemaining] = useState(0)
  const [p1ShowSubs, setP1ShowSubs] = useState(true)
  const [p1ActiveSubUrl, setP1ActiveSubUrl] = useState('')
  const [p1SubDelay, setP1SubDelay] = useState(0)
  const [p1SubSize, setP1SubSize] = useState(() => {
    if (typeof window === 'undefined') return 'm'
    try {
      const s = localStorage.getItem('4movie.subSize')
      return ['s', 'm', 'l', 'xl'].includes(s) ? s : 'm'
    } catch { return 'm' }
  })
  const [p1SubBg, setP1SubBg] = useState(() => {
    if (typeof window === 'undefined') return 'none'
    try {
      const b = localStorage.getItem('4movie.subBg')
      return ['none', 'soft', 'box'].includes(b) ? b : 'none'
    } catch { return 'none' }
  })
  const [p1SubColor, setP1SubColor] = useState(() => {
    if (typeof window === 'undefined') return 'white'
    try {
      const c = localStorage.getItem('4movie.subColor')
      return ['white', 'yellow', 'cyan'].includes(c) ? c : 'white'
    } catch { return 'white' }
  })
  const [p1Quality, setP1Quality] = useState(() => {
    if (typeof window === 'undefined') return 'Auto'
    try { return localStorage.getItem('streak_preferred_quality') || 'Auto' } catch { return 'Auto' }
  })
  const [p1HlsLevels, setP1HlsLevels] = useState([])
  const applyQualityRef = useRef(null)
  const p1UploadRef = useRef(null)
  const p1OpenRef = useRef(false)
  const p1ViewRef = useRef('main')
  useEffect(() => { p1OpenRef.current = p1Open }, [p1Open])
  useEffect(() => { p1ViewRef.current = p1View }, [p1View])

  const refreshHlsLevels = useCallback(() => {
    const raw = artRef.current?.hls?.levels || []
    const byHeight = new Map()
    raw.forEach((lvl, idx) => {
      const h = Number(lvl?.height || 0)
      const key = h > 0 ? String(h) : `idx-${idx}`
      if (!byHeight.has(key) || (lvl?.bitrate || 0) > (byHeight.get(key).bitrate || 0)) {
        byHeight.set(key, {
          id: `hls:${idx}`,
          idx,
          height: h,
          bitrate: lvl?.bitrate || 0,
          label: h > 0 ? `${h}p` : `Level ${idx + 1}`,
        })
      }
    })
    const sorted = Array.from(byHeight.values()).sort((a, b) => b.height - a.height)
    setP1HlsLevels(sorted)
  }, [])

  // Intercept Artplayer gear & CC buttons cleanly (works in normal + fullscreen)
  useEffect(() => {
    const root = artPlayerEl || containerRef.current
    if (!root) return
    const onCaptureClick = (e) => {
      const gearBtn = e.target?.closest?.('.art-control-setting')
      const ccBtn = e.target?.closest?.('.art-control-cc')
      if (!gearBtn && !ccBtn) return
      e.preventDefault()
      e.stopPropagation()
      e.stopImmediatePropagation?.()
      refreshHlsLevels()
      if (ccBtn) {
        if (p1OpenRef.current && p1ViewRef.current === 'subtitles') {
          setP1Open(false)
        } else {
          setP1OpenedFromCC(true)
          setP1View('subtitles')
          setP1Open(true)
        }
      } else {
        if (p1OpenRef.current && p1ViewRef.current === 'main') {
          setP1Open(false)
        } else {
          setP1OpenedFromCC(false)
          setP1View('main')
          setP1Open(true)
        }
      }
    }
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && p1OpenRef.current) {
        setP1Open(false)
      }
    }
    root.addEventListener('click', onCaptureClick, true)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      root.removeEventListener('click', onCaptureClick, true)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [artPlayerEl, refreshHlsLevels])

  // Lock control bar visible while P1 menu is open
  useEffect(() => {
    const target = artPlayerEl
    const art = artRef.current
    if (!target) return
    if (p1Open) {
      target.classList.add('p1-menu-open')
      if (art?.controls) {
        try { art.controls.show = true } catch {}
      }
    } else {
      target.classList.remove('p1-menu-open')
    }
    return () => {
      target.classList.remove('p1-menu-open')
    }
  }, [p1Open, artPlayerEl])

  // Sync active subtitle default when subtitles arrive
  useEffect(() => {
    if (!p1ActiveSubUrl && subtitles?.length) {
      const eng = subtitles.find((t) => /en/i.test(t.lang || t.label)) || subtitles[0]
      if (eng?.url) setP1ActiveSubUrl(eng.url)
    }
  }, [subtitles, p1ActiveSubUrl])

  // Apply playback speed to live video
  useEffect(() => {
    const art = artRef.current
    if (!art?.video) return
    try { art.playbackRate = p1Speed } catch {}
    try { art.video.playbackRate = p1Speed } catch {}
  }, [p1Speed, artPlayerEl])

  // Apply picture fit using Artplayer's data-video-fit attribute (beats globals.css !important rules)
  useEffect(() => {
    const target = artPlayerEl
    const art = artRef.current
    if (!target) return
    if (p1Picture === 'cover' || p1Picture === 'fill') {
      if (art && art.aspectRatio !== 'default') {
        try { art.aspectRatio = 'default' } catch {}
      }
      target.dataset.videoFit = p1Picture
    } else {
      delete target.dataset.videoFit
      if (art && art.aspectRatio !== 'default') {
        try { art.aspectRatio = 'default' } catch {}
      }
    }
    try { localStorage.setItem('streak.aspectRatio', p1Picture) } catch {}
  }, [p1Picture, artPlayerEl])

  // Apply subtitle style attributes directly on artPlayerEl (works in Fullscreen!)
  useEffect(() => {
    const target = artPlayerEl
    if (!target) return
    target.dataset.subSize = p1SubSize
    target.dataset.subBg = p1SubBg
    target.dataset.subColor = p1SubColor
    try {
      localStorage.setItem('4movie.subSize', p1SubSize)
      localStorage.setItem('4movie.subBg', p1SubBg)
      localStorage.setItem('4movie.subColor', p1SubColor)
    } catch {}
  }, [p1SubSize, p1SubBg, p1SubColor, artPlayerEl])

  // Apply subtitle offset
  useEffect(() => {
    const art = artRef.current
    if (!art) return
    try { art.subtitleOffset = p1SubDelay } catch {}
  }, [p1SubDelay, artPlayerEl])

  // Sleep timer countdown
  useEffect(() => {
    if (p1SleepMinutes <= 0) {
      setP1SleepRemaining(0)
      return
    }
    setP1SleepRemaining(p1SleepMinutes * 60)
    const timer = setInterval(() => {
      setP1SleepRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(timer)
          setP1SleepMinutes(0)
          try { artRef.current?.pause?.() } catch {}
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [p1SleepMinutes])

  // 4K MKV External App Notice State (MOON only)
  const [mkvAppNotice, setMkvAppNotice] = useState(false)
  const targetStreamUrl = currentTrack?.rawUrl || currentTrack?.url || url || ''
  const isVenus = currentServer === 'venus' || currentTrack?.server === 'VENUS'
  const is4KStream =
    !isVenus &&
    (currentServer === 'hubcloud' ||
      currentTrack?.server === 'MOON' ||
      currentTrack?.quality === '4K' ||
      (currentTrack?.name && (currentTrack.name.includes('4K') || currentTrack.name.includes('2160p'))) ||
      currentTrack?.type === 'fmp4' ||
      currentTrack?.format === 'fmp4' ||
      Boolean(url?.includes?.('/stream?')))

  // Mobile Volume State & Persistence (range: 0 to 1.0, default: 1.0)
  const initialVolume = (() => {
    if (typeof window === 'undefined') return 1.0
    try {
      const v = localStorage.getItem('4movie.volume')
      if (v !== null) {
        const parsed = parseFloat(v)
        if (!isNaN(parsed) && parsed >= 0 && parsed <= 1.0) return parsed
      }
    } catch {}
    return 1.0
  })()
  const volumeRef = useRef(initialVolume)

  // Mobile Double-tap 10s Seek Ripple State
  const [seekRipple, setSeekRipple] = useState({ visible: false, side: 'left', text: '' })
  const seekRippleTimerRef = useRef(null)
  const lastTapRef = useRef(null)
  const wasSwipingRef = useRef(false)
  const suppressClickUntilRef = useRef(0)
  const preTapPausedRef = useRef(false)
  const seekComboRef = useRef({ side: null, total: 0, timer: null })

  // YouTube-style Precision Fine-Scrubbing HUD State
  const [scrubHud, setScrubHud] = useState({
    active: false,
    fine: false,
    time: 0,
    delta: 0,
    pct: 0,
    offsetPx: 0,
  })

  const triggerSeekRipple = useCallback((side, text) => {
    if (seekRippleTimerRef.current) clearTimeout(seekRippleTimerRef.current)
    setSeekRipple({ visible: true, side, text })
    seekRippleTimerRef.current = setTimeout(() => {
      setSeekRipple((prev) => ({ ...prev, visible: false }))
      seekRippleTimerRef.current = null
    }, 700)
  }, [])

  // If title changes (new movie/episode), reset playback position
  if (lastTitleRef.current !== title) {
    lastTitleRef.current = title
    lastTimeRef.current = initialTime || 0
  }

  useEffect(() => {
    if (!el.current || !url) return
    setIsPaused(false)
    onPauseChange?.(false)
    const Ctor = HlsCtor()
    let hls = null
    let art = null
    let dead = false
    let mseAbort = null
    let hasStartedPlayback = false
    let unmuteHandler = null
    const blobs = []

    const getArt = () => art || artRef.current
    const removeUnmuteListeners = () => {
      if (!unmuteHandler) return
      window.removeEventListener('touchend', unmuteHandler, true)
      window.removeEventListener('click', unmuteHandler, true)
      window.removeEventListener('keydown', unmuteHandler, true)
      unmuteHandler = null
    }
    const attemptAutoplay = () => {
      if (dead || hasStartedPlayback) return
      const inst = getArt()
      const v = inst?.video
      if (!inst || !v || !v.paused) return
      try {
        v.playsInline = true
        v.setAttribute('playsinline', '')
        v.setAttribute('webkit-playsinline', '')
      } catch {}
      inst.play().then(() => {
        if (!dead) {
          setIsPaused(false)
          onPauseChange?.(false)
        }
      }).catch(() => {
        if (dead || !v) return
        v.muted = true
        inst.play().then(() => {
          if (dead) return
          setIsPaused(false)
          onPauseChange?.(false)
          if (!unmuteHandler) {
            unmuteHandler = () => {
              if (!dead && inst?.video) {
                inst.video.muted = false
                inst.video.removeAttribute('muted')
                inst.volume = volumeRef.current || 1.0
                if (inst.video.paused) inst.play().catch(() => {})
              }
              removeUnmuteListeners()
            }
            window.addEventListener('touchend', unmuteHandler, true)
            window.addEventListener('click', unmuteHandler, true)
            window.addEventListener('keydown', unmuteHandler, true)
          }
        }).catch(() => {})
      })
    }

    const decodedTarget = (() => {
      try {
        const u = new URL(url, window.location.origin)
        return (u.searchParams.get('url') || url).toLowerCase()
      } catch {
        return String(url).toLowerCase()
      }
    })()

    const isHlsTrack =
      currentTrack?.type === 'hls' ||
      currentTrack?.format === 'hls' ||
      /\.m3u8(\?|$)/i.test(url)

    const is4KStream =
      !isHlsTrack && (
        currentTrack?.quality === '4K' ||
        (currentTrack?.name && (currentTrack.name.includes('4K') || currentTrack.name.includes('2160p'))) ||
        currentTrack?.type === 'fmp4' ||
        currentTrack?.format === 'fmp4' ||
        url.includes('/stream?')
      )

    const transmuxerBase =
      typeof window !== 'undefined' && window.location.hostname.endsWith('4movie.sbs')
        ? 'https://4k.4movie.sbs'
        : 'https://4k.4movie.in'
    const propDurationSec = (runtime && Number(runtime) > 0) ? Math.round(Number(runtime) * 60) : 0
    const resolvedPlayUrl = (() => {
      if (!is4KStream) return url
      if (url.includes('/stream?url=')) return url
      let direct = currentTrack?.rawUrl || decodedTarget || url
      if (direct.includes('/api/hls-proxy?url=')) {
        try {
          const u = new URL(direct, typeof window !== 'undefined' ? window.location.origin : 'https://4movie.in')
          direct = u.searchParams.get('url') || direct
        } catch {}
      }
      const durParam = propDurationSec > 0 ? `&duration=${propDurationSec}` : ''
      return `${transmuxerBase}/stream?url=${encodeURIComponent(direct)}${durParam}`
    })()

    const isDirectVideoFile =
      is4KStream ||
      currentTrack?.type === 'video' ||
      currentTrack?.format === 'video' ||
      /\.(mp4|mkv|webm)(\?|$)/i.test(decodedTarget)
    const isHls = !isDirectVideoFile && (/\.m3u8(\?|$)/i.test(url) || url.includes('m3u8') || url.includes('/hls-proxy'))
    // VENUS and regular servers are treated strictly as regular streaming (no external player overlay)
    setMkvAppNotice(false)
    let rawSubs = (subtitles || []).filter((s) => s?.url && !/\.zip(\?|$)/i.test(s.url))
    let englishSub = rawSubs.find((t) => /en/i.test(t.lang || t.label)) || rawSubs[0]

    if (typeof Artplayer !== 'undefined') {
      Artplayer.SETTING_WIDTH = 280
      Artplayer.SETTING_ITEM_WIDTH = 280
      Artplayer.SETTING_ITEM_HEIGHT = 40
    }

    const settingsList = []

    // In-Player Server Selector
    if (servers.length > 1) {
      const curServerObj = servers.find((s) => s.id === currentServer) || servers[0]
      settingsList.push({
        name: 'server',
        width: 280,
        html: 'Server',
        tooltip: curServerObj?.name || 'Server',
        selector: servers.map((s) => ({
          html: s.name,
          id: s.id,
          default: s.id === currentServer,
        })),
        onSelect(item) {
          onSelectServer?.(item.id)
          return item.html
        },
      })
    }

    // In-Player Audio Language Selector (only shown when >1 distinct language exists)
    const distinctAudioTracks = getDistinctAudioTracks(tracks, currentTrack)
    if (distinctAudioTracks.length > 1) {
      settingsList.push({
        name: 'audio',
        width: 280,
        html: 'Audio',
        tooltip: currentTrack?.languageName || currentTrack?.name || 'Original',
        selector: distinctAudioTracks.map((t, idx) => ({
          html: t.languageName || t.name,
          trackId: t.id || `${t.language}_${idx}`,
          url: t.url,
          track: t,
          default: currentTrack
            ? (currentTrack.id && t.id ? currentTrack.id === t.id : (currentTrack.languageName && t.languageName ? currentTrack.languageName === t.languageName : currentTrack.url === t.url))
            : t.url === url,
        })),
        onSelect(item) {
          const found = item.track || distinctAudioTracks.find((t, idx) => (t.id || `${t.language}_${idx}`) === item.trackId) || distinctAudioTracks.find((t) => t.url === item.url)
          if (found) onSelectTrack?.(found)
          return item.html
        },
      })
    }

    // In-Player Subtitles & External Subtitle Upload System
    const activeCustomSub = uploadedSubsRef.current?.[0]
    let activeSubTooltip = activeCustomSub ? activeCustomSub.name : (englishSub ? (englishSub.label || 'English') : 'Off')
    let currentSelectedSubUrl = activeCustomSub ? activeCustomSub.url : (englishSub?.url || '')
    let selectedRawSubUrl = activeCustomSub ? activeCustomSub.url : (englishSub?.url || '')
    let userSelectedOff = false

    const subFileInput = typeof document !== 'undefined' ? document.createElement('input') : null
    if (subFileInput) {
      subFileInput.type = 'file'
      subFileInput.accept = '.srt,.vtt,.ass,.sub,.txt'
      subFileInput.style.display = 'none'
      if (el.current) el.current.appendChild(subFileInput)
    }

    const triggerSubUpload = () => {
      if (subFileInput) {
        subFileInput.value = ''
        subFileInput.click()
      }
    }

    const processSubtitleFile = async (file) => {
      if (!file) return
      try {
        let text = await file.text()
        if (text.includes('\uFFFD')) {
          try {
            const buf = await file.arrayBuffer()
            const dec = new TextDecoder('windows-1252')
            const decText = dec.decode(buf)
            if (!decText.includes('\uFFFD')) text = decText
          } catch {}
        }
        if (!text || !text.trim()) {
          if (art) art.notice.show = 'Subtitle file is empty'
          return
        }

        const vtt = srtToVtt(text)
        const blob = new Blob([vtt], { type: 'text/vtt' })
        const blobUrl = URL.createObjectURL(blob)
        blobs.push(blobUrl)

        const rawName = file.name || 'External Subtitle'
        const baseName = rawName.replace(/\.[^/.]+$/, '')
        const shortName = baseName.length > 20 ? `${baseName.slice(0, 18)}…` : baseName

        if (art) {
          await art.subtitle.switch(blobUrl, { name: shortName, type: 'vtt' })
          art.subtitle.show = true
          art.notice.show = `Subtitle Loaded: ${shortName}`
        }

        activeSubTooltip = shortName
        currentSelectedSubUrl = blobUrl
        selectedRawSubUrl = blobUrl
        userSelectedOff = false

        const newCustom = {
          name: shortName,
          html: `<span style="display:inline-flex;align-items:center;gap:6px;"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>${shortName} (Uploaded)</span>`,
          url: blobUrl,
          rawUrl: blobUrl,
        }

        uploadedSubsRef.current = [newCustom, ...(uploadedSubsRef.current || []).filter((c) => c.name !== shortName)]
        updateSubtitlesSetting(blobUrl)
      } catch (err) {
        console.error('[StreamPlayer] Subtitle upload error:', err)
        if (art) art.notice.show = 'Error parsing subtitle file'
      }
    }

    if (subFileInput) {
      subFileInput.addEventListener('change', (e) => {
        const file = e.target.files?.[0]
        if (file) processSubtitleFile(file)
      })
    }

    const uploadOptionItem = {
      html: '<span style="display:inline-flex;align-items:center;gap:8px;color:#38bdf8;font-weight:600;"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>Upload Subtitle (.srt, .vtt)</span>',
      isUpload: true,
    }

    const buildSubSelector = (selectedUrl) => {
      const customs = uploadedSubsRef.current || []
      const labelCounts = {}
      return [
        {
          html: 'Off',
          url: '',
          default: selectedUrl === '' || (!selectedUrl && !englishSub && !customs.length),
        },
        uploadOptionItem,
        ...customs.map((c) => ({
          html: c.html,
          title: c.name,
          url: c.url,
          rawUrl: c.url,
          default: c.url === selectedUrl,
        })),
        ...rawSubs.map((t, idx) => {
          let lbl = trackLabel(t, idx)
          labelCounts[lbl] = (labelCounts[lbl] || 0) + 1
          if (labelCounts[lbl] > 1) {
            lbl = `${lbl} (${labelCounts[lbl]})`
          }
          return {
            html: lbl,
            title: lbl,
            rawUrl: t.url,
            url: t.url,
            default: !selectedUrl && !customs.length ? t === englishSub : (t.url === selectedUrl || (selectedRawSubUrl && t.url === selectedRawSubUrl)),
          }
        }),
      ]
    }

    const subSetting = {
      name: 'subtitles',
      width: 280,
      html: 'Subtitles',
      tooltip: activeSubTooltip,
      selector: buildSubSelector(currentSelectedSubUrl),
      async onSelect(item) {
        if (item.isUpload) {
          triggerSubUpload()
          return activeSubTooltip
        }
        if (!item.url && !item.rawUrl) {
          if (art) art.subtitle.show = false
          currentSelectedSubUrl = ''
          selectedRawSubUrl = ''
          userSelectedOff = true
          activeSubTooltip = 'Off'
          return 'Off'
        }
        userSelectedOff = false
        selectedRawSubUrl = item.rawUrl || item.url
        if (art) {
          art.subtitle.show = true
          let subUrl = item.url
          if (!subUrl || (!subUrl.startsWith('blob:') && !subUrl.startsWith('data:'))) {
            art.notice.show = 'Loading subtitle…'
            subUrl = await loadSub(item.rawUrl || item.url)
            if (subUrl && subUrl.startsWith('blob:')) blobs.push(subUrl)
            item.url = subUrl
          }
          await art.subtitle.switch(subUrl, { name: item.title || (typeof item.html === 'string' && !item.html.includes('<') ? item.html : 'Subtitle'), type: 'vtt' })
        }
        currentSelectedSubUrl = item.url
        activeSubTooltip = item.title || (typeof item.html === 'string' && !item.html.includes('<') ? item.html : 'Subtitles')
        return activeSubTooltip
      },
    }

    const updateSubtitlesSetting = (selectedUrl) => {
      subSetting.tooltip = activeSubTooltip
      subSetting.selector = buildSubSelector(selectedUrl)
      if (art?.setting) {
        art.setting.update(subSetting)
      }
    }

    settingsList.push(subSetting)

    // Direct Upload Subtitle action in main Settings menu
    settingsList.push({
      name: 'upload_subtitle_direct',
      width: 280,
      html: 'Upload Subtitle',
      tooltip: 'Choose .srt/.vtt',
      icon: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
      onClick() {
        triggerSubUpload()
        return 'Choose .srt/.vtt'
      },
    })

    // In-Player Auto-Skip Options (Organized in Clean Submenu for Minimal Symmetry)
    const autoSkipIntro = (() => {
      try { return localStorage.getItem('4movie.auto_skip_intro') === 'true' } catch { return false }
    })()
    const autoSkipRecap = (() => {
      try { return localStorage.getItem('4movie.auto_skip_recap') === 'true' } catch { return false }
    })()
    const autoSkipPreview = (() => {
      try { return localStorage.getItem('4movie.auto_skip_preview') === 'true' } catch { return false }
    })()
    const autoPlayNext = (() => {
      try {
        const ap = localStorage.getItem('4movie.autoplay')
        if (ap !== null) return ap === 'true'
      } catch {}
      return true
    })()

    const isSeries = Boolean(episodeLabel || next)
    const autoSkipItems = [
      {
        name: 'skip-intro',
        html: 'Skip Intro',
        tooltip: autoSkipIntro ? 'ON' : 'OFF',
        switch: autoSkipIntro,
        onSwitch(item) {
          const nextVal = !item.switch
          item.tooltip = nextVal ? 'ON' : 'OFF'
          try { localStorage.setItem('4movie.auto_skip_intro', String(nextVal)) } catch {}
          return nextVal
        },
      },
    ]

    if (isSeries) {
      autoSkipItems.push(
        {
          name: 'skip-recap',
          html: 'Skip Recap',
          tooltip: autoSkipRecap ? 'ON' : 'OFF',
          switch: autoSkipRecap,
          onSwitch(item) {
            const nextVal = !item.switch
            item.tooltip = nextVal ? 'ON' : 'OFF'
            try { localStorage.setItem('4movie.auto_skip_recap', String(nextVal)) } catch {}
            return nextVal
          },
        },
        {
          name: 'skip-preview',
          html: 'Skip Preview',
          tooltip: autoSkipPreview ? 'ON' : 'OFF',
          switch: autoSkipPreview,
          onSwitch(item) {
            const nextVal = !item.switch
            item.tooltip = nextVal ? 'ON' : 'OFF'
            try { localStorage.setItem('4movie.auto_skip_preview', String(nextVal)) } catch {}
            return nextVal
          },
        },
        {
          name: 'autoplay-next',
          html: 'Auto-Play Next',
          tooltip: autoPlayNext ? 'ON' : 'OFF',
          switch: autoPlayNext,
          onSwitch(item) {
            const nextVal = !item.switch
            item.tooltip = nextVal ? 'ON' : 'OFF'
            try { localStorage.setItem('4movie.autoplay', String(nextVal)) } catch {}
            return nextVal
          },
        }
      )
    }

    settingsList.push({
      name: 'auto-skip-group',
      width: 280,
      html: 'Auto-Skip',
      tooltip: autoSkipIntro ? 'ON' : 'OFF',
      selector: autoSkipItems,
    })

    // In-Player Quality Selector (Adjustable: Auto, 1080p, 720p, 480p, 360p, 240p; 4K (2160p) only on MOON)
    const isMoonServer =
      currentServer === 'hubcloud' ||
      Boolean(currentTrack?.server && String(currentTrack.server).toUpperCase().includes('MOON'))

    const normalizePrefForServer = (val) => {
      if (!val) return 'Auto'
      if (!isMoonServer && /4k|2160/i.test(val)) return 'Auto'
      return val
    }

    let initialPrefQuality = 'Auto'
    try {
      initialPrefQuality = normalizePrefForServer(localStorage.getItem('streak_preferred_quality') || 'Auto')
    } catch {}

    const standardQualityTiers = isMoonServer
      ? ['Auto', '4K (2160p)', '1080p', '720p', '480p', '360p', '240p']
      : ['Auto', '1080p', '720p', '480p', '360p', '240p']

    const applyQuality = (targetQ, playerInstance) => {
      const artPlayer = playerInstance || art
      const hlsInstance = artPlayer?.hls
      try { localStorage.setItem('streak_preferred_quality', targetQ) } catch {}

      const is4K = targetQ.includes('4K') || targetQ.includes('2160')
      const targetHeight = is4K ? 2160 : (parseInt(targetQ, 10) || 720)

      // 1. Handle switching to/from 4K UHD streams across available tracks on the current server
      if (is4K) {
        const fourKTrack = tracks?.find?.((t) => t.quality === '4K' || (t.name && (t.name.includes('4K') || t.name.includes('2160p'))))
        if (fourKTrack && currentTrack?.id !== fourKTrack.id && onSelectTrack) {
          if (artPlayer?.notice) artPlayer.notice.show = 'Switched to 4K UHD stream'
          onSelectTrack(fourKTrack)
          const qSetting = artPlayer?.setting?.find?.('quality')
          if (qSetting) qSetting.tooltip = targetQ
          return targetQ
        }
      } else if (targetHeight === 1080) {
        const tenEightyTrack = tracks?.find?.((t) => t.quality === '1080p' || (t.name && !t.name.includes('4K') && !t.name.includes('2160p')))
        if (tenEightyTrack && currentTrack?.id !== tenEightyTrack.id && (currentTrack?.quality === '4K' || currentTrack?.name?.includes('4K')) && onSelectTrack) {
          if (artPlayer?.notice) artPlayer.notice.show = 'Switched to 1080p stream'
          onSelectTrack(tenEightyTrack)
          const qSetting = artPlayer?.setting?.find?.('quality')
          if (qSetting) qSetting.tooltip = targetQ
          return targetQ
        }
      }

      if (!hlsInstance) {
        if (artPlayer?.notice) artPlayer.notice.show = `Quality: ${targetQ}`
        const qSetting = artPlayer?.setting?.find?.('quality')
        if (qSetting) qSetting.tooltip = targetQ
        return targetQ
      }

      if (targetQ === 'Auto') {
        hlsInstance.currentLevel = -1
        hlsInstance.autoLevelCapping = -1
        if (hlsInstance.config) {
          hlsInstance.config.maxBufferSize = isMoonServer ? 180 * 1000 * 1000 : 80 * 1000 * 1000
          hlsInstance.config.maxBufferLength = isMoonServer ? 60 : 45
        }
        const activeLvl = hlsInstance.currentLevel >= 0 ? hlsInstance.levels?.[hlsInstance.currentLevel] : null
        const is4kTrack = currentTrack?.quality === '4K' || (currentTrack?.name && (currentTrack.name.includes('4K') || currentTrack.name.includes('2160p')))
        const activeHeight = is4kTrack ? 2160 : (activeLvl?.height || artPlayer?.video?.videoHeight || (currentTrack?.quality ? parseInt(currentTrack.quality, 10) : 720))
        const label = activeHeight >= 2000 ? 'Auto (4K)' : `Auto (${activeHeight}p)`
        if (artPlayer?.notice) artPlayer.notice.show = `Quality: ${label}`
        const qSetting = artPlayer?.setting?.find?.('quality')
        if (qSetting) qSetting.tooltip = label
        return label
      }

      const levels = hlsInstance.levels || []

      // 2. Try to find matching native level in HLS stream
      let bestIdx = -1
      let minDiff = Infinity
      levels.forEach((lvl, idx) => {
        const h = lvl.height || 0
        if (h > 0) {
          const diff = Math.abs(h - targetHeight)
          if (diff < minDiff) {
            minDiff = diff
            bestIdx = idx
          }
        }
      })

      // If we found a native level within reasonable distance (within 160px)
      if (bestIdx >= 0 && minDiff <= 160) {
        hlsInstance.currentLevel = bestIdx
        hlsInstance.nextLevel = bestIdx
        if (targetHeight <= 360 && hlsInstance.config) {
          // Data Saver mode buffer cap
          hlsInstance.config.maxBufferSize = 15 * 1024 * 1024
          hlsInstance.config.maxBufferLength = 20
        } else if (hlsInstance.config) {
          hlsInstance.config.maxBufferSize = isMoonServer ? 180 * 1000 * 1000 : 80 * 1000 * 1000
          hlsInstance.config.maxBufferLength = isMoonServer ? 60 : 45
        }
        if (artPlayer?.notice) artPlayer.notice.show = `Quality: ${targetQ}`
        const qSetting = artPlayer?.setting?.find?.('quality')
        if (qSetting) qSetting.tooltip = targetQ
        return targetQ
      }



      // 4. For single-level streams or where native level isn't in manifest:
      if (targetHeight <= 360) {
        if (hlsInstance.config) {
          hlsInstance.config.maxBufferSize = 15 * 1024 * 1024
          hlsInstance.config.maxBufferLength = 20
        }
        if (artPlayer?.notice) artPlayer.notice.show = `Quality: ${targetQ} (Data Saver Active)`
        const qSetting = artPlayer?.setting?.find?.('quality')
        if (qSetting) qSetting.tooltip = targetQ
        return targetQ
      }

      // For standard/high qualities, set level 0 if available
      if (levels.length > 0) {
        hlsInstance.currentLevel = 0
      }
      if (artPlayer?.notice) artPlayer.notice.show = `Quality: ${targetQ}`
      const qSetting = artPlayer?.setting?.find?.('quality')
      if (qSetting) qSetting.tooltip = targetQ
      return targetQ
    }
    applyQualityRef.current = applyQuality

    settingsList.push({
      name: 'quality',
      width: 280,
      html: 'Quality',
      tooltip: initialPrefQuality,
      selector: standardQualityTiers.map((q) => ({
        html: q,
        quality: q,
        default: q === initialPrefQuality,
      })),
      onSelect(item) {
        const targetQ = item.quality || item.html
        return applyQuality(targetQ, art)
      },
    })

    const syncQualityMenu = () => {
      const artPlayer = art || artRef.current
      if (dead || !artPlayer) return
      const levels = hls?.levels || []
      const is4kTrack = currentTrack?.quality === '4K' || (currentTrack?.name && (currentTrack.name.includes('4K') || currentTrack.name.includes('2160p')))
      const vidHeight = is4kTrack ? 2160 : (artPlayer.video?.videoHeight || (currentTrack?.quality ? parseInt(currentTrack.quality, 10) : 0) || (url.match(/(\d{3,4})p?/i)?.[1] ? parseInt(url.match(/(\d{3,4})p?/i)[1], 10) : 720))

      let currentPref = 'Auto'
      try {
        currentPref = normalizePrefForServer(localStorage.getItem('streak_preferred_quality') || 'Auto')
      } catch {}

      const activeH = is4kTrack
        ? 2160
        : (hls && hls.currentLevel >= 0 && levels[hls.currentLevel]?.height)
        ? levels[hls.currentLevel].height
        : vidHeight

      const rootTooltip = currentPref === 'Auto'
        ? (activeH >= 2000 || is4kTrack ? 'Auto (4K)' : `Auto (${activeH}p)`)
        : currentPref

      const settingObj = {
        name: 'quality',
        html: 'Quality',
        tooltip: rootTooltip,
        width: 280,
        selector: standardQualityTiers.map((q) => ({
          html: q,
          quality: q,
          default: q === currentPref,
        })),
        onSelect(item) {
          const targetQ = item.quality || item.html
          return applyQuality(targetQ, artPlayer)
        },
      }

      if (artPlayer?.setting) {
        if (artPlayer.setting.find?.('quality')) {
          artPlayer.setting.update(settingObj)
        } else {
          artPlayer.setting.add(settingObj)
        }
      }

    }

    // In-Player Playback Speed Selector (Nested inside Settings)
    const speedOptions = [0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0]
    settingsList.push({
      name: 'speed',
      width: 280,
      html: 'Playback Speed',
      tooltip: '1.0x',
      selector: speedOptions.map((rate) => ({
        html: rate === 1.0 ? 'Normal (1.0x)' : `${rate}x`,
        rate,
        default: rate === 1.0,
      })),
      onSelect(item) {
        if (art) {
          art.playbackRate = item.rate
          if (art.video) art.video.playbackRate = item.rate
        }
        return item.html
      },
    })

    const ASPECT_MODES = [
      { html: 'Default (Fit)', value: 'default', kind: 'ratio' },
      { html: 'Fill Screen (Crop)', value: 'cover', kind: 'fit' },
      { html: '16:9 (Widescreen)', value: '16:9', kind: 'ratio' },
      { html: 'Cinema Zoom (1.18×)', value: 'zoom', kind: 'fit' },
      { html: 'Stretch (Full)', value: 'fill', kind: 'fit' },
      { html: '4:3 (Classic TV)', value: '4:3', kind: 'ratio' },
      { html: '21:9 (Ultrawide)', value: '21:9', kind: 'ratio' },
    ]
    let savedAspect = 'default'
    try {
      const stored = localStorage.getItem('streak.aspectRatio')
      if (stored && ASPECT_MODES.some((m) => m.value === stored)) savedAspect = stored
    } catch {}
    let currentAspect = savedAspect

    const applyAspectMode = (value, showNotice = true) => {
      const mode = ASPECT_MODES.find((m) => m.value === value) || ASPECT_MODES[0]
      currentAspect = mode.value
      try { localStorage.setItem('streak.aspectRatio', mode.value) } catch {}
      if (!art || art.isDestroy) return
      const playerEl = art.template?.$player
      const wasNoticeVisible = Boolean(art.notice?.show)
      if (mode.kind === 'fit') {
        if (art.aspectRatio !== 'default') art.aspectRatio = 'default'
        if (playerEl) playerEl.dataset.videoFit = mode.value
      } else {
        if (playerEl) delete playerEl.dataset.videoFit
        if (mode.value !== 'default' || art.aspectRatio !== 'default') {
          art.aspectRatio = mode.value
        }
      }
      try { art.setting?.update?.({ name: 'aspect-ratio', tooltip: mode.html }) } catch {}
      if (showNotice && art.notice) {
        art.notice.show = `Aspect Ratio: ${mode.html}`
      } else if (!showNotice && !wasNoticeVisible && art.notice) {
        art.notice.show = ''
      }
    }

    // In-Player Aspect Ratio Selector (Nested inside Settings)
    const activeAspectObj = ASPECT_MODES.find((m) => m.value === currentAspect) || ASPECT_MODES[0]
    settingsList.push({
      name: 'aspect-ratio',
      width: 280,
      html: 'Aspect Ratio',
      tooltip: activeAspectObj.html,
      selector: ASPECT_MODES.map((m) => ({
        html: m.html,
        value: m.value,
        default: m.value === currentAspect,
      })),
      onSelect(item) {
        applyAspectMode(item.value, true)
        return item.html
      },
    })

    // Picture Brightness / Boost Selector (Never dims below 100%, boosts dark mobile/TV screens)
    const BRIGHTNESS_MODES = [
      { html: '100% (Original)', value: '1.0', filter: 'none' },
      { html: '115% (Clear)', value: '1.15', filter: 'brightness(1.15)' },
      { html: '130% (Bright TV/Mobile)', value: '1.3', filter: 'brightness(1.3)' },
      { html: '145% (Ultra Bright)', value: '1.45', filter: 'brightness(1.45)' },
      { html: 'Vivid (120% + Contrast)', value: 'vivid', filter: 'brightness(1.2) contrast(1.08) saturate(1.08)' },
    ]
    let savedBrightness = '1.0'
    try {
      const storedB = localStorage.getItem('streak.videoBrightness')
      if (storedB && BRIGHTNESS_MODES.some((m) => m.value === storedB)) savedBrightness = storedB
    } catch {}
    let currentBrightness = savedBrightness

    const applyBrightnessMode = (value, showNotice = true) => {
      const mode = BRIGHTNESS_MODES.find((m) => m.value === value) || BRIGHTNESS_MODES[0]
      currentBrightness = mode.value
      try { localStorage.setItem('streak.videoBrightness', mode.value) } catch {}
      if (!art || art.isDestroy) return
      if (art.video) {
        art.video.style.filter = mode.filter === 'none' ? '' : mode.filter
      }
      try { art.setting?.update?.({ name: 'brightness', tooltip: mode.html }) } catch {}
      if (showNotice && art.notice) {
        art.notice.show = `Brightness: ${mode.html}`
      }
    }

    const activeBrightnessObj = BRIGHTNESS_MODES.find((m) => m.value === currentBrightness) || BRIGHTNESS_MODES[0]
    settingsList.push({
      name: 'brightness',
      width: 280,
      html: 'Brightness',
      tooltip: activeBrightnessObj.html,
      selector: BRIGHTNESS_MODES.map((m) => ({
        html: m.html,
        value: m.value,
        default: m.value === currentBrightness,
      })),
      onSelect(item) {
        applyBrightnessMode(item.value, true)
        return item.html
      },
    })

    // TheIntroDB Chapter & Segment Timeline Markers
    const highlightList = []
    if (introData?.intro) {
      highlightList.push({
        time: introData.intro.start,
        text: `Intro (${formatSecs(introData.intro.start)})`,
      })
      highlightList.push({
        time: introData.intro.end,
        text: `Intro End (${formatSecs(introData.intro.end)})`,
      })
    }
    if (introData?.recap) {
      highlightList.push({
        time: introData.recap.start,
        text: `Recap (${formatSecs(introData.recap.start)})`,
      })
      highlightList.push({
        time: introData.recap.end,
        text: `Recap End (${formatSecs(introData.recap.end)})`,
      })
    }
    if (introData?.credits?.start) {
      highlightList.push({
        time: introData.credits.start,
        text: `Credits (${formatSecs(introData.credits.start)})`,
      })
    }
    if (introData?.preview?.start) {
      highlightList.push({
        time: introData.preview.start,
        text: `Preview (${formatSecs(introData.preview.start)})`,
      })
    }

    const cycleAspectMode = () => {
      const idx = ASPECT_MODES.findIndex((m) => m.value === currentAspect)
      const nextMode = ASPECT_MODES[(idx + 1) % ASPECT_MODES.length]
      applyAspectMode(nextMode.value, true)
    }

    const controlsList = [
      {
        name: 'cc_btn',
        position: 'right',
        index: 20,
        tooltip: 'Subtitles',
        html: '<span class="art-control-cc" aria-label="Subtitles"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2.5"/><path d="M6 12h4m3 0h5M6 15.5h7m3 0h2"/></svg></span>',
        click() {},
      },
      {
        name: 'aspect_cycle',
        position: 'right',
        index: 25,
        tooltip: 'Aspect Ratio (A)',
        html: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M7 9H5v2"/><path d="M17 15h2v-2"/><path d="M17 9h2v2"/><path d="M7 15H5v-2"/></svg>',
        click() {
          cycleAspectMode()
        },
      },
    ]
    if (next && onNext) {
      controlsList.push({
        name: 'next_ep_btn',
        position: 'right',
        index: 10,
        html: `<button type="button" class="art-control-next-ep" title="Next Episode (N)"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 4 15 12 5 20 5 4" fill="currentColor"/><line x1="19" y1="5" x2="19" y2="19"/></svg><span>NEXT</span></button>`,
        click() {
          onNext?.()
        },
      })
    }

    const modernIcons = {
      play: '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5z"/></svg>',
      pause: '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1.5"/><rect x="14" y="4" width="4" height="16" rx="1.5"/></svg>',
      volume: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
      volumeClose: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>',
      setting: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>',
      pip: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 9V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h4"/><rect x="12" y="11" width="10" height="7" rx="1.5" fill="currentColor" fill-opacity="0.3"/></svg>',
      fullscreenOn: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V3h4"/><path d="M21 7V3h-4"/><path d="M3 17v4h4"/><path d="M21 17v4h-4"/></svg>',
      fullscreenOff: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3v4H4"/><path d="M16 3v4h4"/><path d="M8 21v-4H4"/><path d="M16 21v-4h4"/></svg>',
      airplay: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-1"/><polygon points="12 15 17 21 7 21 12 15" fill="currentColor"/></svg>',
      state: '<svg width="48" height="48" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5z"/></svg>',
    }

    // Prevent ArtPlayer's built-in mobile double-tap play/pause from colliding with +-10s double-tap seek
    Artplayer.MOBILE_DBCLICK_PLAY = false

    // Mount Artplayer IMMEDIATELY (Zero delay, non-blocking) with fallback resilience
    const artOptions = {
      container: el.current,
      url: resolvedPlayUrl,
      type: is4KStream ? 'fmp4' : (isHls ? 'm3u8' : (isDirectVideoFile ? (decodedTarget.includes('.mkv') ? 'mkv' : 'mp4') : '')),
      title: title || '',
      autoplay: true,
      autoSize: false,
      autoMini: false,
      screenshot: false,
      setting: true,
      playbackRate: false,
      aspectRatio: false,
      fullscreen: true,
      fullscreenWeb: false,
      pip: true,
      miniProgressBar: true,
      mutex: true,
      backdrop: true,
      playsInline: true,
      airplay: false,
      theme: '#ffffff',
      lang: 'en',
      volume: initialVolume,
      hotkey: true,
      moreVideoAttr: { playsInline: true, 'webkit-playsinline': 'true' },
      subtitleOffset: false,
      settings: settingsList,
      controls: controlsList,
      icons: modernIcons,
      highlight: [],
      customType: {
        m3u8(video, src, artInstance) {
          if (artInstance) art = artInstance
          if (!art && this && typeof this.on === 'function') art = this

          if (hls) {
            try {
              hls.stopLoad()
              hls.detachMedia()
              hls.destroy()
            } catch {}
            hls = null
          }

          if (Ctor?.isSupported()) {
            const resumePos = lastTimeRef.current || initialTime || 0
            const BaseLoader = Ctor.DefaultConfig?.loader
            const getPool = () => (typeof window !== 'undefined' ? window.__4movieProxyPool : null)
            const isProxyUrl = (u) => typeof u === 'string' && (u.includes('/api/hls-proxy') || u.includes('.workers.dev/hls-proxy'))

            class ProxyFailoverLoader extends (BaseLoader || Object) {
              load(context, config, callbacks) {
                const pool = getPool()
                const triedOrigins = new Set()

                if (pool && isProxyUrl(context?.url)) {
                  try {
                    const parsed = new URL(context.url, window.location.origin)
                    const targetIsWorker = parsed.origin.includes('.workers.dev')
                    const targetIsMyHls = context.url.includes('myhls_mps')
                    const fallbackOrigin = pool.apiOrigin || window.location.origin
                    if (isSameOriginOnlyProxyUrl(context.url)) {
                      if (parsed.origin !== window.location.origin) {
                        context.url = pool.rewriteUrl(context.url, window.location.origin)
                      }
                    } else if (isEdgeApiOnlyProxyUrl(context.url)) {
                      if (parsed.origin !== fallbackOrigin) {
                        context.url = pool.rewriteUrl(context.url, fallbackOrigin)
                      }
                    } else if (targetIsWorker && targetIsMyHls) {
                      context.url = pool.rewriteUrl(context.url, fallbackOrigin)
                    } else if (targetIsWorker && pool.isDead(parsed.origin)) {
                      const healthy = pool.getHealthy(parsed.origin)
                      const nextOrigin = healthy.length > 0 ? healthy[0] : fallbackOrigin
                      context.url = pool.rewriteUrl(context.url, nextOrigin)
                    } else if (parsed.pathname.startsWith('/api/hls-proxy') && !isDirectOnlyProxyUrl(context.url)) {
                      const healthy = pool.getHealthy(parsed.origin)
                      if (healthy.length > 0) {
                        context.url = pool.rewriteUrl(context.url, healthy[0])
                      }
                    } else if (
                      parsed.pathname.startsWith('/api/hls-proxy') &&
                      isDirectOnlyProxyUrl(context.url) &&
                      pool.apiOrigin &&
                      parsed.origin === window.location.origin
                    ) {
                      context.url = pool.rewriteUrl(context.url, pool.apiOrigin)
                    }
                    const currentOrigin = new URL(context.url, window.location.origin).origin
                    triedOrigins.add(currentOrigin)
                  } catch {}
                }

                const origSuccess = callbacks.onSuccess
                const origError = callbacks.onError
                const origTimeout = callbacks.onTimeout

                const attemptNextWorker = (failedCode) => {
                  const p = getPool()
                  if (!p || !isProxyUrl(context?.url) || isSameOriginOnlyProxyUrl(context?.url)) return false
                  try {
                    const curOrigin = new URL(context.url, window.location.origin).origin
                    triedOrigins.add(curOrigin)
                    if (isEdgeApiOnlyProxyUrl(context.url)) {
                      if (typeof window !== 'undefined' && curOrigin !== window.location.origin && !triedOrigins.has(window.location.origin)) {
                        triedOrigins.add(window.location.origin)
                        context.url = p.rewriteUrl(context.url, window.location.origin)
                        super.load(context, config, wrappedCallbacks)
                        return true
                      }
                      return false
                    }
                    if (failedCode === 429 || failedCode >= 500 || failedCode === 0) {
                      p.markDead(curOrigin)
                    }
                    // For 403 upstream blocks on external workers, fail straight over to 4movie-api / origin /api/hls-proxy
                    if (failedCode !== 403) {
                      const candidates = p.getHealthy(curOrigin).filter((o) => !triedOrigins.has(o))
                      if (candidates.length > 0) {
                        const nextOrigin = candidates[0]
                        triedOrigins.add(nextOrigin)
                        context.url = p.rewriteUrl(context.url, nextOrigin)
                        super.load(context, config, wrappedCallbacks)
                        return true
                      }
                    }
                    if (p.apiOrigin && curOrigin !== p.apiOrigin && !triedOrigins.has(p.apiOrigin)) {
                      triedOrigins.add(p.apiOrigin)
                      context.url = p.rewriteUrl(context.url, p.apiOrigin)
                      super.load(context, config, wrappedCallbacks)
                      return true
                    }
                    // Final fallback to same-origin /api/hls-proxy
                    if (typeof window !== 'undefined' && curOrigin !== window.location.origin && !triedOrigins.has(window.location.origin)) {
                      triedOrigins.add(window.location.origin)
                      context.url = p.rewriteUrl(context.url, window.location.origin)
                      super.load(context, config, wrappedCallbacks)
                      return true
                    }
                    return false
                  } catch {
                    return false
                  }
                }

                const wrappedCallbacks = {
                  ...callbacks,
                  onSuccess: (response, stats, ctx, xhr) => {
                    if (response?.data) {
                      const curTrack = currentTrackRef.current
                      const shouldSelectAudio = Boolean(
                        curTrack && distinctAudioTracks.length > 1 && (curTrack.language || typeof curTrack.audioIndex === 'number')
                      )
                      try {
                        let u8 = null
                        if (response.data instanceof ArrayBuffer) {
                          u8 = new Uint8Array(response.data)
                        } else if (ArrayBuffer.isView(response.data)) {
                          u8 = new Uint8Array(response.data.buffer, response.data.byteOffset, response.data.byteLength)
                        }
                        if (u8 && u8.length >= 188 * 2) {
                          const { data: tsU8, unwrapped } = unwrapFakeImageTs(u8)
                          if (tsU8 && tsU8.length >= 188 * 2 && tsU8[0] === 0x47) {
                            selectAudioTrackInTs(tsU8, curTrack?.language || '', curTrack?.audioIndex ?? null, {
                              selectAudio: shouldSelectAudio,
                              compactMultiPacket: true,
                            })
                            if (unwrapped) {
                              response.data = tsU8.buffer.slice(tsU8.byteOffset, tsU8.byteOffset + tsU8.byteLength)
                            }
                          }
                        }
                      } catch (err) {
                        console.warn('[ProxyFailoverLoader] PMT rewrite error:', err)
                      }
                    }
                    origSuccess(response, stats, ctx, xhr)
                  },
                  onError: (response, ctx, xhr, networkDetails) => {
                    const code = Number(response?.code || 0)
                    if (
                      (code === 0 || code === 403 || code === 404 || code === 429 || code >= 500) &&
                      attemptNextWorker(code)
                    ) {
                      return
                    }
                    origError?.(response, ctx, xhr, networkDetails)
                  },
                  onTimeout: (stats, ctx, xhr) => {
                    if (attemptNextWorker(504)) {
                      return
                    }
                    origTimeout?.(stats, ctx, xhr)
                  },
                }
                super.load(context, config, wrappedCallbacks)
              }
            }

            hls = new Ctor({
              enableWorker: true,
              lowLatencyMode: false,
              pLoader: BaseLoader ? ProxyFailoverLoader : undefined,
              fLoader: BaseLoader ? ProxyFailoverLoader : undefined,
              startPosition: resumePos > 2 ? resumePos : -1,
              startFragPrefetch: true,
              backBufferLength: 30,
              maxBufferLength: isMoonServer ? 60 : 45,
              maxMaxBufferLength: isMoonServer ? 120 : 90,
              maxBufferSize: isMoonServer ? 180 * 1000 * 1000 : 80 * 1000 * 1000,
              maxBufferHole: 0.5,
              nudgeOffset: 0.2,
              nudgeMaxRetry: 8,
              highBufferWatchdogPeriod: 3,
              abrEwmaDefaultEstimate: 5000000,
              fragLoadingTimeOut: isMoonServer ? 30000 : 20000,
              manifestLoadingTimeOut: 12000,
              fragLoadingMaxRetry: 8,
              fragLoadingRetryDelay: 350,
              manifestLoadingMaxRetry: 3,
            })
            const curArt = getArt()
            if (curArt) curArt.hls = hls
            hls.loadSource(src)
            hls.attachMedia(video)

            // Synchronize audio tracks and enforce single-track exclusivity
            const syncAudioTracks = () => {
              if (dead || !hls) return
              const aTracks = hls.audioTracks || []
              if (aTracks.length > 0) {
                // If currentTrack is specified (e.g. from Earth / Castle / WatchPlayer), match the exact language!
                let matchedIdx = -1
                if (currentTrack?.language) {
                  const targetLang = currentTrack.language.toLowerCase()
                  const target3 = ISO639_MAP[targetLang] || targetLang
                  matchedIdx = aTracks.findIndex((t) => {
                    const tLang = (t.lang || t.name || '').toLowerCase()
                    return tLang === targetLang || tLang === target3 || tLang.startsWith(targetLang) || targetLang.startsWith(tLang)
                  })
                }
                if (matchedIdx < 0 && typeof currentTrack?.audioIndex === 'number' && currentTrack.audioIndex >= 0 && currentTrack.audioIndex < aTracks.length) {
                  matchedIdx = currentTrack.audioIndex
                }
                if (matchedIdx >= 0) {
                  if (hls.audioTrack !== matchedIdx) {
                    hls.audioTrack = matchedIdx
                  }
                } else if (hls.audioTrack < 0 || typeof hls.audioTrack !== 'number') {
                  const defIdx = aTracks.findIndex((t) => t.default)
                  hls.audioTrack = defIdx >= 0 ? defIdx : 0
                }
              }

              // In-Player Audio Language Selector for multi-audio HLS streams (e.g. MARS / MOON / STAR)
              if (aTracks.length > 1 && distinctAudioTracks.length <= 1) {
                const curTrackIdx = hls.audioTrack >= 0 ? hls.audioTrack : 0
                const audioObj = {
                  name: 'audio_lang',
                  html: 'Audio',
                  tooltip: aTracks[curTrackIdx]?.name || aTracks[curTrackIdx]?.lang || 'Original',
                  width: 280,
                  selector: aTracks.map((t, idx) => ({
                    html: t.name || t.lang || `Track ${idx + 1}`,
                    trackId: idx,
                    default: idx === curTrackIdx,
                  })),
                  onSelect(item) {
                    if (hls && hls.audioTrack !== item.trackId) {
                      hls.audioTrack = item.trackId
                      const aInst = getArt()
                      if (aInst?.notice) aInst.notice.show = `Audio: ${item.html}`
                    }
                    return item.html
                  },
                }
                const aInst = getArt()
                if (aInst?.setting) {
                  if (aInst.setting.find?.('audio_lang')) {
                    aInst.setting.update(audioObj)
                  } else {
                    aInst.setting.add(audioObj)
                  }
                }
              }
            }

            hls.on(Ctor.Events.AUDIO_TRACKS_UPDATED, syncAudioTracks)
            hls.on(Ctor.Events.AUDIO_TRACK_SWITCHING, (_e, data) => {
              if (dead || !hls) return
              const aTracks = hls.audioTracks || []
              const target = aTracks[data.id]
              const aInst = getArt()
              if (target && aInst?.setting?.find?.('audio_lang')) {
                aInst.setting.update({
                  name: 'audio_lang',
                  tooltip: target.name || target.lang || `Track ${data.id + 1}`,
                })
              }
            })

            // Guard against Safari/WebKit playing multiple in-band audio tracks simultaneously
            const enforceSingleAudioTrack = () => {
              try {
                const nativeTracks = video.audioTracks
                if (!nativeTracks || nativeTracks.length <= 1) return
                let foundActive = false
                for (let i = 0; i < nativeTracks.length; i++) {
                  if (nativeTracks[i].enabled) {
                    if (!foundActive) {
                      foundActive = true
                    } else {
                      // Second track enabled in Safari! Force disable to eliminate audio overlapping
                      nativeTracks[i].enabled = false
                    }
                  }
                }
                if (!foundActive && nativeTracks.length > 0) {
                  nativeTracks[0].enabled = true
                }
              } catch {}
            }

            if (video.audioTracks) {
              enforceSingleAudioTrack()
              video.audioTracks.addEventListener('change', enforceSingleAudioTrack)
            }
            video.addEventListener('loadedmetadata', enforceSingleAudioTrack)

            hls.on(Ctor.Events.MANIFEST_PARSED, () => {
              if (dead) return
              syncAudioTracks()
              syncQualityMenu()

              // Restore playback position on track switch or continue watching
              const resumeTime = lastTimeRef.current || initialTime || 0
              if (resumeTime > 2 && Math.abs(video.currentTime - resumeTime) > 2) {
                video.currentTime = resumeTime
                const qInst = getArt()
                if (qInst?.notice) qInst.notice.show = `Resumed from ${formatSecs(resumeTime)}`
              }
              attemptAutoplay()
            })

            hls.on(Ctor.Events.LEVEL_LOADED, () => {
              if (dead) return
              syncQualityMenu()
            })

            hls.on(Ctor.Events.LEVEL_SWITCHED, (evt, data) => {
              if (dead || !hls) return
              const qInst = getArt()
              if (!qInst) return
              let currentPref = 'Auto'
              try { currentPref = localStorage.getItem('streak_preferred_quality') || 'Auto' } catch {}
              if (currentPref === 'Auto') {
                const lvl = hls.levels?.[data.level]
                const curH = lvl?.height || video.videoHeight || 720
                const qSetting = qInst.setting?.find?.('quality')
                if (qSetting) {
                  qSetting.tooltip = `Auto (${curH}p)`
                }
              }
            })

            video.addEventListener('loadedmetadata', () => {
              enforceSingleAudioTrack()
              syncQualityMenu()
            })

            let mediaErrorCount = 0
            let networkErrorCount = 0
            let consecutiveFragStalls = 0
            hls.on(Ctor.Events.FRAG_LOADED, () => {
              consecutiveFragStalls = 0
            })
            video.addEventListener('playing', () => {
              consecutiveFragStalls = 0
            })
            video.addEventListener('seeked', () => {
              consecutiveFragStalls = 0
            })
            hls.on(Ctor.Events.ERROR, (_e, data) => {
              if (dead) return
              if (!data?.fatal) {
                // Only count actual fragment load failures — normal bufferStalledError is temporary buffering.
                if (data.details === 'fragLoadError') {
                  consecutiveFragStalls++
                  if (consecutiveFragStalls >= 10) {
                    console.warn('[StreamPlayer] Consecutive non-fatal fragment load errors exceeded limit, triggering fallback:', data)
                    try { hls.destroy() } catch {}
                    onError?.({ type: 'FRAG_STALL_ERROR', message: `Repeated stream load failure (${data.details})` })
                  }
                }
                return
              }
              if (data.type === Ctor.ErrorTypes.MEDIA_ERROR) {
                mediaErrorCount++
                if (mediaErrorCount === 1) {
                  hls.recoverMediaError()
                } else if (mediaErrorCount === 2) {
                  try {
                    hls.swapAudioCodec()
                  } catch {}
                  hls.recoverMediaError()
                } else {
                  hls.destroy()
                  onError?.(data)
                }
              } else if (data.type === Ctor.ErrorTypes.NETWORK_ERROR) {
                const httpStatus = Number(data.response?.code || 0)
                const isManifestErr =
                  data.details === 'manifestLoadError' ||
                  data.details === 'manifestParsingError' ||
                  data.details === 'manifestLoadTimeOut'
                const isHardDeadHttp = httpStatus === 403 || httpStatus === 404 || httpStatus === 410
                if (data.details === 'manifestParsingError' || (isManifestErr && isHardDeadHttp)) {
                  console.warn('[StreamPlayer] Permanent manifest error, triggering auto-shift:', data)
                  hls.destroy()
                  onError?.(data)
                  return
                }
                // Retry transient network blips (status 0, 429, 5xx, fragment timeouts) with backoff before failing over.
                networkErrorCount++
                if (networkErrorCount <= 3) {
                  const backoffMs = networkErrorCount === 1 ? 600 : networkErrorCount === 2 ? 1400 : 2400
                  setTimeout(() => { if (!dead && hls) hls.startLoad() }, backoffMs)
                } else {
                  console.warn('[StreamPlayer] Network error retries exhausted, triggering auto-shift:', data)
                  hls.destroy()
                  onError?.(data)
                }
              } else {
                hls.destroy()
                onError?.(data)
              }
            })
          } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
            let nativeSrc = src
            const pool = typeof window !== 'undefined' ? window.__4movieProxyPool : null
            const fallbackApiOrigin = pool?.apiOrigin || (typeof window !== 'undefined' ? window.location.origin : 'https://4movie-api.pages.dev')
            try {
              if (pool && (src.includes('/api/hls-proxy') || src.includes('.workers.dev/hls-proxy'))) {
                const parsed = new URL(src, window.location.origin)
                const isWorkerUrl = parsed.origin.includes('.workers.dev')
                if (isSameOriginOnlyProxyUrl(src)) {
                  if (parsed.origin !== window.location.origin) {
                    nativeSrc = pool.rewriteUrl(src, window.location.origin)
                  }
                } else if (isEdgeApiOnlyProxyUrl(src)) {
                  if (parsed.origin !== fallbackApiOrigin) {
                    nativeSrc = pool.rewriteUrl(src, fallbackApiOrigin)
                  }
                } else if (isWorkerUrl && src.includes('myhls_mps')) {
                  nativeSrc = pool.rewriteUrl(src, fallbackApiOrigin)
                } else if (isWorkerUrl && pool.isDead(parsed.origin)) {
                  const healthy = pool.getHealthy(parsed.origin)
                  nativeSrc = pool.rewriteUrl(src, healthy.length > 0 ? healthy[0] : fallbackApiOrigin)
                } else if (!isDirectOnlyProxyUrl(src) && parsed.pathname.startsWith('/api/hls-proxy')) {
                  const healthy = pool.getHealthy(parsed.origin)
                  if (healthy.length > 0) nativeSrc = pool.rewriteUrl(src, healthy[0])
                } else if (isDirectOnlyProxyUrl(src) && parsed.pathname.startsWith('/api/hls-proxy') && parsed.origin === window.location.origin) {
                  nativeSrc = pool.rewriteUrl(src, fallbackApiOrigin)
                }
              }
            } catch {}
            let triedNativeOriginFallback = nativeSrc.includes('/api/hls-proxy') && !nativeSrc.includes('.workers.dev')
            video.src = nativeSrc
            const enforceNativeAudio = () => {
              try {
                const nativeTracks = video.audioTracks
                if (!nativeTracks || nativeTracks.length <= 1) return
                const desired = (currentTrackRef.current?.language || '').toLowerCase()
                const desired3 = ISO639_MAP[desired] || desired
                let preferredIdx = -1
                if (desired) {
                  for (let i = 0; i < nativeTracks.length; i++) {
                    const tl = (nativeTracks[i].language || nativeTracks[i].label || '').toLowerCase()
                    if (tl && (tl === desired || tl === desired3 || tl.startsWith(desired))) {
                      preferredIdx = i
                      break
                    }
                  }
                }
                if (preferredIdx >= 0) {
                  for (let i = 0; i < nativeTracks.length; i++) {
                    nativeTracks[i].enabled = i === preferredIdx
                  }
                  return
                }
                let foundActive = false
                for (let i = 0; i < nativeTracks.length; i++) {
                  if (nativeTracks[i].enabled) {
                    if (!foundActive) {
                      foundActive = true
                    } else {
                      nativeTracks[i].enabled = false
                    }
                  }
                }
                if (!foundActive && nativeTracks.length > 0) {
                  nativeTracks[0].enabled = true
                }
              } catch {}
            }
            if (video.audioTracks) {
              enforceNativeAudio()
              video.audioTracks.addEventListener('change', enforceNativeAudio)
            }
            const onMeta = () => {
              if (dead) return
              enforceNativeAudio()
              const resumeTime = lastTimeRef.current || initialTime || 0
              if (resumeTime > 2) {
                video.currentTime = resumeTime
                const nInst = getArt()
                if (nInst?.notice) nInst.notice.show = `Resumed from ${formatSecs(resumeTime)}`
              }
            }
            video.addEventListener('loadedmetadata', onMeta, { once: true })
            video.addEventListener('error', (e) => {
              if (dead) return
              if (!triedNativeOriginFallback && pool?.rewriteUrl && video.src.includes('.workers.dev')) {
                triedNativeOriginFallback = true
                const fallbackSrc = pool.rewriteUrl(video.src, fallbackApiOrigin)
                if (fallbackSrc !== video.src) {
                  video.src = fallbackSrc
                  video.load()
                  video.play().catch(() => {})
                  return
                }
              }
              console.warn('[StreamPlayer] Native video error:', e)
              onError?.(e)
            })
          } else {
            const nInst = getArt()
            if (nInst?.notice) nInst.notice.show = 'HLS is not supported'
          }
        },
        mkv(video, src, artInstance) {
          if (artInstance) art = artInstance
          if (!art && this && typeof this.on === 'function') art = this
          video.src = src
          const resumeTime = lastTimeRef.current || initialTime || 0
          if (resumeTime > 2) {
            try { video.currentTime = resumeTime } catch {}
            const nInst = getArt()
            if (nInst?.notice) nInst.notice.show = `Resumed from ${formatSecs(resumeTime)}`
          }
          video.addEventListener('loadedmetadata', () => {
            syncQualityMenu()
          }, { once: true })
          video.addEventListener('error', (e) => {
            if (dead) return
            console.warn('[StreamPlayer] MKV video error:', e)
            if (art) {
              art.emit('video:error', e)
            } else {
              onError?.(e)
            }
          })
        },
        mp4(video, src, artInstance) {
          if (artInstance) art = artInstance
          if (!art && this && typeof this.on === 'function') art = this
          video.src = src
          const resumeTime = lastTimeRef.current || initialTime || 0
          if (resumeTime > 2) {
            try { video.currentTime = resumeTime } catch {}
            const nInst = getArt()
            if (nInst?.notice) nInst.notice.show = `Resumed from ${formatSecs(resumeTime)}`
          }
          video.addEventListener('loadedmetadata', () => {
            syncQualityMenu()
          }, { once: true })
          video.addEventListener('error', (e) => {
            if (dead) return
            console.warn('[StreamPlayer] MP4 video error:', e)
            if (art) {
              art.emit('video:error', e)
            } else {
              onError?.(e)
            }
          })
        },
        fmp4(video, src, artInstance) {
          if (artInstance) art = artInstance
          if (!art && this && typeof this.on === 'function') art = this

          const hasMSE = typeof window !== 'undefined' && 'MediaSource' in window
          const testMimes = [
            'video/mp4; codecs="hvc1.1.6.L150.90, mp4a.40.2"',
            'video/mp4; codecs="hvc1, mp4a.40.2"',
            'video/mp4; codecs="hev1.1.6.L150.90, mp4a.40.2"',
            'video/mp4; codecs="avc1.640028, mp4a.40.2"',
            'video/mp4',
          ]
          const supportedMime = hasMSE ? testMimes.find((m) => MediaSource.isTypeSupported(m)) : null

          if (!hasMSE || !supportedMime) {
            console.warn('[StreamPlayer] MSE or 4K HEVC codec not supported by this browser, auto-shifting to HD stream')
            const a = getArt()
            if (a?.loading) a.loading.show = false
            setTimeout(() => {
              if (!dead) {
                onError?.({ type: 'MSE_UNSUPPORTED', message: '4K MKV unsupported in this browser — switching to HD stream' })
              }
            }, 0)
            return
          }

          setMkvAppNotice(false)
          const aInst = getArt()
          if (aInst?.notice) aInst.notice.show = 'Loading 4K UHD stream…'

          const abortCtrl = new AbortController()
          mseAbort = abortCtrl
          const ms = new MediaSource()
          const msUrl = URL.createObjectURL(ms)
          // Pre-buffer >= 3s before starting playback so 4K MSE doesn't stutter frame-by-frame
          video.autoplay = false
          video.playsInline = true
          video.src = msUrl

          let knownTotalDuration = propDurationSec > 0 ? propDurationSec : 0
          let initialPlayStarted = false
          let rebufferingPause = false
          let internalPauseFlag = false
          let streamEnded = false

          const getBufferedAhead = () => {
            try {
              const t = video.currentTime || 0
              for (let i = 0; i < video.buffered.length; i++) {
                if (video.buffered.start(i) <= t + 0.5 && video.buffered.end(i) > t) {
                  return video.buffered.end(i) - t
                }
              }
            } catch {}
            return 0
          }

          const enforceTotalDuration = (dur) => {
            if (!dur || dur <= 0 || !isFinite(dur)) return
            knownTotalDuration = dur

            if (ms.readyState === 'open') {
              try {
                if (Math.abs((ms.duration || 0) - dur) > 0.5) {
                  ms.duration = dur
                }
              } catch {}
            }

            try {
              if (Math.abs((video.duration || 0) - dur) > 0.5) {
                Object.defineProperty(video, 'duration', {
                  get: () => dur,
                  configurable: true,
                })
                video.dispatchEvent(new Event('durationchange'))
              }
            } catch {}

            const curArt = getArt()
            if (curArt) {
              try {
                if (Math.abs((curArt.duration || 0) - dur) > 0.5) {
                  Object.defineProperty(curArt, 'duration', {
                    get: () => dur,
                    configurable: true,
                  })
                  curArt.emit('video:durationchange')
                }
              } catch {}
            }
          }

          ms.addEventListener('sourceopen', async () => {
            if (dead) return
            try {
              const sb = ms.addSourceBuffer(supportedMime)
              sb.mode = 'segments'

              if (knownTotalDuration > 0) {
                enforceTotalDuration(knownTotalDuration)
              }

              let streamUrl = src
              if (!streamUrl.includes('/stream?url=')) {
                let direct = currentTrack?.rawUrl || streamUrl
                if (direct.includes('/api/hls-proxy?url=')) {
                  try {
                    const u = new URL(direct, typeof window !== 'undefined' ? window.location.origin : 'https://4movie.in')
                    direct = u.searchParams.get('url') || direct
                  } catch {}
                }
                const durParam = knownTotalDuration > 0 ? `&duration=${Math.round(knownTotalDuration)}` : ''
                const k4Base =
                  typeof window !== 'undefined' && window.location.hostname.endsWith('4movie.sbs')
                    ? 'https://4k.4movie.sbs'
                    : 'https://4k.4movie.in'
                streamUrl = `${k4Base}/stream?url=${encodeURIComponent(direct)}${durParam}`
              }

              const res = await fetch(streamUrl, { signal: abortCtrl.signal })
              if (!res.ok) throw new Error(`HTTP ${res.status}`)

              const durHdr = res.headers.get('x-video-duration') || res.headers.get('x-duration')
              if (durHdr) {
                const parsed = parseFloat(durHdr)
                if (parsed > 0 && isFinite(parsed)) {
                  enforceTotalDuration(parsed)
                }
              }

              const reader = res.body.getReader()
              const queue = []
              let queueBytes = 0
              let pumpPaused = false
              let evictCooldown = 0

              const tryStartOrResumePlayback = () => {
                if (dead) return
                const ahead = getBufferedAhead()
                const curArt = getArt()
                if (!initialPlayStarted) {
                  if (ahead >= 5.0 || (streamEnded && ahead > 0.2)) {
                    initialPlayStarted = true
                    syncQualityMenu()
                    if (curArt?.loading) curArt.loading.show = false
                    if (curArt?.notice) curArt.notice.show = '4K UHD (2160p)'
                    video.play().catch(() => {})
                  } else if (curArt?.notice && ahead > 0) {
                    curArt.notice.show = `Buffering 4K UHD (${Math.min(99, Math.round((ahead / 5.0) * 100))}%)…`
                  }
                } else if (rebufferingPause && (ahead >= 4.0 || streamEnded)) {
                  rebufferingPause = false
                  if (curArt?.loading) curArt.loading.show = false
                  video.play().catch(() => {})
                }
              }

              const processQueue = () => {
                if (dead || ms.readyState !== 'open' || sb.updating) return

                // Evict old played 4K frames >35s behind playhead to avoid QuotaExceededError
                const now = Date.now()
                if (video.currentTime > 45 && now - evictCooldown > 5000 && video.buffered.length > 0) {
                  const start = video.buffered.start(0)
                  const removeEnd = video.currentTime - 35
                  if (removeEnd - start > 5) {
                    evictCooldown = now
                    try {
                      sb.remove(start, removeEnd)
                      return
                    } catch {}
                  }
                }

                if (queue.length === 0) {
                  if (streamEnded && ms.readyState === 'open') {
                    try { ms.endOfStream() } catch {}
                  }
                  return
                }

                // Coalesce small chunks up to ~512 KB per appendBuffer call
                let takeCount = 0
                let batchSize = 0
                while (takeCount < queue.length && (takeCount === 0 || batchSize + queue[takeCount].length <= 512 * 1024)) {
                  batchSize += queue[takeCount].length
                  takeCount++
                }
                let nextChunk
                if (takeCount === 1) {
                  nextChunk = queue.shift()
                } else {
                  nextChunk = new Uint8Array(batchSize)
                  let offset = 0
                  for (let i = 0; i < takeCount; i++) {
                    const part = queue.shift()
                    nextChunk.set(part, offset)
                    offset += part.length
                  }
                }
                queueBytes = Math.max(0, queueBytes - nextChunk.length)

                try {
                  sb.appendBuffer(nextChunk)
                } catch (appendErr) {
                  if (appendErr?.name === 'QuotaExceededError' && video.currentTime > 15 && video.buffered.length > 0) {
                    queue.unshift(nextChunk)
                    queueBytes += nextChunk.length
                    try {
                      sb.remove(video.buffered.start(0), Math.max(video.buffered.start(0) + 1, video.currentTime - 10))
                      return
                    } catch {}
                  }
                  console.warn('[StreamPlayer] MSE appendBuffer catch:', appendErr)
                }
              }

              const pump = async () => {
                if (dead || ms.readyState === 'closed' || pumpPaused) return
                if (queueBytes > 16 * 1024 * 1024 || getBufferedAhead() > 30) {
                  pumpPaused = true
                  return
                }
                try {
                  const { done, value } = await reader.read()
                  if (done) {
                    streamEnded = true
                    tryStartOrResumePlayback()
                    processQueue()
                    return
                  }
                  if (value && value.length > 0) {
                    queue.push(value)
                    queueBytes += value.length
                    processQueue()
                  }
                  pump()
                } catch (readErr) {
                  if (readErr?.name !== 'AbortError') {
                    console.warn('[StreamPlayer] MSE stream read error:', readErr)
                  }
                }
              }

              sb.addEventListener('updateend', () => {
                if (knownTotalDuration > 0) {
                  enforceTotalDuration(knownTotalDuration)
                }
                tryStartOrResumePlayback()
                processQueue()
                if (pumpPaused && queueBytes < 8 * 1024 * 1024 && getBufferedAhead() < 20) {
                  pumpPaused = false
                  pump()
                }
              })

              video.addEventListener('timeupdate', () => {
                if (pumpPaused && queueBytes < 8 * 1024 * 1024 && getBufferedAhead() < 20) {
                  pumpPaused = false
                  pump()
                }
              })

              video.addEventListener('pause', () => {
                if (internalPauseFlag) {
                  internalPauseFlag = false
                  return
                }
                rebufferingPause = false
              })

              video.addEventListener('waiting', () => {
                if (dead || !initialPlayStarted || streamEnded) return
                const ahead = getBufferedAhead()
                if (ahead < 0.8 && !video.paused) {
                  rebufferingPause = true
                  internalPauseFlag = true
                  const curArt = getArt()
                  if (curArt?.loading) curArt.loading.show = true
                  try { video.pause() } catch { internalPauseFlag = false }
                }
              })

              pump()
            } catch (initErr) {
              if (initErr?.name !== 'AbortError') {
                console.warn('[StreamPlayer] MSE init failed:', initErr)
                const curArt = getArt()
                if (curArt?.notice) curArt.notice.show = '4K stream error, switching…'
                onError?.(initErr)
              }
            }
          })

          video.addEventListener('loadedmetadata', () => {
            if (knownTotalDuration > 0) {
              enforceTotalDuration(knownTotalDuration)
            }
          })

          video.addEventListener('loadeddata', () => {
            syncQualityMenu()
            if (knownTotalDuration > 0) {
              enforceTotalDuration(knownTotalDuration)
            }
          }, { once: true })

          video.addEventListener('canplay', () => {
            if (knownTotalDuration > 0) {
              enforceTotalDuration(knownTotalDuration)
            }
            if (initialPlayStarted && !rebufferingPause) {
              const curArt = getArt()
              if (curArt?.loading) curArt.loading.show = false
            }
          })

          video.addEventListener('error', (e) => {
            if (dead) return
            console.warn('[StreamPlayer] MSE video error:', e)
            if (art) {
              art.emit('video:error', e)
            } else {
              onError?.(e)
            }
          })
        },
      },
    }

    try {
      art = new Artplayer(artOptions)
    } catch (artInitErr) {
      console.warn('[StreamPlayer] Artplayer init failed with custom settings, retrying with fallback settings:', artInitErr?.message)
      try {
        art = new Artplayer({ ...artOptions, settings: [] })
      } catch (fatalErr) {
        console.error('[StreamPlayer] Fatal Artplayer init error:', fatalErr)
        throw fatalErr
      }
    }

    artRef.current = art
    if (hls && art && !art.hls) {
      art.hls = hls
    }
    setArtPlayerEl(art.template?.$player || art.template?.$container || el.current)

    // Black-screen startup watchdog: if no video frame decodes within 14s, auto-shift to next server
    let hasRenderedFrame = false
    let errorReported = false
    const reportFatalOnce = (err) => {
      if (dead || errorReported) return
      errorReported = true
      if (startupWatchdog) {
        clearTimeout(startupWatchdog)
        startupWatchdog = null
      }
      onError?.(err)
    }
    const markFrameReady = () => {
      hasRenderedFrame = true
      setMkvAppNotice(false)
      if (startupWatchdog) {
        clearTimeout(startupWatchdog)
        startupWatchdog = null
      }
    }
    const startupTimeoutMs = isMoonServer ? 45000 : 12000
    let startupWatchdog = setTimeout(() => {
      if (dead || hasRenderedFrame) return
      const v = art?.video
      if (v && (v.readyState >= 2 || v.videoWidth > 0 || v.currentTime > 0 || (v.buffered && v.buffered.length > 0))) {
        markFrameReady()
        return
      }
      console.warn('[StreamPlayer] Startup black-screen timeout')
      try { hls?.destroy() } catch {}
      reportFatalOnce({ type: 'STARTUP_TIMEOUT', message: 'Stream timed out before video frame rendered' })
    }, startupTimeoutMs)
    art.__startupWatchdog = startupWatchdog

    // Keep Artplayer responsive to mobile orientation changes, fullscreen toggles, and window resizes
    const handleResize = () => {
      if (art && !art.isDestroy) {
        try { art.resize() } catch {}
        applyAspectMode(currentAspect, false)
      }
    }
    const handleAspectHotkey = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return
      if (!e.metaKey && !e.ctrlKey && !e.altKey && (e.key === 'a' || e.key === 'A')) {
        e.preventDefault()
        cycleAspectMode()
      }
    }
    window.addEventListener('resize', handleResize)
    window.addEventListener('orientationchange', handleResize)
    document.addEventListener('fullscreenchange', handleResize)
    window.addEventListener('keydown', handleAspectHotkey)
    let ro = null
    if (typeof ResizeObserver !== 'undefined' && el.current) {
      ro = new ResizeObserver(() => {
        handleResize()
      })
      ro.observe(el.current)
    }

    art.on('ready', () => {
      handleResize()
      applyAspectMode(currentAspect, false)
      applyBrightnessMode(currentBrightness, false)
      attemptAutoplay()
    })
    art.on('video:loadeddata', () => {
      markFrameReady()
      attemptAutoplay()
    })
    art.on('video:canplay', () => {
      markFrameReady()
      attemptAutoplay()
    })
    art.on('video:playing', () => {
      hasStartedPlayback = true
      markFrameReady()
      setIsPaused(false)
      onPauseChange?.(false)
    })
    art.on('video:loadedmetadata', () => {
      handleResize()
      applyBrightnessMode(currentBrightness, false)
      if (art?.video?.videoWidth > 0) markFrameReady()
    })

    art.on('error', (err) => {
      if (dead) return
      console.warn('[StreamPlayer] Artplayer error event:', err)
      reportFatalOnce(err)
    })
    art.on('video:error', (e) => {
      if (dead) return
      console.warn('[StreamPlayer] Video element error event:', e)
      reportFatalOnce(e)
    })

    // Ensure fullscreen toggles expand the entire .watchPlayer UI so all controls, overlays, and drawer remain visible
    try {
      Object.defineProperty(art, 'fullscreen', {
        get() {
          return Boolean(document.fullscreenElement)
        },
        set(val) {
          const target = el.current?.closest('.watchPlayer') || el.current
          if (val) {
            if (!document.fullscreenElement) {
              target?.requestFullscreen?.().catch(() => {})
            }
          } else {
            if (document.fullscreenElement) {
              document.exitFullscreen?.().catch(() => {})
            }
          }
        },
        configurable: true,
      })
    } catch {}

    if (playerRef) {
      playerRef.current = {
        seek(time) {
          if (art && typeof time === 'number' && !isNaN(time)) {
            art.currentTime = time
            if (art.notice) {
              art.notice.show = 'Skipped'
            }
          }
        },
        getCurrentTime() {
          return art?.currentTime || 0
        },
        getDuration() {
          return art?.duration || 0
        },
      }
    }

    // Load subtitle asynchronously in background without delaying video
    const activeCustom = uploadedSubsRef.current?.[0]
    if (activeCustom?.url) {
      if (art) {
        art.subtitle.switch(activeCustom.url, { name: activeCustom.name, type: 'vtt' })
        art.subtitle.show = true
      }
    } else if (englishSub?.url) {
      loadSub(englishSub.url).then((subUrl) => {
        if (!dead && art && subUrl && !userSelectedOff) {
          art.subtitle.switch(subUrl, { name: englishSub.label || 'English', type: 'vtt' })
          art.subtitle.show = true
          if (subUrl.startsWith('blob:')) blobs.push(subUrl)
        }
      }).catch(() => {})
    }

    asyncSubsHandlerRef.current = (nextSubtitles) => {
      if (dead || !art) return
      const nextRaw = (nextSubtitles || []).filter((s) => s?.url && !/\.zip(\?|$)/i.test(s.url))
      if (
        nextRaw.length === rawSubs.length &&
        nextRaw.every((t, i) => t.url === rawSubs[i]?.url)
      ) {
        return
      }
      rawSubs = nextRaw
      englishSub = rawSubs.find((t) => /en/i.test(t.lang || t.label)) || rawSubs[0]

      const hasCustom = Boolean(uploadedSubsRef.current?.length)
      if (!hasCustom && !userSelectedOff && !currentSelectedSubUrl && englishSub?.url) {
        currentSelectedSubUrl = englishSub.url
        selectedRawSubUrl = englishSub.url
        activeSubTooltip = englishSub.label || 'English'
        updateSubtitlesSetting(currentSelectedSubUrl)
        const targetEng = englishSub
        loadSub(targetEng.url).then((subUrl) => {
          if (!dead && art && subUrl && !userSelectedOff && selectedRawSubUrl === targetEng.url) {
            art.subtitle.switch(subUrl, { name: targetEng.label || 'English', type: 'vtt' })
            art.subtitle.show = true
            if (subUrl.startsWith('blob:')) blobs.push(subUrl)
          }
        }).catch(() => {})
      } else {
        updateSubtitlesSetting(currentSelectedSubUrl)
      }
    }

    let lastReportedSec = -1
    art.on('video:timeupdate', () => {
      const cur = art.currentTime || 0
      let dur = art.duration && isFinite(art.duration) ? art.duration : 0
      if (is4KStream && propDurationSec > 0 && Math.abs(dur - propDurationSec) > 1) {
        dur = propDurationSec
      }
      lastTimeRef.current = cur
      const sec = Math.floor(cur)

      // TheIntroDB Auto-Skip execution
      if (cur > 0) {
        const canAutoIntro = (() => {
          try { return localStorage.getItem('4movie.auto_skip_intro') === 'true' } catch { return false }
        })()
        if (canAutoIntro && introData?.intro && cur >= introData.intro.start && cur < introData.intro.end - 1) {
          art.currentTime = introData.intro.end
          if (art.notice) art.notice.show = 'Auto-skipped Intro (TheIntroDB)'
          return
        }

        const canAutoRecap = (() => {
          try { return localStorage.getItem('4movie.auto_skip_recap') === 'true' } catch { return false }
        })()
        if (canAutoRecap && introData?.recap && cur >= introData.recap.start && cur < introData.recap.end - 1) {
          art.currentTime = introData.recap.end
          if (art.notice) art.notice.show = 'Auto-skipped Recap (TheIntroDB)'
          return
        }

        const canAutoPreview = (() => {
          try { return localStorage.getItem('4movie.auto_skip_preview') === 'true' } catch { return false }
        })()
        if (canAutoPreview && introData?.preview && cur >= introData.preview.start && (!introData.preview.end || cur < introData.preview.end - 1)) {
          art.currentTime = introData.preview.end || (dur > 60 ? dur - 1 : cur + 30)
          if (art.notice) art.notice.show = 'Auto-skipped Preview (TheIntroDB)'
          return
        }
      }

      if (sec !== lastReportedSec) {
        lastReportedSec = sec
        onTime?.({ current: cur, duration: dur })
      }
      if (dur > 0) {
        setVideoDuration(dur)
      }
      if (dur > 10 && cur >= dur - 0.4) {
        setIsPaused(false)
        onPauseChange?.(false)
        onEnded?.()
      }
    })
    art.on('video:ended', () => {
      setIsPaused(false)
      onPauseChange?.(false)
      onEnded?.()
    })

    art.on('play', () => {
      if (dead) return
      hasStartedPlayback = true
      setIsPaused(false)
      onPauseChange?.(false)
      onActivity?.(false)
    })

    art.on('pause', () => {
      if (dead) return
      if (!hasStartedPlayback) return
      const cur = art.currentTime || 0
      let dur = art.duration && isFinite(art.duration) ? art.duration : 0
      if (is4KStream && propDurationSec > 0 && Math.abs(dur - propDurationSec) > 1) {
        dur = propDurationSec
      }
      if (!art.ended) {
        setIsPaused(true)
        setVideoTime(cur)
        if (dur > 0) setVideoDuration(dur)
        onPauseChange?.(true)
        onActivity?.(true)
      }
    })

    art.on('seek', (time) => {
      if (dead) return
      if (typeof time === 'number' && !isNaN(time)) {
        lastTimeRef.current = time
      }
      setVideoTime(time)
    })

    // YouTube-style Precision Fine-Scrubbing (pull up while dragging progress bar for 0.4s/px ruler)
    let cleanupScrubListeners = null
    const progressEl = art.template?.$progress
    if (progressEl) {
      let dragging = false
      let fineMode = false
      let moved = false
      let anchorX = 0
      let anchorY = 0
      let fineAnchorX = 0
      let fineAnchorSec = 0
      let startSec = 0
      let targetSec = 0
      let suppressProgressClickUntil = 0

      const clampTime = (sec, dur) => {
        if (!dur || !isFinite(dur)) return Math.max(0, sec)
        return Math.min(Math.max(0, sec), dur)
      }

      const getBarTimeFromX = (clientX, dur) => {
        const rect = progressEl.getBoundingClientRect()
        if (!rect.width || !dur || !isFinite(dur)) return { sec: 0, pct: 0 }
        const pct = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
        return { sec: pct * dur, pct }
      }

      const getPoint = (ev) => {
        const t = ev.touches?.[0] || ev.changedTouches?.[0]
        return t ? { x: t.clientX, y: t.clientY } : { x: ev.clientX, y: ev.clientY }
      }

      const updateVisualBar = (sec, dur, isFine, clientX) => {
        const pct = dur > 0 && isFinite(dur) ? Math.min(1, Math.max(0, sec / dur)) : 0
        progressEl.classList.add('is-scrubbing')
        try {
          art.emit('setBar', 'played', pct)
          art.emit('setBar', 'hover', pct)
        } catch {}
        onActivity?.(true)
        if (art.controls) art.controls.show = true
        setScrubHud({
          active: true,
          fine: isFine,
          time: sec,
          delta: sec - startSec,
          pct: pct * 100,
          offsetPx: isFine ? clientX - fineAnchorX : 0,
        })
      }

      const onPointerStart = (ev) => {
        if (ev.type === 'mousedown' && ev.button !== 0) return
        const dur = Number(art.duration || art.video?.duration || 0)
        if (!dur || !isFinite(dur)) return
        const pt = getPoint(ev)
        dragging = true
        fineMode = false
        moved = false
        anchorX = pt.x
        anchorY = pt.y
        startSec = Number(art.currentTime || art.video?.currentTime || 0)
        const initial = getBarTimeFromX(pt.x, dur)
        targetSec = initial.sec
        // Let normal single clicks fall through unless dragged or fine-scrubbed
        if (ev.type === 'touchstart') {
          ev.stopPropagation()
          updateVisualBar(targetSec, dur, false, pt.x)
        }
      }

      const onPointerMove = (ev) => {
        if (!dragging) return
        const dur = Number(art.duration || art.video?.duration || 0)
        if (!dur || !isFinite(dur)) return
        const pt = getPoint(ev)
        const dx = Math.abs(pt.x - anchorX)
        const pullUp = anchorY - pt.y
        if (dx > 4 || Math.abs(pullUp) > 4) {
          moved = true
        }

        if (!fineMode && pullUp >= 26) {
          fineMode = true
          fineAnchorX = pt.x
          fineAnchorSec = targetSec
        } else if (fineMode && pullUp < 10) {
          fineMode = false
        }

        if (fineMode || ev.type === 'touchmove') {
          ev.stopImmediatePropagation?.()
          ev.stopPropagation()
          if (ev.cancelable) ev.preventDefault()
        }

        if (fineMode) {
          // Precision fine-scrubbing: 0.4s per horizontal pixel (~90s across ruler)
          targetSec = clampTime(fineAnchorSec + (pt.x - fineAnchorX) * 0.4, dur)
          updateVisualBar(targetSec, dur, true, pt.x)
        } else if (moved) {
          const coarse = getBarTimeFromX(pt.x, dur)
          targetSec = coarse.sec
          updateVisualBar(targetSec, dur, false, pt.x)
        }
      }

      const onPointerEnd = (ev) => {
        if (!dragging) return
        const wasFineOrMoved = fineMode || moved || ev.type === 'touchend'
        dragging = false
        fineMode = false
        progressEl.classList.remove('is-scrubbing')
        setScrubHud((prev) => (prev.active ? { ...prev, active: false, fine: false } : prev))

        if (wasFineOrMoved) {
          suppressProgressClickUntil = Date.now() + 300
          const dur = Number(art.duration || art.video?.duration || 0)
          const finalSec = clampTime(targetSec, dur)
          try {
            art.currentTime = finalSec
            lastTimeRef.current = finalSec
            setVideoTime(finalSec)
          } catch {}
          if (ev.type === 'touchend' && ev.cancelable) {
            ev.preventDefault()
          }
        }
      }

      const onProgressClickCapture = (ev) => {
        if (Date.now() < suppressProgressClickUntil) {
          ev.stopImmediatePropagation?.()
          ev.stopPropagation()
          ev.preventDefault()
        }
      }

      progressEl.addEventListener('click', onProgressClickCapture, true)
      progressEl.addEventListener('mousedown', onPointerStart, true)
      progressEl.addEventListener('touchstart', onPointerStart, { capture: true, passive: true })
      window.addEventListener('mousemove', onPointerMove, true)
      window.addEventListener('mouseup', onPointerEnd, true)
      window.addEventListener('touchmove', onPointerMove, { capture: true, passive: false })
      window.addEventListener('touchend', onPointerEnd, { capture: true, passive: false })
      window.addEventListener('touchcancel', onPointerEnd, true)

      cleanupScrubListeners = () => {
        progressEl.removeEventListener('click', onProgressClickCapture, true)
        progressEl.removeEventListener('mousedown', onPointerStart, true)
        progressEl.removeEventListener('touchstart', onPointerStart, true)
        window.removeEventListener('mousemove', onPointerMove, true)
        window.removeEventListener('mouseup', onPointerEnd, true)
        window.removeEventListener('touchmove', onPointerMove, true)
        window.removeEventListener('touchend', onPointerEnd, true)
        window.removeEventListener('touchcancel', onPointerEnd, true)
      }
    }

    // Forward player interactions (tap, click, controls toggle) to parent
    art.on('control', (visible) => {
      onActivity?.(visible)
    })
    art.on('click', () => onActivity?.(true))
    art.on('hover', (state) => {
      if (state) onActivity?.(true)
    })
    art.on('video:click', () => onActivity?.(true))
    art.on('mask:click', () => onActivity?.(true))

    // Playback stall & buffer freeze watchdog
    let stallWatchdogTimer = null
    let lastPlaybackProgress = Date.now()
    let lastProgressPos = -1
    let stallRecoveryAttempted = false

    const resetStallWatchdog = () => {
      lastPlaybackProgress = Date.now()
      stallRecoveryAttempted = false
    }

    const checkPlaybackStall = () => {
      if (dead) return
      const videoEl = art?.video
      if (!videoEl || videoEl.paused || videoEl.seeking || videoEl.ended) {
        resetStallWatchdog()
        return
      }

      const curPos = videoEl.currentTime || 0
      if (Math.abs(curPos - lastProgressPos) > 0.3) {
        lastProgressPos = curPos
        lastPlaybackProgress = Date.now()
        stallRecoveryAttempted = false
        return
      }

      const stalledDuration = Date.now() - lastPlaybackProgress
      const activeSrc = String(videoEl.currentSrc || videoEl.src || '')
      const isR2Direct = activeSrc.includes('.r2.dev/') || activeSrc.includes('cdn.4movie.sbs/')
      const stallRecoverMs = isMoonServer || isR2Direct ? 16000 : 14000
      const stallFailMs = isMoonServer || isR2Direct ? 60000 : 45000
      if (stalledDuration > stallRecoverMs && !stallRecoveryAttempted) {
        stallRecoveryAttempted = true
        console.warn('[StreamPlayer] Video playback stalled, nudging loader…')
        try {
          if (art?.notice) art.notice.show = 'Buffering slow — recovering stream…'
          if (hls) {
            hls.startLoad()
          } else if (videoEl.paused === false) {
            videoEl.play().catch(() => {})
          }
        } catch {}
      } else if (stalledDuration > stallFailMs) {
        // Don't kick active R2 self-hosted playback straight into an embed on a brief network dip
        if (isR2Direct && curPos > 5) {
          console.warn('[StreamPlayer] R2 playback stalled mid-movie, retrying gently at', curPos)
          lastPlaybackProgress = Date.now()
          stallRecoveryAttempted = false
          try {
            if (hls) hls.startLoad()
            else {
              videoEl.load()
              videoEl.currentTime = curPos
              videoEl.play().catch(() => {})
            }
          } catch {}
          return
        }
        console.warn('[StreamPlayer] Video playback stalled too long without progress, triggering fallback:', curPos)
        if (stallWatchdogTimer) clearInterval(stallWatchdogTimer)
        if (hls) {
          try { hls.destroy() } catch {}
        }
        onError?.({ type: 'STALL_TIMEOUT', message: 'Stream playback stalled and could not recover' })
      }
    }

    stallWatchdogTimer = setInterval(checkPlaybackStall, 2500)
    art.on('video:waiting', () => {
      // Mark stall timestamp if not already marked
      if (!stallRecoveryAttempted && Date.now() - lastPlaybackProgress < 1000) {
        lastPlaybackProgress = Date.now()
      }
    })
    art.on('video:playing', resetStallWatchdog)
    art.on('video:seeking', resetStallWatchdog)
    // Drag & drop subtitle file directly onto player
    let dragCounter = 0
    let dropOverlay = null

    const isSubFile = (fileName) => /\.(srt|vtt|ass|sub|txt)$/i.test(fileName || '')

    const handleDragEnter = (e) => {
      e.preventDefault()
      e.stopPropagation()
      dragCounter++
      if (dragCounter === 1 && el.current) {
        if (!dropOverlay) {
          dropOverlay = document.createElement('div')
          dropOverlay.className = 'art-drop-sub-overlay'
          dropOverlay.innerHTML = `
            <div style="background:rgba(15,15,20,0.92);backdrop-filter:blur(12px);border:2px dashed #38bdf8;border-radius:18px;padding:26px 36px;text-align:center;color:#fff;pointer-events:none;box-shadow:0 20px 50px rgba(0,0,0,0.6);">
              <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2" style="margin:0 auto 12px;display:block;"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
              <div style="font-weight:700;font-size:16px;letter-spacing:0.5px;">Drop Subtitle File to Load</div>
              <div style="font-size:12px;color:#94a3b8;margin-top:4px;">Supports .srt, .vtt, .ass, .sub</div>
            </div>
          `
          dropOverlay.style.cssText = 'position:absolute;inset:0;z-index:999999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.65);pointer-events:none;transition:opacity 0.2s;'
          el.current.appendChild(dropOverlay)
        }
        dropOverlay.style.display = 'flex'
      }
    }

    const handleDragLeave = (e) => {
      e.preventDefault()
      e.stopPropagation()
      dragCounter--
      if (dragCounter <= 0) {
        dragCounter = 0
        if (dropOverlay) dropOverlay.style.display = 'none'
      }
    }

    const handleDragOver = (e) => {
      e.preventDefault()
      e.stopPropagation()
    }

    const handleDrop = (e) => {
      e.preventDefault()
      e.stopPropagation()
      dragCounter = 0
      if (dropOverlay) dropOverlay.style.display = 'none'
      const file = e.dataTransfer?.files?.[0]
      if (file) {
        if (isSubFile(file.name)) {
          processSubtitleFile(file)
        } else if (art) {
          art.notice.show = 'Please drop a .srt or .vtt subtitle file'
        }
      }
    }

    const playerContainer = el.current
    if (playerContainer) {
      playerContainer.addEventListener('dragenter', handleDragEnter)
      playerContainer.addEventListener('dragleave', handleDragLeave)
      playerContainer.addEventListener('dragover', handleDragOver)
      playerContainer.addEventListener('drop', handleDrop)
    }

    return () => {
      dead = true
      if (mseAbort) {
        try { mseAbort.abort() } catch {}
      }
      if (playerContainer) {
        playerContainer.removeEventListener('dragenter', handleDragEnter)
        playerContainer.removeEventListener('dragleave', handleDragLeave)
        playerContainer.removeEventListener('dragover', handleDragOver)
        playerContainer.removeEventListener('drop', handleDrop)
      }
      if (subFileInput?.parentNode) {
        subFileInput.parentNode.removeChild(subFileInput)
      }
      if (dropOverlay?.parentNode) {
        dropOverlay.parentNode.removeChild(dropOverlay)
      }
      if (startupWatchdog) clearTimeout(startupWatchdog)
      if (stallWatchdogTimer) clearInterval(stallWatchdogTimer)
      cleanupScrubListeners?.()
      removeUnmuteListeners()
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('orientationchange', handleResize)
      document.removeEventListener('fullscreenchange', handleResize)
      window.removeEventListener('keydown', handleAspectHotkey)
      if (ro) {
        try { ro.disconnect() } catch {}
      }
      if (playerRef) {
        playerRef.current = null
      }
      try {
        if (document.pictureInPictureElement) {
          document.exitPictureInPicture().catch(() => {})
        }
      } catch {}

      // 1. Immediately stop HLS loading, detach and destroy
      if (hls) {
        try {
          hls.stopLoad()
          hls.detachMedia()
          hls.destroy()
        } catch {}
        hls = null
      }

      // 2. Pause, mute and clear all video and audio elements to prevent ghost/overlapping playback
      const allMedia = (containerRef.current || el.current)?.querySelectorAll('video, audio') || []
      allMedia.forEach((m) => {
        try {
          m.pause()
          m.muted = true
          m.removeAttribute('src')
          m.srcObject = null
          m.load()
        } catch {}
      })
      const video = art?.video || el.current?.querySelector('video')
      if (video) {
        try {
          video.pause()
          video.muted = true
          video.removeAttribute('src')
          video.srcObject = null
          video.load()
        } catch {}
      }

      // 3. Destroy Artplayer instance
      if (art) {
        try {
          art.destroy(true)
        } catch {}
        art = null
      }

      // 4. Wipe container element completely
      if (el.current) {
        el.current.innerHTML = ''
      }

      asyncSubsHandlerRef.current = null
      artRef.current = null
      setArtPlayerEl(null)
      blobs.forEach((b) => URL.revokeObjectURL(b))
    }
  }, [url])

  // Dynamically update Artplayer Subtitles selector & default English track when async subtitles arrive
  useEffect(() => {
    asyncSubsHandlerRef.current?.(subtitles)
  }, [subtitles])

  // Dynamically update timeline highlight markers on Artplayer scrubber when TheIntroDB data arrives
  useEffect(() => {
    if (!artRef.current) return
    const art = artRef.current
    const list = []
    if (introData?.intro) {
      list.push({ time: introData.intro.start, text: `Intro (${formatSecs(introData.intro.start)})`, color: '#f59e0b' })
      list.push({ time: introData.intro.end, text: `Intro End (${formatSecs(introData.intro.end)})`, color: '#f59e0b' })
    }
    if (introData?.recap) {
      list.push({ time: introData.recap.start, text: `Recap (${formatSecs(introData.recap.start)})`, color: '#38bdf8' })
      list.push({ time: introData.recap.end, text: `Recap End (${formatSecs(introData.recap.end)})`, color: '#38bdf8' })
    }
    if (introData?.credits?.start) {
      list.push({ time: introData.credits.start, text: `Credits (${formatSecs(introData.credits.start)})`, color: '#c084fc' })
    }
    if (introData?.preview?.start) {
      list.push({ time: introData.preview.start, text: `Preview (${formatSecs(introData.preview.start)})`, color: '#fb7185' })
    }
    art.option.highlight = list

    const dur = art.duration || 0
    const m = art.template?.$progress?.querySelector('.art-progress-highlight')
    if (m && dur > 0) {
      m.innerHTML = ''
      list.forEach((item) => {
        const left = Math.min(Math.max((item.time / dur) * 100, 0), 100)
        const span = document.createElement('span')
        span.dataset.text = item.text
        span.dataset.time = String(item.time)
        span.style.left = `${left}%`
        span.style.backgroundColor = item.color || '#fff'
        m.appendChild(span)
      })
    }
  }, [introData])

  // Mobile Double-tap 10s Seek Gesture Effect (works across left/right zones + rapid +10/+20/+30 combos)
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    let startX = 0
    let startY = 0
    let startTime = 0
    let touchIgnored = false
    let lastTouchEndAt = 0

    const isInteractiveTarget = (target) =>
      Boolean(
        target?.closest?.(
          '.art-bottom, .art-controls, .art-settings, .art-contextmenu, .sm7Overlay, .sm7Panel, .watchBar, .netflixSkipBtn, .autoNextCard, .unified-watch-episodes-panel, .playerPausedContent, button, select, input, a'
        )
      )

    const onTouchStart = (e) => {
      if (e.touches.length !== 1) {
        touchIgnored = true
        return
      }
      touchIgnored = isInteractiveTarget(e.target)
      if (touchIgnored) return

      const touch = e.touches[0]
      startX = touch.clientX
      startY = touch.clientY
      startTime = Date.now()
      wasSwipingRef.current = false

      const lastTap = lastTapRef.current
      if (!lastTap || Date.now() - lastTap.time >= 380) {
        preTapPausedRef.current = Boolean(artRef.current?.video?.paused)
      }
    }

    const onTouchMove = (e) => {
      if (touchIgnored || e.touches.length !== 1) return
      const touch = e.touches[0]
      if (Math.abs(touch.clientX - startX) > 22 || Math.abs(touch.clientY - startY) > 22) {
        wasSwipingRef.current = true
      }
    }

    const applySeekDelta = (side) => {
      const inst = artRef.current
      if (!inst) return
      const step = p1SkipByRef.current || 10
      const cur = Number(inst.currentTime || inst.video?.currentTime || 0)
      const dur = Number(inst.duration || inst.video?.duration || 0)
      if (side === 'left') {
        const nextTime = Math.max(cur - step, 0)
        inst.currentTime = nextTime
        lastTimeRef.current = nextTime
      } else {
        const targetTime = cur + step
        const nextTime = dur > 0 && isFinite(dur) ? Math.min(targetTime, dur) : targetTime
        inst.currentTime = nextTime
        lastTimeRef.current = nextTime
      }

      // Accumulate rapid taps (+10s -> +20s -> +30s / -10s -> -20s)
      const combo = seekComboRef.current
      if (combo.timer) clearTimeout(combo.timer)
      const nextTotal = combo.side === side ? combo.total + step : step
      combo.side = side
      combo.total = nextTotal
      combo.timer = setTimeout(() => {
        combo.side = null
        combo.total = 0
        combo.timer = null
      }, 750)
      triggerSeekRipple(side, side === 'left' ? `-${nextTotal}s` : `+${nextTotal}s`)

      // Prevent Tap #1 / delayed click from leaving the player paused during a double-tap seek
      const keepPlayingAfterSeek = () => {
        if (preTapPausedRef.current) return
        if (inst.video?.paused) {
          inst.play?.().catch(() => {})
        }
        setIsPaused(false)
        onPauseChange?.(false)
      }
      keepPlayingAfterSeek()
      setTimeout(keepPlayingAfterSeek, 80)
    }

    const stopSuppressedClick = (e) => {
      const now = Date.now()
      if (wasSwipingRef.current || now < suppressClickUntilRef.current) {
        e.stopImmediatePropagation?.()
        e.stopPropagation()
        e.preventDefault()
        return
      }
      // On touchscreens reporting a desktop UA (e.g. iPadOS Safari), match mobile behavior:
      // keep single-tap showing controls instead of letting ArtPlayer pause on Tap #1 of a double-tap.
      if (now - lastTouchEndAt < 450 && e.target?.closest?.('.art-video, .art-mask') && !isInteractiveTarget(e.target)) {
        e.stopImmediatePropagation?.()
        e.stopPropagation()
        onActivity?.(true)
        if (artRef.current) artRef.current.controls.show = !artRef.current.controls.show
      }
    }

    const onTouchEnd = (e) => {
      if (touchIgnored) return
      const now = Date.now()
      lastTouchEndAt = now
      const elapsed = now - startTime
      const touch = e.changedTouches?.[0]
      if (!touch || elapsed >= 320) return

      const deltaX = Math.abs(touch.clientX - startX)
      const deltaY = Math.abs(touch.clientY - startY)
      if (deltaX >= 22 || deltaY >= 22) return

      const rect = container.getBoundingClientRect()
      if (!rect.width) return
      const relX = (touch.clientX - rect.left) / rect.width
      const side = relX < 0.42 ? 'left' : relX > 0.58 ? 'right' : null
      if (!side) {
        lastTapRef.current = null
        return
      }

      const comboActive = seekComboRef.current.side === side && seekComboRef.current.timer
      const lastTap = lastTapRef.current
      const isDoubleTap =
        lastTap &&
        now - lastTap.time < 380 &&
        lastTap.side === side &&
        Math.abs(touch.clientX - lastTap.x) < 85 &&
        Math.abs(touch.clientY - lastTap.y) < 85

      if (isDoubleTap || comboActive) {
        if (e.cancelable) e.preventDefault()
        suppressClickUntilRef.current = now + 700
        lastTapRef.current = { time: now, x: touch.clientX, y: touch.clientY, side }
        applySeekDelta(side)
      } else {
        lastTapRef.current = { time: now, x: touch.clientX, y: touch.clientY, side }
      }
    }

    const onTouchCancel = () => {
      touchIgnored = false
      wasSwipingRef.current = false
    }

    container.addEventListener('click', stopSuppressedClick, true)
    container.addEventListener('dblclick', stopSuppressedClick, true)
    container.addEventListener('touchstart', onTouchStart, { passive: true })
    container.addEventListener('touchmove', onTouchMove, { passive: true })
    container.addEventListener('touchend', onTouchEnd, { passive: false })
    container.addEventListener('touchcancel', onTouchCancel, { passive: true })

    return () => {
      container.removeEventListener('click', stopSuppressedClick, true)
      container.removeEventListener('dblclick', stopSuppressedClick, true)
      container.removeEventListener('touchstart', onTouchStart)
      container.removeEventListener('touchmove', onTouchMove)
      container.removeEventListener('touchend', onTouchEnd)
      container.removeEventListener('touchcancel', onTouchCancel)
      if (seekComboRef.current.timer) {
        clearTimeout(seekComboRef.current.timer)
        seekComboRef.current.timer = null
      }
    }
  }, [triggerSeekRipple, onPauseChange, onActivity])

  // Paused Screen Metadata & Time Left calculation
  const metaParts = []
  if (episodeLabel) {
    metaParts.push(episodeLabel)
  } else if (year) {
    metaParts.push(year)
  }
  const durMins = runtime || (videoDuration > 0 ? Math.round(videoDuration / 60) : 0)
  if (durMins > 0) {
    const h = Math.floor(durMins / 60)
    const m = durMins % 60
    metaParts.push(h > 0 ? (m > 0 ? `${h}h ${m}m` : `${h}h`) : `${m}m`)
  }
  const metaText = metaParts.join(' · ')

  const timeLeftSecs = Math.max((videoDuration || 0) - (videoTime || 0), 0)
  const formatTimeLeft = (secs) => {
    if (!secs || secs <= 0) return ''
    const h = Math.floor(secs / 3600)
    const m = Math.floor((secs % 3600) / 60)
    if (h > 0) {
      return `${h}h ${m}m left`
    }
    if (m > 0) {
      return `${m}m left`
    }
    return `${Math.floor(secs)}s left`
  }
  const timeLeftText = formatTimeLeft(timeLeftSecs)

  return (
    <div
      ref={containerRef}
      className="streamPlayerContainer"
      onClickCapture={(e) => {
        if (wasSwipingRef.current || Date.now() < suppressClickUntilRef.current) {
          e.stopPropagation()
          e.preventDefault()
        }
      }}
    >
      <div ref={el} className="streamPlayer" />

      {/* Netflix / ThugTV Style Paused Screen Overlay */}
      {isPaused && (() => {
        const overlay = (
          <div
            className="playerPausedOverlay"
            onClick={() => {
              artRef.current?.play?.()
              setIsPaused(false)
              onPauseChange?.(false)
            }}
          >
            <div
              className="playerPausedContent"
              onClick={(e) => e.stopPropagation()}
            >
              <span className="playerPausedBadge">Paused</span>
              <h2 className="playerPausedTitle">{mainTitle || title}</h2>
              {metaText ? <p className="playerPausedMeta">{metaText}</p> : null}
              <div className="playerPausedActions">
                <button
                  type="button"
                  className="playerPausedResumeBtn"
                  onClick={(e) => {
                    e.stopPropagation()
                    artRef.current?.play?.()
                    setIsPaused(false)
                    onPauseChange?.(false)
                  }}
                  title="Resume Playback (Space)"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
                    <polygon points="6 3 20 12 6 21 6 3" />
                  </svg>
                  <span>Resume</span>
                </button>

                <button
                  type="button"
                  className="playerPausedRestartBtn"
                  onClick={(e) => {
                    e.stopPropagation()
                    if (artRef.current) {
                      artRef.current.currentTime = 0
                      artRef.current.play?.()
                    }
                    setIsPaused(false)
                    onPauseChange?.(false)
                  }}
                  title="Start over from beginning"
                >
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="1 4 1 10 7 10" />
                    <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
                  </svg>
                  <span>Start over</span>
                </button>

                {timeLeftText ? (
                  <span className="playerPausedTimeLeft">{timeLeftText}</span>
                ) : null}
              </div>
            </div>
          </div>
        )

        return artPlayerEl ? createPortal(overlay, artPlayerEl) : overlay
      })()}

      {/* YouTube Precision Fine-Scrubbing Ruler HUD */}
      {scrubHud.active && (() => {
        const clampedLeft = Math.min(86, Math.max(14, scrubHud.pct))
        const absDelta = Math.abs(Math.round(scrubHud.delta))
        const dSign = scrubHud.delta >= 0 ? '+' : '-'
        const dm = Math.floor(absDelta / 60)
        const ds = absDelta % 60
        const deltaStr = dm > 0 ? `${dSign}${dm}m ${ds < 10 ? '0' : ''}${ds}s` : `${dSign}${ds}s`
        const tickShift = ((scrubHud.time * 2.5) % 14)
        return (
          <div
            className={`fineScrubHud ${scrubHud.fine ? 'is-fine' : ''}`}
            style={{ left: `${clampedLeft}%` }}
          >
            <div className="fineScrubTop">
              <span className="fineScrubTime">{formatSecs(scrubHud.time)}</span>
              {absDelta > 0 && <span className="fineScrubDelta">{deltaStr}</span>}
            </div>
            <div className="fineScrubSub">
              {scrubHud.fine ? 'Fine scrubbing · Slide to adjust' : 'Pull up for fine scrubbing'}
            </div>
            {scrubHud.fine && (
              <div className="fineScrubRuler" aria-hidden="true">
                <div
                  className="fineScrubTicks"
                  style={{ transform: `translateX(${-tickShift}px)` }}
                >
                  {Array.from({ length: 21 }).map((_, idx) => (
                    <span key={idx} className={idx % 5 === 0 ? 'tick is-tall' : 'tick'} />
                  ))}
                </div>
                <span className="fineScrubCenterPin" />
              </div>
            )}
          </div>
        )
      })()}

      {/* Double-Tap 10s Seek Ripple */}
      {seekRipple.visible && (
        <div className={`seekRipple is-${seekRipple.side}`}>
          {seekRipple.side === 'left' ? (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
              <polygon points="11 19 2 12 11 5 11 19"/>
              <polygon points="22 19 13 12 22 5 22 19"/>
            </svg>
          ) : (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
              <polygon points="13 19 22 12 13 5 13 19"/>
              <polygon points="2 19 11 12 2 5 2 19"/>
            </svg>
          )}
          <span>{seekRipple.text}</span>
        </div>
      )}

      {/* 4K UHD Remux External Player Overlay (Infuse, IINA, VLC) - MOON ONLY */}
      {mkvAppNotice && is4KStream && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(8, 8, 12, 0.94)',
            backdropFilter: 'blur(16px)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
            color: '#fff',
            textAlign: 'center',
            fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          }}
        >
          <button
            type="button"
            onClick={() => setMkvAppNotice(false)}
            style={{
              position: 'absolute',
              top: '18px',
              right: '18px',
              background: 'rgba(255, 255, 255, 0.1)',
              border: 'none',
              color: '#94a3b8',
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '18px',
            }}
            aria-label="Close notice"
          >
            ✕
          </button>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '5px 12px',
              borderRadius: '999px',
              background: 'rgba(239, 68, 68, 0.15)',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              color: '#f87171',
              fontSize: '0.8rem',
              fontWeight: 700,
              letterSpacing: '0.05em',
              textTransform: 'uppercase',
              marginBottom: '14px',
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
            {is4KStream ? '4K UHD Master Stream (MKV Remux)' : 'Master Stream (MKV Container)'}
          </div>

          <h3 style={{ fontSize: '1.35rem', fontWeight: 800, margin: '0 0 8px 0', color: '#f8fafc' }}>
            External Media Player Recommended
          </h3>

          <p style={{ color: '#94a3b8', fontSize: '0.92rem', maxWidth: '440px', lineHeight: 1.55, margin: '0 0 22px 0' }}>
            {is4KStream
              ? 'This 4K release is an uncompressed master remux with Dolby Vision & Atmos audio. Safari and web browsers do not support MKV containers natively. Stream it directly in your favorite player:'
              : 'This high-definition stream uses a Matroska (.mkv) container. Safari and certain web browsers do not support MKV containers natively. Stream it directly in your favorite player or switch to Chrome/Firefox:'}
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', justifyContent: 'center', maxWidth: '440px', marginBottom: '20px' }}>
            <button
              type="button"
              onClick={() => {
                const directLink = targetStreamUrl.startsWith('/') ? `${window.location.origin}${targetStreamUrl}` : targetStreamUrl
                window.location.href = `infuse://x-callback-url/play?url=${encodeURIComponent(directLink)}`
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 18px',
                background: '#e50914',
                color: '#fff',
                border: 'none',
                borderRadius: '10px',
                fontSize: '0.88rem',
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '0 4px 14px rgba(229, 9, 20, 0.4)',
              }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8"/></svg>
              Play in Infuse (Apple / Mac)
            </button>

            <button
              type="button"
              onClick={() => {
                const directLink = targetStreamUrl.startsWith('/') ? `${window.location.origin}${targetStreamUrl}` : targetStreamUrl
                window.location.href = `iina://weblink?url=${encodeURIComponent(directLink)}`
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 18px',
                background: 'rgba(255, 255, 255, 0.1)',
                color: '#fff',
                border: '1px solid rgba(255, 255, 255, 0.2)',
                borderRadius: '10px',
                fontSize: '0.88rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>
              Play in IINA (macOS)
            </button>

            <button
              type="button"
              onClick={() => {
                const directLink = targetStreamUrl.startsWith('/') ? `${window.location.origin}${targetStreamUrl}` : targetStreamUrl
                window.location.href = `vlc://${directLink}`
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 18px',
                background: 'rgba(255, 255, 255, 0.1)',
                color: '#fff',
                border: '1px solid rgba(255, 255, 255, 0.2)',
                borderRadius: '10px',
                fontSize: '0.88rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="5 3 19 12 5 21 5 3"/><line x1="19" y1="5" x2="19" y2="19"/></svg>
              Play in VLC
            </button>

            <button
              type="button"
              onClick={async () => {
                const directLink = targetStreamUrl.startsWith('/') ? `${window.location.origin}${targetStreamUrl}` : targetStreamUrl
                try {
                  await navigator.clipboard.writeText(directLink)
                  alert(is4KStream ? 'Copied direct 4K stream URL to clipboard!' : 'Copied direct stream URL to clipboard!')
                } catch {}
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 18px',
                background: 'rgba(255, 255, 255, 0.06)',
                color: '#cbd5e1',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                borderRadius: '10px',
                fontSize: '0.88rem',
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              {is4KStream ? 'Copy 4K Link' : 'Copy Stream Link'}
            </button>
          </div>

          <div style={{ borderTop: '1px solid rgba(255, 255, 255, 0.1)', paddingTop: '16px', width: '100%', maxWidth: '400px' }}>
            <button
              type="button"
              onClick={() => {
                setMkvAppNotice(false)
                onSelectServer?.('castle')
              }}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#38bdf8',
                fontSize: '0.9rem',
                fontWeight: 600,
                cursor: 'pointer',
                textDecoration: 'underline',
              }}
            >
              ⇄ Watch inside browser instead (Switch to EARTH HD)
            </button>
          </div>
        </div>
      )}

      <input
        ref={p1UploadRef}
        type="file"
        accept=".srt,.vtt,.ass,.sub,.txt"
        style={{ display: 'none' }}
        onChange={async (e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          const text = await file.text()
          if (!text.trim()) return
          const vtt = srtToVtt(text) || text
          const blob = new Blob([vtt], { type: 'text/vtt' })
          const blobUrl = URL.createObjectURL(blob)
          const art = artRef.current
          if (art?.subtitle) {
            try {
              await art.subtitle.switch(blobUrl, { name: file.name, type: 'vtt' })
              art.subtitle.show = true
            } catch {}
          }
          setP1ActiveSubUrl(blobUrl)
          setP1ShowSubs(true)
          setP1Open(false)
        }}
      />

      {p1Open && (() => {
        const useDocked = Boolean(mobileDockSlot && !isFullscreenNow)
        const popover = (
          <PlayerSettingsPopover
            open={p1Open}
            docked={useDocked}
            view={p1View}
            openedFromCC={p1OpenedFromCC}
            onViewChange={setP1View}
            onClose={() => setP1Open(false)}
            qualityLabel={(() => {
              const isMoon = currentServer === 'hubcloud' || Boolean(currentTrack?.server && String(currentTrack.server).toUpperCase().includes('MOON'))
              if (!isMoon && /4k|2160/i.test(p1Quality)) return 'Auto'
              return p1Quality || 'Auto'
            })()}
            qualityOptions={(() => {
              const isMoon = currentServer === 'hubcloud' || Boolean(currentTrack?.server && String(currentTrack.server).toUpperCase().includes('MOON'))
              const baseTiers = isMoon
                ? ['Auto', '4K (2160p)', '1080p', '720p', '480p', '360p', '240p']
                : ['Auto', '1080p', '720p', '480p', '360p', '240p']
              const hlsRealHeights = (p1HlsLevels || []).filter((l) => l.height > 0).map((l) => `${l.height}p`)
              const merged = [...baseTiers]
              hlsRealHeights.forEach((lbl) => {
                if (!merged.some((m) => m.includes(lbl))) merged.push(lbl)
              })
              return merged.map((label) => ({ id: label, label }))
            })()}
            activeQuality={(() => {
              const isMoon = currentServer === 'hubcloud' || Boolean(currentTrack?.server && String(currentTrack.server).toUpperCase().includes('MOON'))
              if (!isMoon && /4k|2160/i.test(p1Quality)) return 'Auto'
              return p1Quality || 'Auto'
            })()}
            onSelectQuality={(opt) => {
              const nextQ = opt.label || 'Auto'
              setP1Quality(nextQ)
              if (applyQualityRef.current) {
                applyQualityRef.current(nextQ, artRef.current)
              } else {
                try { localStorage.setItem('streak_preferred_quality', nextQ) } catch {}
              }
            }}
            serverLabel={servers.find((s) => s.id === currentServer)?.name || currentServer || 'Default'}
            servers={(directServers?.length ? directServers : servers.filter((s) => !s?.isEmbed && s?.type !== 'iframe' && !/\(ads\)/i.test(s?.name || s?.label || ''))).filter((s) => s.id !== 'auto')}
            currentServer={currentServer}
            onSelectServer={onSelectServer}
            sourceTracks={tracks}
            currentTrack={currentTrack}
            onSelectSource={(t) => onSelectTrack?.(t)}
            audioTracks={getDistinctAudioTracks(tracks, currentTrack)}
            audioLabel={(() => {
              const raw = (currentTrack?.languageName || currentTrack?.languageLabel || currentTrack?.language || '').trim()
              if (!raw) return 'Default'
              const code = raw.toLowerCase()
              const EXTRA_ISO = { hin: 'Hindi', eng: 'English', tam: 'Tamil', tel: 'Telugu', ben: 'Bengali', mal: 'Malayalam', kan: 'Kannada', mar: 'Marathi', pan: 'Punjabi', urd: 'Urdu', spa: 'Spanish', fra: 'French', fre: 'French', deu: 'German', ger: 'German', ita: 'Italian', por: 'Portuguese', ara: 'Arabic', jpn: 'Japanese', kor: 'Korean', zho: 'Chinese', chi: 'Chinese', rus: 'Russian' }
              const mapped = EXTRA_ISO[code] || ISO639_MAP[code] || raw
              return mapped.length > 2 ? mapped.charAt(0).toUpperCase() + mapped.slice(1) : mapped.toUpperCase()
            })()}
            onSelectAudio={(t) => onSelectTrack?.(t)}
            subtitles={subtitles}
            activeSubUrl={p1ActiveSubUrl}
            showSubtitles={p1ShowSubs}
            onToggleSubtitles={(next) => {
              setP1ShowSubs(next)
              if (artRef.current?.subtitle) {
                try { artRef.current.subtitle.show = next } catch {}
              }
            }}
            onSelectSubtitle={async (sub) => {
              const art = artRef.current
              if (!sub) {
                setP1ShowSubs(false)
                setP1ActiveSubUrl('')
                if (art?.subtitle) {
                  try { art.subtitle.show = false } catch {}
                }
                return
              }
              setP1ActiveSubUrl(sub.url)
              setP1ShowSubs(true)
              if (art?.subtitle) {
                try {
                  const vttUrl = await loadSub(sub.url)
                  await art.subtitle.switch(vttUrl, { name: sub.label || sub.lang || 'Subtitle', type: 'vtt' })
                  art.subtitle.show = true
                  if (p1SubDelay !== 0) {
                    try { art.subtitleOffset = p1SubDelay } catch {}
                  }
                } catch {}
              }
            }}
            onUploadSubtitle={() => p1UploadRef.current?.click()}
            speed={p1Speed}
            onSpeedChange={(v) => setP1Speed(v)}
            picture={p1Picture}
            onPictureChange={(p) => setP1Picture(p)}
            skipBy={p1SkipBy}
            onSkipByChange={(s) => {
              setP1SkipBy(s)
              try { localStorage.setItem('4movie.skipBy', String(s)) } catch {}
            }}
            sleepMinutes={p1SleepMinutes}
            sleepRemainingSec={p1SleepRemaining}
            onSleepChange={(m) => setP1SleepMinutes(m)}
            subDelay={p1SubDelay}
            onSubDelayChange={(d) => setP1SubDelay(d)}
            subSize={p1SubSize}
            onSubSizeChange={setP1SubSize}
            subBg={p1SubBg}
            onSubBgChange={setP1SubBg}
            subColor={p1SubColor}
            onSubColorChange={setP1SubColor}
          />
        )
        return useDocked
          ? createPortal(popover, mobileDockSlot)
          : (artPlayerEl ? createPortal(popover, artPlayerEl) : popover)
      })()}
    </div>
  )
}
