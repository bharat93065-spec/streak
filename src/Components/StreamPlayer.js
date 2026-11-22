'use client'
import { useEffect, useRef, useState, useCallback } from 'react'
import { createPortal } from 'react-dom'
import Artplayer from 'artplayer'
import Hls from 'hls.js'

function HlsCtor() {
  if (typeof Hls?.isSupported === 'function') return Hls
  if (typeof Hls?.default?.isSupported === 'function') return Hls.default
  return null
}

function srtToVtt(raw) {
  let text = String(raw || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim()
  if (!text) return ''
  if (text.startsWith('WEBVTT')) return text
  text = text.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2')
  text = text.replace(/(\d{2}:\d{2}),(\d{3})/g, '00:$1.$2')
  return `WEBVTT\n\n${text}\n`
}

async function loadSub(url) {
  if (!url || url.startsWith('blob:') || url.startsWith('data:')) return url
  try {
    let r = null
    try {
      r = await fetch(url, { signal: AbortSignal.timeout(3500) })
    } catch {}
    if (!r || !r.ok) {
      const proxyUrl = `/api/hls-proxy?url=${encodeURIComponent(url)}`
      r = await fetch(proxyUrl, { signal: AbortSignal.timeout(5000) })
    }
    if (r && r.ok) {
      const text = await r.text()
      const vtt = srtToVtt(text)
      return URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }))
    }
  } catch {
    /* fallback to original url */
  }
  return url
}

// MPEG-2 TS PMT in-browser stream filter for multi-audio streams
const CRC32_TABLE = new Int32Array(256)
for (let i = 0; i < 256; i++) {
  let c = i << 24
  for (let j = 0; j < 8; j++) {
    c = (c & 0x80000000) !== 0 ? ((c << 1) ^ 0x04c11db7) : (c << 1)
  }
  CRC32_TABLE[i] = c
}

function mpegTsCrc32(data, start, len) {
  let crc = -1
  const end = start + len
  for (let i = start; i < end; i++) {
    const byte = data[i]
    const index = ((crc >>> 24) ^ byte) & 0xff
    crc = (crc << 8) ^ CRC32_TABLE[index]
  }
  return crc >>> 0
}

function selectAudioTrackInTs(u8, targetLang, targetIndex = 0) {
  if (!u8 || u8.length < 188) return
  const tLang = (targetLang || '').toLowerCase()
  const t3 =
    tLang === 'en' || tLang === 'ost'
      ? 'eng'
      : tLang === 'hi'
      ? 'hin'
      : tLang === 'ta'
      ? 'tam'
      : tLang === 'te'
      ? 'tel'
      : tLang === 'ml'
      ? 'mal'
      : tLang === 'kn'
      ? 'kan'
      : tLang

  let pmtPid = -1
  for (let i = 0; i <= u8.length - 188; i += 188) {
    if (u8[i] !== 0x47) continue
    const pid = ((u8[i + 1] & 0x1f) << 8) | u8[i + 2]
    if (pid === 0) {
      const payloadStart = (u8[i + 1] & 0x40) !== 0
      if (!payloadStart) continue
      const adapt = (u8[i + 3] >> 4) & 3
      let off = i + 4
      if (adapt === 2 || adapt === 3) off += 1 + u8[i + 4]
      if (off >= i + 188) continue
      off += 1 + u8[off]
      if (off >= i + 188 || u8[off] !== 0x00) continue
      const secLen = ((u8[off + 1] & 0x0f) << 8) | u8[off + 2]
      let pOff = off + 8
      const pEnd = off + 3 + secLen - 4
      while (pOff + 4 <= pEnd && pOff + 4 <= i + 188) {
        const progNum = (u8[pOff] << 8) | u8[pOff + 1]
        const progPid = ((u8[pOff + 2] & 0x1f) << 8) | u8[pOff + 3]
        if (progNum !== 0) {
          pmtPid = progPid
          break
        }
        pOff += 4
      }
      break
    }
  }

  if (pmtPid === -1) pmtPid = 4096

  for (let i = 0; i <= u8.length - 188; i += 188) {
    if (u8[i] !== 0x47) continue
    const pid = ((u8[i + 1] & 0x1f) << 8) | u8[i + 2]
    if (pid !== pmtPid) continue
    const payloadStart = (u8[i + 1] & 0x40) !== 0
    if (!payloadStart) continue
    const adapt = (u8[i + 3] >> 4) & 3
    let off = i + 4
    if (adapt === 2 || adapt === 3) off += 1 + u8[i + 4]
    if (off >= i + 188) continue
    off += 1 + u8[off]
    if (off >= i + 188 || u8[off] !== 0x02) continue

    const secStart = off
    const secLen = ((u8[off + 1] & 0x0f) << 8) | u8[off + 2]
    if (secStart + 3 + secLen > i + 188) continue
    const progInfoLen = ((u8[off + 10] & 0x0f) << 8) | u8[off + 11]
    let esOff = off + 12 + progInfoLen
    const esEnd = off + 3 + secLen - 4

    const audioStreams = []
    let curAudioIdx = 0
    while (esOff + 5 <= esEnd) {
      const sType = u8[esOff]
      const elemPid = ((u8[esOff + 1] & 0x1f) << 8) | u8[esOff + 2]
      const esInfoLen = ((u8[esOff + 3] & 0x0f) << 8) | u8[esOff + 4]
      if (sType === 0x0f || sType === 0x11 || sType === 0x03 || sType === 0x04 || sType === 0x81 || sType === 0x06) {
        let langStr = ''
        let dOff = esOff + 5
        const dEnd = dOff + esInfoLen
        while (dOff + 2 <= dEnd) {
          const tag = u8[dOff]
          const len = u8[dOff + 1]
          if (tag === 0x0a && len >= 3 && dOff + 5 <= dEnd) {
            langStr = String.fromCharCode(u8[dOff + 2], u8[dOff + 3], u8[dOff + 4]).toLowerCase()
            break
          }
          dOff += 2 + len
        }
        audioStreams.push({ offset: esOff, pid: elemPid, type: sType, lang: langStr, idx: curAudioIdx++ })
      }
      esOff += 5 + esInfoLen
    }

    if (audioStreams.length <= 1) continue

    let targetStream = null
    if (tLang) {
      targetStream = audioStreams.find((a) => a.lang === tLang || a.lang === t3 || (tLang === 'en' && a.lang.startsWith('en')))
    }
    if (!targetStream && typeof targetIndex === 'number' && targetIndex >= 0 && targetIndex < audioStreams.length) {
      targetStream = audioStreams[targetIndex]
    }
    if (!targetStream) targetStream = audioStreams[0]

    for (const a of audioStreams) {
      if (a === targetStream) {
        u8[a.offset] = 0x0f // Primary AAC Audio for Hls.js demuxer
      } else {
        u8[a.offset] = 0x06 // Mask non-target audio as private data so demuxer ignores it
      }
    }

    // Recalculate CRC32 for PMT section
    const crc = mpegTsCrc32(u8, secStart, 3 + secLen - 4)
    const crcPos = secStart + 3 + secLen - 4
    u8[crcPos] = (crc >>> 24) & 0xff
    u8[crcPos + 1] = (crc >>> 16) & 0xff
    u8[crcPos + 2] = (crc >>> 8) & 0xff
    u8[crcPos + 3] = crc & 0xff
  }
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
  if (!secs) return '0:00'
  const m = Math.floor(secs / 60)
  const s = Math.floor(secs % 60)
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
  const dimmerRef = useRef(null)
  const artRef = useRef(null)
  const lastTimeRef = useRef(initialTime || 0)
  const lastTitleRef = useRef(title)
  const uploadedSubsRef = useRef([])
  const currentTrackRef = useRef(currentTrack)
  useEffect(() => {
    currentTrackRef.current = currentTrack
  }, [currentTrack])

  // Paused Screen Overlay State
  const [isPaused, setIsPaused] = useState(false)
  const [artPlayerEl, setArtPlayerEl] = useState(null)
  const [videoTime, setVideoTime] = useState(initialTime || 0)
  const [videoDuration, setVideoDuration] = useState(0)

  // 4K MKV External App Notice State
  const [mkvAppNotice, setMkvAppNotice] = useState(false)
  const targetStreamUrl = currentTrack?.rawUrl || currentTrack?.url || url || ''

  // Mobile Brightness State & Persistence (range: 0.1 to 1.5, default: 1.0)
  const initialBrightness = (() => {
    if (typeof window === 'undefined') return 1.0
    try {
      const val = parseFloat(localStorage.getItem('4movie.brightness'))
      if (!isNaN(val) && val >= 0.1 && val <= 1.5) return val
    } catch {}
    return 1.0
  })()
  const brightnessRef = useRef(initialBrightness)
  const [brightness, setBrightness] = useState(initialBrightness)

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

  // Synchronize player volume and unmuting reliably
  const applyVolume = useCallback((val) => {
    const clamped = Math.min(Math.max(Number(val) || 0, 0), 1.0)
    volumeRef.current = clamped
    const art = artRef.current
    const video = art?.video || containerRef.current?.querySelector('video')

    if (video) {
      try {
        video.volume = clamped
        if (clamped > 0) {
          video.muted = false
        } else {
          video.muted = true
        }
      } catch {}
    }

    if (art) {
      try {
        if (clamped > 0 && art.muted) {
          art.muted = false
        } else if (clamped === 0 && !art.muted) {
          art.muted = true
        }
        // Avoid triggering ArtPlayer's raw notice during active swipe
        if (!wasSwipingRef.current) {
          art.volume = clamped
        }
      } catch {}
    }
  }, [])

  // Mobile Gesture HUD State (left: brightness, right: volume)
  const [hud, setHud] = useState({ visible: false, type: 'brightness', pct: 100 })
  const hudTimerRef = useRef(null)

  // Mobile Double-tap 10s Seek Ripple State
  const [seekRipple, setSeekRipple] = useState({ visible: false, side: 'left', text: '' })
  const seekRippleTimerRef = useRef(null)

  // Click suppression flags after swiping
  const wasSwipingRef = useRef(false)
  const lastTapRef = useRef(null)

  // Synchronize CSS brightness filter and physical dimmer overlay
  const applyBrightness = useCallback((bVal) => {
    if (dimmerRef.current) {
      if (bVal < 1.0) {
        const opacity = Math.min(Math.max((1.0 - bVal) * 0.85, 0), 0.85)
        dimmerRef.current.style.opacity = String(opacity)
      } else {
        dimmerRef.current.style.opacity = '0'
      }
    }
    const video = el.current?.querySelector('video')
    if (video) {
      if (bVal > 1.0) {
        video.style.filter = `brightness(${bVal.toFixed(2)})`
      } else if (bVal < 1.0) {
        video.style.filter = `brightness(${Math.max(bVal, 0.4).toFixed(2)})`
      } else {
        video.style.filter = 'none'
      }
    }
  }, [])

  const triggerHud = useCallback((type, pct) => {
    if (hudTimerRef.current) clearTimeout(hudTimerRef.current)
    setHud({ visible: true, type, pct })
  }, [])

  const hideHudAfterDelay = useCallback((delay = 900) => {
    if (hudTimerRef.current) clearTimeout(hudTimerRef.current)
    hudTimerRef.current = setTimeout(() => {
      setHud((prev) => ({ ...prev, visible: false }))
      hudTimerRef.current = null
    }, delay)
  }, [])

  const triggerSeekRipple = useCallback((side, text) => {
    if (seekRippleTimerRef.current) clearTimeout(seekRippleTimerRef.current)
    setSeekRipple({ visible: true, side, text })
    seekRippleTimerRef.current = setTimeout(() => {
      setSeekRipple((prev) => ({ ...prev, visible: false }))
      seekRippleTimerRef.current = null
    }, 650)
  }, [])

  // If title changes (new movie/episode), reset playback position
  if (lastTitleRef.current !== title) {
    lastTitleRef.current = title
    lastTimeRef.current = initialTime || 0
  }

  useEffect(() => {
    if (!el.current || !url) return
    const Ctor = HlsCtor()
    let hls = null
    let art = null
    let dead = false
    let mseAbort = null
    const blobs = []

    const getArt = () => art || artRef.current

    const decodedTarget = (() => {
      try {
        const u = new URL(url, window.location.origin)
        return (u.searchParams.get('url') || url).toLowerCase()
      } catch {
        return String(url).toLowerCase()
      }
    })()

    const is4KStream =
      currentTrack?.quality === '4K' ||
      (currentTrack?.name && (currentTrack.name.includes('4K') || currentTrack.name.includes('2160p'))) ||
      currentTrack?.type === 'fmp4' ||
      currentTrack?.format === 'fmp4' ||
      url.includes('/stream?')

    const transmuxerBase = 'https://hubcloud-resolver.onrender.com'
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
    const isHubCloudStream =
      currentServer === 'hubcloud' ||
      currentTrack?.server === 'MOON' ||
      currentTrack?.id?.startsWith('hubcloud') ||
      decodedTarget.includes('googleusercontent.com') ||
      decodedTarget.includes('hubcloud') ||
      currentTrack?.rawUrl?.includes('googleusercontent.com')
    const isMkvStream =
      !is4KStream &&
      isDirectVideoFile &&
      (isHubCloudStream ||
        decodedTarget.includes('.mkv') ||
        currentTrack?.rawUrl?.includes('.mkv'))
    const browserLacksMkv =
      typeof document !== 'undefined' &&
      (document.createElement('video').canPlayType('video/x-matroska') === '' ||
        (navigator.userAgent.includes('Safari') && !navigator.userAgent.includes('Chrome')))

    if (!is4KStream && (isMkvStream || isHubCloudStream) && browserLacksMkv) {
      console.warn('[StreamPlayer] Browser lacks Matroska (.mkv) container support, showing external player options')
      setMkvAppNotice(true)
    } else {
      setMkvAppNotice(false)
    }
    const rawSubs = (subtitles || []).filter((s) => s?.url && !/\.zip(\?|$)/i.test(s.url))
    const englishSub = rawSubs.find((t) => /en/i.test(t.lang || t.label)) || rawSubs[0]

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

    // In-Player Audio Language Selector
    if (tracks.length > 1) {
      settingsList.push({
        name: 'audio',
        width: 280,
        html: 'Audio',
        tooltip: currentTrack?.languageName || currentTrack?.name || 'Original',
        selector: tracks.map((t, idx) => ({
          html: t.languageName || t.name,
          trackId: t.id || `${t.language}_${idx}`,
          url: t.url,
          track: t,
          default: currentTrack
            ? (currentTrack.id && t.id ? currentTrack.id === t.id : (currentTrack.language && t.language ? currentTrack.language === t.language : currentTrack.url === t.url))
            : t.url === url,
        })),
        onSelect(item) {
          const found = item.track || tracks.find((t, idx) => (t.id || `${t.language}_${idx}`) === item.trackId) || tracks.find((t) => t.url === item.url)
          if (found) onSelectTrack?.(found)
          return item.html
        },
      })
    }

    // In-Player Subtitles & External Subtitle Upload System
    const activeCustomSub = uploadedSubsRef.current?.[0]
    let activeSubTooltip = activeCustomSub ? activeCustomSub.name : (englishSub ? (englishSub.label || 'English') : 'Off')
    let currentSelectedSubUrl = activeCustomSub ? activeCustomSub.url : (englishSub?.url || '')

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
            default: !selectedUrl && !customs.length ? t === englishSub : t.url === selectedUrl,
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
          activeSubTooltip = 'Off'
          return 'Off'
        }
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

    // External App Launcher (VLC, Infuse, IINA, Copy Link)
    const streamTargetUrl = currentTrack?.rawUrl || currentTrack?.url || url || ''
    if (streamTargetUrl) {
      settingsList.push({
        name: 'external_player_menu',
        width: 280,
        html: 'Open in App',
        tooltip: 'VLC / Infuse',
        icon: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"/><line x1="19" y1="5" x2="19" y2="19"/></svg>',
        selector: [
          {
            html: '<span style="display:inline-flex;align-items:center;gap:8px;"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg>Play in VLC</span>',
            onSelect() {
              const directLink = streamTargetUrl.startsWith('/') ? `${window.location.origin}${streamTargetUrl}` : streamTargetUrl
              window.location.href = `vlc://${directLink}`
              if (art) art.notice.show = 'Launching VLC…'
              return 'VLC'
            },
            onClick() {
              const directLink = streamTargetUrl.startsWith('/') ? `${window.location.origin}${streamTargetUrl}` : streamTargetUrl
              window.location.href = `vlc://${directLink}`
              if (art) art.notice.show = 'Launching VLC…'
              return 'VLC'
            },
          },
          {
            html: '<span style="display:inline-flex;align-items:center;gap:8px;"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8"/></svg>Play in Infuse (Apple/Mac)</span>',
            onSelect() {
              const directLink = streamTargetUrl.startsWith('/') ? `${window.location.origin}${streamTargetUrl}` : streamTargetUrl
              window.location.href = `infuse://x-callback-url/play?url=${encodeURIComponent(directLink)}`
              if (art) art.notice.show = 'Launching Infuse…'
              return 'Infuse'
            },
            onClick() {
              const directLink = streamTargetUrl.startsWith('/') ? `${window.location.origin}${streamTargetUrl}` : streamTargetUrl
              window.location.href = `infuse://x-callback-url/play?url=${encodeURIComponent(directLink)}`
              if (art) art.notice.show = 'Launching Infuse…'
              return 'Infuse'
            },
          },
          {
            html: '<span style="display:inline-flex;align-items:center;gap:8px;"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>Play in IINA (macOS)</span>',
            onSelect() {
              const directLink = streamTargetUrl.startsWith('/') ? `${window.location.origin}${streamTargetUrl}` : streamTargetUrl
              window.location.href = `iina://weblink?url=${encodeURIComponent(directLink)}`
              if (art) art.notice.show = 'Launching IINA…'
              return 'IINA'
            },
            onClick() {
              const directLink = streamTargetUrl.startsWith('/') ? `${window.location.origin}${streamTargetUrl}` : streamTargetUrl
              window.location.href = `iina://weblink?url=${encodeURIComponent(directLink)}`
              if (art) art.notice.show = 'Launching IINA…'
              return 'IINA'
            },
          },
          {
            html: '<span style="display:inline-flex;align-items:center;gap:8px;"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>Copy Stream URL</span>',
            async onSelect() {
              const directLink = streamTargetUrl.startsWith('/') ? `${window.location.origin}${streamTargetUrl}` : streamTargetUrl
              try {
                await navigator.clipboard.writeText(directLink)
                if (art) art.notice.show = 'Copied direct stream URL to clipboard!'
              } catch {}
              return 'Copied'
            },
            async onClick() {
              const directLink = streamTargetUrl.startsWith('/') ? `${window.location.origin}${streamTargetUrl}` : streamTargetUrl
              try {
                await navigator.clipboard.writeText(directLink)
                if (art) art.notice.show = 'Copied direct stream URL to clipboard!'
              } catch {}
              return 'Copied'
            },
          },
        ],
      })
    }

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

    // In-Player Quality Selector (Adjustable: Auto, 1080p, 720p, 480p, 360p, 240p)
    let initialPrefQuality = 'Auto'
    try {
      initialPrefQuality = localStorage.getItem('streak_preferred_quality') || 'Auto'
    } catch {}

    const standardQualityTiers = ['Auto', '4K (2160p)', '1080p', '720p', '480p', '360p', '240p']

    const applyQuality = (targetQ, playerInstance) => {
      const artPlayer = playerInstance || art
      const hlsInstance = artPlayer?.hls
      try { localStorage.setItem('streak_preferred_quality', targetQ) } catch {}

      const is4K = targetQ.includes('4K') || targetQ.includes('2160')
      const targetHeight = is4K ? 2160 : (parseInt(targetQ, 10) || 720)

      // 1. Handle switching to/from 4K UHD streams across available tracks & servers
      if (is4K) {
        const fourKTrack = tracks?.find?.((t) => t.quality === '4K' || (t.name && (t.name.includes('4K') || t.name.includes('2160p'))))
        if (fourKTrack && currentTrack?.id !== fourKTrack.id && onSelectTrack) {
          if (artPlayer?.notice) artPlayer.notice.show = 'Switched to 4K UHD stream'
          onSelectTrack(fourKTrack)
          const qSetting = artPlayer?.setting?.find?.('quality')
          if (qSetting) qSetting.tooltip = targetQ
          return targetQ
        }
        if (currentServer !== 'hubcloud') {
          const altServer = servers?.find?.((s) => s.id === 'hubcloud')
          if (altServer && onSelectServer) {
            if (artPlayer?.notice) artPlayer.notice.show = 'Switching to 4K UHD stream on MOON…'
            onSelectServer('hubcloud')
            const qSetting = artPlayer?.setting?.find?.('quality')
            if (qSetting) qSetting.tooltip = targetQ
            return targetQ
          }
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
          hlsInstance.config.maxBufferSize = 30 * 1000 * 1000
          hlsInstance.config.maxBufferLength = 30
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
          // Data Saver mode buffer throttling
          hlsInstance.config.maxBufferSize = 1 * 1024 * 1024
          hlsInstance.config.maxBufferLength = 8
        } else if (hlsInstance.config) {
          hlsInstance.config.maxBufferSize = 30 * 1000 * 1000
          hlsInstance.config.maxBufferLength = 30
        }
        if (artPlayer?.notice) artPlayer.notice.show = `Quality: ${targetQ}`
        const qSetting = artPlayer?.setting?.find?.('quality')
        if (qSetting) qSetting.tooltip = targetQ
        return targetQ
      }

      // 3. If target is 1080p and current server is castle (720p max), check if other direct servers (JUPITER/MARS/MOON) provide 1080p
      if (targetHeight >= 1080 && currentServer === 'castle') {
        const altServer = servers?.find?.((s) => s.id === 'jupiter' || s.id === 'mars' || s.id === 'hubcloud')
        if (altServer && onSelectServer) {
          if (artPlayer?.notice) artPlayer.notice.show = `Switching to 1080p stream on ${altServer.name}…`
          onSelectServer(altServer.id)
          const qSetting = artPlayer?.setting?.find?.('quality')
          if (qSetting) qSetting.tooltip = targetQ
          return targetQ
        }
      }

      // 4. For single-level streams or where native level isn't in manifest:
      if (targetHeight <= 360) {
        if (hlsInstance.config) {
          hlsInstance.config.maxBufferSize = 1048576 // 1MB buffer cap
          hlsInstance.config.maxBufferLength = 8 // 8 second buffer cap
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
        currentPref = localStorage.getItem('streak_preferred_quality') || 'Auto'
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

      if (currentPref !== 'Auto') {
        applyQuality(currentPref, artPlayer)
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

    // In-Player Aspect Ratio Selector (Nested inside Settings)
    settingsList.push({
      name: 'aspect-ratio',
      width: 280,
      html: 'Aspect Ratio',
      tooltip: 'Default',
      selector: [
        { html: 'Default', value: 'default', default: true },
        { html: '16:9', value: '16:9' },
        { html: '4:3', value: '4:3' },
      ],
      onSelect(item) {
        if (art) {
          art.aspectRatio = item.value
        }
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

    const controlsList = []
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
      moreVideoAttr: { playsInline: true },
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
            const isDirectOnlyProxyUrl = (u) => {
              if (typeof u !== 'string') return false
              const lower = u.toLowerCase()
              return (
                lower.includes('hitv') ||
                lower.includes('devcorp') ||
                lower.includes('onetouch') ||
                lower.includes('akm-cdn') ||
                lower.includes('hakunaymatata') ||
                lower.includes('netmirror') ||
                lower.includes('bcdnxw') ||
                lower.includes('stellarconductornexus')
              )
            }

            class ProxyFailoverLoader extends (BaseLoader || Object) {
              load(context, config, callbacks) {
                const pool = getPool()
                const triedOrigins = new Set()

                if (pool && isProxyUrl(context?.url) && !isDirectOnlyProxyUrl(context?.url)) {
                  try {
                    const parsed = new URL(context.url, window.location.origin)
                    if (parsed.pathname.startsWith('/api/hls-proxy') || pool.isDead(parsed.origin)) {
                      const healthy = pool.getHealthy(parsed.origin)
                      if (healthy.length > 0) {
                        context.url = pool.rewriteUrl(context.url, healthy[0])
                      }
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
                  if (!p || !isProxyUrl(context?.url)) return false
                  try {
                    const curOrigin = new URL(context.url, window.location.origin).origin
                    triedOrigins.add(curOrigin)
                    if (failedCode === 403 || failedCode === 429 || failedCode >= 500 || failedCode === 0) {
                      p.markDead(curOrigin)
                    }
                    const candidates = p.getHealthy(curOrigin).filter((o) => !triedOrigins.has(o))
                    if (candidates.length > 0) {
                      const nextOrigin = candidates[0]
                      triedOrigins.add(nextOrigin)
                      context.url = p.rewriteUrl(context.url, nextOrigin)
                      super.load(context, config, wrappedCallbacks)
                      return true
                    }
                    // If all worker candidates exhausted, fallback to origin /api/hls-proxy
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
                    if (response?.data && currentTrackRef.current) {
                      const curTrack = currentTrackRef.current
                      if (curTrack.language || typeof curTrack.audioIndex === 'number') {
                        try {
                          let u8 = null
                          if (response.data instanceof ArrayBuffer) {
                            u8 = new Uint8Array(response.data)
                          } else if (ArrayBuffer.isView(response.data)) {
                            u8 = new Uint8Array(response.data.buffer, response.data.byteOffset, response.data.byteLength)
                          }
                          if (u8 && u8.length >= 188 && u8[0] === 0x47) {
                            selectAudioTrackInTs(u8, curTrack.language, curTrack.audioIndex)
                          }
                        } catch (err) {
                          console.warn('[ProxyFailoverLoader] PMT rewrite error:', err)
                        }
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
              backBufferLength: 30,
              maxBufferLength: 30,
              maxMaxBufferLength: 60,
              maxBufferSize: 30 * 1000 * 1000,
              fragLoadingTimeOut: 15000,
              manifestLoadingTimeOut: 12000,
              fragLoadingMaxRetry: 4,
              fragLoadingRetryDelay: 400,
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
                  const target3 = targetLang === 'en' || targetLang === 'ost' ? 'eng' : targetLang === 'hi' ? 'hin' : targetLang === 'ta' ? 'tam' : targetLang === 'te' ? 'tel' : targetLang === 'ml' ? 'mal' : targetLang === 'kn' ? 'kan' : targetLang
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

              // In-Player Audio Language Selector for multi-audio HLS streams (e.g. MARS / MOON)
              if (aTracks.length > 1 && (!tracks || tracks.length <= 1)) {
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
                if (data.details === 'bufferStalledError' || data.details === 'fragLoadError') {
                  consecutiveFragStalls++
                  if (consecutiveFragStalls >= 5) {
                    console.warn('[StreamPlayer] Consecutive non-fatal stream stalls exceeded limit, triggering fallback:', data)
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
                const isFatalHttp =
                  httpStatus === 0 ||
                  httpStatus === 403 ||
                  httpStatus === 404 ||
                  httpStatus === 410 ||
                  httpStatus === 429 ||
                  httpStatus >= 500
                if (isFatalHttp || data.details === 'manifestLoadError' || data.details === 'manifestParsingError' || data.details === 'manifestLoadTimeOut') {
                  console.warn('[StreamPlayer] Immediate fatal network/manifest error, triggering auto-shift:', data)
                  hls.destroy()
                  onError?.(data)
                  return
                }
                networkErrorCount++
                if (networkErrorCount <= 2) {
                  setTimeout(() => { if (!dead && hls) hls.startLoad() }, 600)
                } else {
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
            try {
              const pool = typeof window !== 'undefined' ? window.__4movieProxyPool : null
              if (pool && (src.includes('/api/hls-proxy') || src.includes('.workers.dev/hls-proxy'))) {
                const isDirectOnly =
                  src.includes('hitv') ||
                  src.includes('devcorp') ||
                  src.includes('onetouch') ||
                  src.includes('akm-cdn') ||
                  src.includes('hakunaymatata') ||
                  src.includes('netmirror') ||
                  src.includes('bcdnxw') ||
                  src.includes('stellarconductornexus')
                if (!isDirectOnly) {
                  const parsed = new URL(src, window.location.origin)
                  if (parsed.pathname.startsWith('/api/hls-proxy') || pool.isDead(parsed.origin)) {
                    const healthy = pool.getHealthy(parsed.origin)
                    if (healthy.length > 0) nativeSrc = pool.rewriteUrl(src, healthy[0])
                  }
                }
              }
            } catch {}
            video.src = nativeSrc
            const enforceNativeAudio = () => {
              try {
                const nativeTracks = video.audioTracks
                if (!nativeTracks || nativeTracks.length <= 1) return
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
            console.warn('[StreamPlayer] MSE or 4K HEVC codec not supported by this browser, showing external player options')
            setMkvAppNotice(true)
            const a = getArt()
            if (a?.loading) a.loading.show = false
            return
          }

          setMkvAppNotice(false)
          const aInst = getArt()
          if (aInst?.notice) aInst.notice.show = 'Loading 4K UHD stream…'

          const abortCtrl = new AbortController()
          mseAbort = abortCtrl
          const ms = new MediaSource()
          const msUrl = URL.createObjectURL(ms)
          video.autoplay = true
          video.playsInline = true
          video.src = msUrl

          let knownTotalDuration = propDurationSec > 0 ? propDurationSec : 0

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
                streamUrl = `https://hubcloud-resolver.onrender.com/stream?url=${encodeURIComponent(direct)}${durParam}`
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
              let isAppending = false

              const processQueue = () => {
                if (dead || ms.readyState !== 'open' || sb.updating || queue.length === 0) return
                isAppending = true
                const nextChunk = queue.shift()
                try {
                  sb.appendBuffer(nextChunk)
                } catch (appendErr) {
                  console.warn('[StreamPlayer] MSE appendBuffer catch:', appendErr)
                  isAppending = false
                }
              }

              sb.addEventListener('updateend', () => {
                isAppending = false
                if (knownTotalDuration > 0) {
                  enforceTotalDuration(knownTotalDuration)
                }
                processQueue()
              })

              const pump = async () => {
                if (dead || ms.readyState === 'closed') return
                try {
                  const { done, value } = await reader.read()
                  if (done) {
                    if (ms.readyState === 'open' && !sb.updating && queue.length === 0) {
                      try { ms.endOfStream() } catch {}
                    }
                    return
                  }
                  if (value && value.length > 0) {
                    queue.push(value)
                    processQueue()
                  }
                  pump()
                } catch (readErr) {
                  if (readErr?.name !== 'AbortError') {
                    console.warn('[StreamPlayer] MSE stream read error:', readErr)
                  }
                }
              }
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
            const curArt = getArt()
            if (curArt?.loading) curArt.loading.show = false
            if (curArt?.notice) curArt.notice.show = '4K UHD (2160p)'
            if (knownTotalDuration > 0) {
              enforceTotalDuration(knownTotalDuration)
            }
            video.play().catch(() => {})
          }, { once: true })

          video.addEventListener('canplay', () => {
            const curArt = getArt()
            if (curArt?.loading) curArt.loading.show = false
            if (knownTotalDuration > 0) {
              enforceTotalDuration(knownTotalDuration)
            }
            video.play().catch(() => {})
          }, { once: true })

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
    if ((isMkvStream || isHubCloudStream) && browserLacksMkv && art?.loading) {
      art.loading.show = false
    }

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
    let startupWatchdog = setTimeout(() => {
      if (dead || hasRenderedFrame) return
      const v = art?.video
      if (v && (v.readyState >= 2 || v.videoWidth > 0 || v.currentTime > 0)) {
        markFrameReady()
        return
      }
      console.warn('[StreamPlayer] Startup black-screen timeout')
      if (is4KStream) {
        return
      }
      if (isMkvStream || isHubCloudStream) {
        if (art?.loading) art.loading.show = false
        setMkvAppNotice(true)
        return
      }
      try { hls?.destroy() } catch {}
      reportFatalOnce({ type: 'STARTUP_TIMEOUT', message: 'Stream timed out before video frame rendered' })
    }, 6000)
    art.__startupWatchdog = startupWatchdog

    // Keep Artplayer responsive to mobile orientation changes and window resizes
    const handleResize = () => {
      if (art && !art.isDestroy) {
        try { art.resize() } catch {}
      }
    }
    window.addEventListener('resize', handleResize)
    window.addEventListener('orientationchange', handleResize)
    let ro = null
    if (typeof ResizeObserver !== 'undefined' && el.current) {
      ro = new ResizeObserver(() => {
        handleResize()
      })
      ro.observe(el.current)
    }

    art.on('ready', () => {
      applyBrightness(brightnessRef.current)
      handleResize()
      if (art.video && art.video.paused) {
        art.play().catch(() => {
          if (art.video) {
            art.video.muted = true
            art.play().catch(() => {})
          }
        })
      }
    })
    art.on('video:loadeddata', markFrameReady)
    art.on('video:canplay', markFrameReady)
    art.on('video:playing', markFrameReady)
    art.on('video:loadedmetadata', () => {
      applyBrightness(brightnessRef.current)
      handleResize()
      if (art?.video?.videoWidth > 0) markFrameReady()
    })

    art.on('error', (err) => {
      if (dead) return
      console.warn('[StreamPlayer] Artplayer error event:', err)
      if (!is4KStream && (isMkvStream || isHubCloudStream)) {
        if (art?.loading) art.loading.show = false
        setMkvAppNotice(true)
        return
      }
      reportFatalOnce(err)
    })
    art.on('video:error', (e) => {
      if (dead) return
      console.warn('[StreamPlayer] Video element error event:', e)

      if (!is4KStream && (isMkvStream || isHubCloudStream)) {
        if (art?.loading) art.loading.show = false
        setMkvAppNotice(true)
        return
      }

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
        if (!dead && art && subUrl) {
          art.subtitle.switch(subUrl, { name: englishSub.label || 'English', type: 'vtt' })
          art.subtitle.show = true
          if (subUrl.startsWith('blob:')) blobs.push(subUrl)
        }
      }).catch(() => {})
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
      setIsPaused(false)
      onPauseChange?.(false)
      onActivity?.(false)
    })

    art.on('pause', () => {
      if (dead) return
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
      if (stalledDuration > 7000 && !stallRecoveryAttempted) {
        stallRecoveryAttempted = true
        console.warn('[StreamPlayer] Video playback stalled for >7s, attempting buffer recovery…')
        try {
          if (art?.notice) art.notice.show = 'Buffering slow — recovering stream…'
          if (hls) {
            hls.startLoad()
            hls.recoverMediaError()
          }
        } catch {}
      } else if (stalledDuration > 14000) {
        console.warn('[StreamPlayer] Video playback stalled for >14s without progress, triggering fallback:', curPos)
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
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('orientationchange', handleResize)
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

      artRef.current = null
      setArtPlayerEl(null)
      blobs.forEach((b) => URL.revokeObjectURL(b))
    }
  }, [url])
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

  // Touch Gestures Effect: Vertical swipes for Brightness (left) & Volume (right), Double-tap 10s seek
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    let startX = 0
    let startY = 0
    let startTime = 0
    let isSwiping = false
    let swipeSide = null // 'brightness' | 'volume'
    let initialB = 1.0
    let initialV = 1.0
    let swipeClearTimer = null

    const onTouchStart = (e) => {
      if (e.touches.length !== 1) return

      // Don't hijack touches on control bars, menus, buttons, skip prompts, or episodes drawer
      const target = e.target
      if (
        target.closest(
          '.art-bottom, .art-controls, .art-settings, .art-contextmenu, .watchBar, .netflixSkipBtn, .autoNextCard, .unified-watch-episodes-panel, button, select, input, a'
        )
      ) {
        return
      }

      const touch = e.touches[0]
      const rect = container.getBoundingClientRect()
      startX = touch.clientX
      startY = touch.clientY
      startTime = Date.now()
      isSwiping = false

      const width = rect.width || window.innerWidth || 390
      const relX = Math.max(0, Math.min(1, (startX - rect.left) / width))
      swipeSide = relX < 0.5 ? 'brightness' : 'volume'
      initialB = brightnessRef.current

      // If muted or audio is 0, start volume swipe at 0 so swiping up increases sound cleanly
      const art = artRef.current
      const video = art?.video || container.querySelector('video')
      const isMuted = Boolean(art?.muted || video?.muted)
      if (isMuted) {
        initialV = 0
      } else if (typeof volumeRef.current === 'number' && !isNaN(volumeRef.current)) {
        initialV = volumeRef.current
      } else if (typeof art?.volume === 'number') {
        initialV = art.volume
      } else if (typeof video?.volume === 'number') {
        initialV = video.volume
      } else {
        initialV = 1.0
      }
    }

    const onTouchMove = (e) => {
      if (e.touches.length !== 1 || !swipeSide) return

      const touch = e.touches[0]
      const deltaX = touch.clientX - startX
      const deltaY = startY - touch.clientY // Swiping up is positive (increase)

      if (!isSwiping) {
        if (Math.abs(deltaY) > 6 && Math.abs(deltaY) > Math.abs(deltaX) * 0.7) {
          isSwiping = true
          wasSwipingRef.current = true
        }
      }

      if (isSwiping) {
        if (e.cancelable) e.preventDefault()
        const rect = container.getBoundingClientRect()
        const span = Math.max((rect.height || 350) * 0.65, 140)
        const diff = deltaY / span

        if (swipeSide === 'brightness') {
          const nextB = Math.min(Math.max(initialB + diff, 0.1), 1.5)
          brightnessRef.current = nextB
          setBrightness(nextB)
          applyBrightness(nextB)
          const pct = Math.round(nextB * 100)
          triggerHud('brightness', pct)
        } else {
          const nextV = Math.min(Math.max(initialV + diff, 0), 1.0)
          applyVolume(nextV)
          const pct = Math.round(nextV * 100)
          triggerHud('volume', pct)
        }
      }
    }

    const onTouchEnd = (e) => {
      if (isSwiping) {
        if (e.cancelable) e.preventDefault()
        isSwiping = false
        hideHudAfterDelay(850)

        // Block synthetic clicks from triggering play/pause
        if (swipeClearTimer) clearTimeout(swipeClearTimer)
        swipeClearTimer = setTimeout(() => {
          wasSwipingRef.current = false
        }, 350)

        if (swipeSide === 'brightness') {
          try {
            localStorage.setItem('4movie.brightness', String(brightnessRef.current))
          } catch {}
        } else if (swipeSide === 'volume') {
          try {
            localStorage.setItem('4movie.volume', String(volumeRef.current))
          } catch {}
        }
        swipeSide = null
        return
      }

      // Quick double-tap seek detection if not swiping
      const now = Date.now()
      const elapsed = now - startTime
      const touch = e.changedTouches?.[0]
      if (touch && elapsed < 300) {
        const deltaX = Math.abs(touch.clientX - startX)
        const deltaY = Math.abs(touch.clientY - startY)
        if (deltaX < 18 && deltaY < 18) {
          const lastTap = lastTapRef.current
          if (
            lastTap &&
            now - lastTap.time < 320 &&
            Math.abs(touch.clientX - lastTap.x) < 45 &&
            Math.abs(touch.clientY - lastTap.y) < 45
          ) {
            lastTapRef.current = null
            const rect = container.getBoundingClientRect()
            const relX = (touch.clientX - rect.left) / rect.width
            if (relX < 0.38) {
              // 10s Rewind
              if (artRef.current) {
                artRef.current.currentTime = Math.max((artRef.current.currentTime || 0) - 10, 0)
              }
              triggerSeekRipple('left', '-10s')
              wasSwipingRef.current = true
              if (swipeClearTimer) clearTimeout(swipeClearTimer)
              swipeClearTimer = setTimeout(() => {
                wasSwipingRef.current = false
              }, 350)
            } else if (relX > 0.62) {
              // 10s Forward
              if (artRef.current) {
                const dur = artRef.current.duration || 0
                artRef.current.currentTime = Math.min((artRef.current.currentTime || 0) + 10, dur)
              }
              triggerSeekRipple('right', '+10s')
              wasSwipingRef.current = true
              if (swipeClearTimer) clearTimeout(swipeClearTimer)
              swipeClearTimer = setTimeout(() => {
                wasSwipingRef.current = false
              }, 350)
            }
          } else {
            lastTapRef.current = { time: now, x: touch.clientX, y: touch.clientY }
          }
        }
      }
      swipeSide = null
    }

    const onTouchCancel = () => {
      isSwiping = false
      swipeSide = null
      hideHudAfterDelay(300)
      if (swipeClearTimer) clearTimeout(swipeClearTimer)
      swipeClearTimer = setTimeout(() => {
        wasSwipingRef.current = false
      }, 200)
    }

    container.addEventListener('touchstart', onTouchStart, { passive: true })
    container.addEventListener('touchmove', onTouchMove, { passive: false })
    container.addEventListener('touchend', onTouchEnd, { passive: false })
    container.addEventListener('touchcancel', onTouchCancel, { passive: true })

    return () => {
      container.removeEventListener('touchstart', onTouchStart)
      container.removeEventListener('touchmove', onTouchMove)
      container.removeEventListener('touchend', onTouchEnd)
      container.removeEventListener('touchcancel', onTouchCancel)
      if (swipeClearTimer) clearTimeout(swipeClearTimer)
    }
  }, [applyBrightness, applyVolume, triggerHud, hideHudAfterDelay, triggerSeekRipple])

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
        if (wasSwipingRef.current) {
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

      {/* Mobile Brightness Dimmer Overlay */}
      <div
        ref={dimmerRef}
        className="playerBrightnessDimmer"
        style={{
          opacity:
            brightness < 1.0 ? Math.min(Math.max((1.0 - brightness) * 0.85, 0), 0.85) : 0,
        }}
      />

      {/* Floating Gesture HUD */}
      {hud.visible && (
        <div className={`playerGestureHUD is-${hud.type}`}>
          <div className="hudIcon">
            {hud.type === 'brightness' ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="5" fill="currentColor" fillOpacity="0.2"/>
                <line x1="12" y1="1" x2="12" y2="3"/>
                <line x1="12" y1="21" x2="12" y2="23"/>
                <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/>
                <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/>
                <line x1="1" y1="12" x2="3" y2="12"/>
                <line x1="21" y1="12" x2="23" y2="12"/>
                <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/>
                <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
              </svg>
            ) : hud.pct === 0 ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" fillOpacity="0.2"/>
                <line x1="23" y1="9" x2="17" y2="15"/>
                <line x1="17" y1="9" x2="23" y2="15"/>
              </svg>
            ) : hud.pct < 50 ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" fillOpacity="0.2"/>
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>
              </svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" fillOpacity="0.2"/>
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>
              </svg>
            )}
          </div>
          <div className="hudTrack">
            <div
              className="hudFill"
              style={{
                height: `${Math.min(Math.max(hud.pct, 0), 100)}%`,
              }}
            />
          </div>
          <div className="hudLabel">{hud.pct}%</div>
        </div>
      )}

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

      {/* 4K UHD Remux External Player Overlay (Infuse, IINA, VLC) */}
      {mkvAppNotice && !is4KStream && (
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
            4K UHD Master Stream (MKV Remux)
          </div>

          <h3 style={{ fontSize: '1.35rem', fontWeight: 800, margin: '0 0 8px 0', color: '#f8fafc' }}>
            External Media Player Recommended
          </h3>

          <p style={{ color: '#94a3b8', fontSize: '0.92rem', maxWidth: '440px', lineHeight: 1.55, margin: '0 0 22px 0' }}>
            This 4K release is an uncompressed master remux with Dolby Vision &amp; Atmos audio. Safari and web browsers do not support MKV containers natively. Stream it directly in your favorite player:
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
                  alert('Copied direct 4K stream URL to clipboard!')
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
              Copy 4K Link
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
    </div>
  )
}
