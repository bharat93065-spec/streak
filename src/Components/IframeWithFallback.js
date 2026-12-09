'use client'
import { useEffect, useRef, useState, useCallback } from 'react'
import {
  recordSourceAttempt,
  recordSourceSuccess,
  recordSourceFailure,
} from '../lib/sourceAnalytics'

export const EMBED_SERVERS = [
  {
    id: 'vidlink',
    name: 'Apollo (ads)',
    label: 'Apollo',
    verifyMediaViaPostMessage: true,
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidlink.pro/tv/${id}/${s}/${e}?primaryColor=e50914&autoplay=true`
        : `https://vidlink.pro/movie/${id}?primaryColor=e50914&autoplay=true`,
  },
  {
    id: 'vidy',
    name: 'Olympius (ads)',
    label: 'Olympius',
    verifyMediaViaPostMessage: true,
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://www.vidy.st/tv/${id}/${s}/${e}?color=e50914&autoplay=true`
        : `https://www.vidy.st/movie/${id}?color=e50914&autoplay=true`,
  },
  {
    id: 'cinesrc',
    name: 'Valhalla (ads)',
    label: 'Valhalla',
    verifyMediaViaPostMessage: true,
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://cinesrc.st/embed/tv/${id}?s=${s}&e=${e}`
        : `https://cinesrc.st/embed/movie/${id}`,
  },
  {
    id: 'vidzee',
    name: 'Hermes (ads)',
    label: 'Hermes',
    verifyMediaViaPostMessage: true,
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://player.vidzee.wtf/embed/tv/${id}/${s}/${e}`
        : `https://player.vidzee.wtf/embed/movie/${id}`,
  },
  {
    id: 'vidrock',
    name: 'Titan (ads)',
    label: 'Titan',
    verifyMediaViaPostMessage: true,
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidrock.net/tv/${id}/${s}/${e}?autoplay=true`
        : `https://vidrock.net/movie/${id}?autoplay=true`,
  },
  {
    id: 'vidsrcto',
    name: 'Helios (ads)',
    label: 'Helios',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidsrc.to/embed/tv/${id}/${s}/${e}`
        : `https://vidsrc.to/embed/movie/${id}`,
  },
  {
    id: 'autoembed',
    name: 'Asgard (ads)',
    label: 'Asgard',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://autoembed.me/tv/tmdb/${id}-${s}-${e}`
        : `https://autoembed.me/movie/tmdb/${id}`,
  },
  {
    id: 'vidapi',
    name: 'Elysium (ads)',
    label: 'Elysium',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidapi.site/embed/tv/${id}/${s}/${e}`
        : `https://vidapi.site/embed/movie/${id}`,
  },
  {
    id: 'twoembed',
    name: 'Kronos (ads)',
    label: 'Kronos',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://www.2embed.cc/embedtv/${id}&s=${s}&e=${e}`
        : `https://www.2embed.cc/embed/${id}`,
  },
  {
    id: 'vidqueen',
    name: 'Avalon (ads)',
    label: 'Avalon',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://player.vidqueen.st/embed/tv/${id}/${s}/${e}?primarycolor=e50914&autoplay=true`
        : `https://player.vidqueen.st/embed/movie/${id}?primarycolor=e50914&autoplay=true`,
  },
  {
    id: 'vidsrcsu',
    name: 'Athena (ads)',
    label: 'Athena',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidsrc.su/embed/tv/${id}/${s}/${e}`
        : `https://vidsrc.su/embed/movie/${id}`,
  },
  {
    id: 'viduki',
    name: 'Phoenix (ads)',
    label: 'Phoenix',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://www.viduki.net/1/tv/${id}/${s}/${e}?id=${id}&s=${s}&e=${e}`
        : `https://www.viduki.net/1/movie/${id}?id=${id}`,
  },
  {
    id: 'atlantic',
    name: 'Atlantis (ads)',
    label: 'Atlantis',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://atlantic.st/embed/tv/${id}/${s}/${e}`
        : `https://atlantic.st/embed/movie/${id}`,
  },
]

function classifyEmbedMessage(raw) {
  let msg = raw
  if (typeof raw === 'string') {
    const s = raw.trim()
    if (!s || s[0] !== '{') return 'ignore'
    try {
      msg = JSON.parse(s)
    } catch {
      return 'ignore'
    }
  }
  if (!msg || typeof msg !== 'object') return 'ignore'

  // Ignore ad/analytics handshakes (e.g. VidLink __yminfo / initToParent)
  if (msg.__yminfo || msg.data?.type === 'initToParent') return 'ignore'

  const type = String(msg.type || '').toLowerCase()
  const evt = String(msg.event || msg.data?.event || '').toLowerCase()
  const errStr = String(msg.error || msg.message || msg.data?.message || '').toLowerCase()

  if (
    type === 'error' ||
    type === 'media_error' ||
    type === 'player_error' ||
    type === 'no_sources' ||
    type === 'not_found' ||
    type === 'cinesrc:error' ||
    type === 'cinesrc:nosources' ||
    evt === 'error' ||
    evt === 'media_error' ||
    evt === 'not_found' ||
    msg.status === 'error' ||
    /\b(?:not[_\s]?found|no[_\s]?sources|no available|content unavailable|media unavailable)\b/i.test(errStr)
  ) {
    return 'error'
  }

  if (type === 'cinesrc:sourceused' || type === 'cinesrc:ready' || type === 'cinesrc:play') {
    return 'media_ready'
  }

  if (type === 'player_event') {
    const dur = Number(msg.data?.duration || 0)
    const ct = Number(msg.data?.currentTime || 0)
    // Ignore 0-duration play events emitted before a stream actually resolves
    if (dur > 0 || ct > 0 || evt === 'loadedmetadata' || evt === 'loadeddata' || evt === 'canplay') {
      return 'media_ready'
    }
    return 'ignore'
  }

  if (type === 'media_data') {
    let payload = msg.data
    if (typeof payload === 'string') {
      const trimmed = payload.trim()
      if (!trimmed) return 'empty_media'
      try {
        payload = JSON.parse(trimmed)
      } catch {
        return 'ignore'
      }
    }
    if (payload && typeof payload === 'object') {
      const hasEntries = Array.isArray(payload) ? payload.length > 0 : Object.keys(payload).length > 0
      return hasEntries ? 'media_ready' : 'empty_media'
    }
    return 'empty_media'
  }

  return 'ignore'
}

export default function IframeWithFallback({
  src: initialSrc,
  kind,
  id,
  season,
  episode,
  onFallback,
  onAllExhausted,
  onLoad,
}) {
  const [src, setSrc] = useState(initialSrc)
  const currentSrcRef = useRef(initialSrc)
  const iframeRef = useRef(null)
  const hasLoadedRef = useRef(false)
  const hasConfirmedMediaRef = useRef(false)
  const hasShiftedRef = useRef(false)
  const triedRef = useRef(new Set())
  const titleKeyRef = useRef(`${kind}-${id}-${season}-${episode}`)
  const [toast, setToast] = useState('')

  // Match current server by initialSrc or ID
  const getCurrentServerIndex = useCallback(() => {
    const idx = EMBED_SERVERS.findIndex((s) => {
      try {
        const u = s.url(kind, id, season, episode)
        const baseU = u.split('?')[0]
        const baseSrc = (initialSrc || '').split('?')[0]
        if (baseSrc === baseU) return true
        return initialSrc && new URL(initialSrc).hostname === new URL(u).hostname
      } catch {
        return false
      }
    })
    return idx >= 0 ? idx : 0
  }, [initialSrc, kind, id, season, episode])

  const [serverIdx, setServerIdx] = useState(getCurrentServerIndex)

  const triggerToast = useCallback((msg) => {
    setToast(msg)
    const t = setTimeout(() => setToast(''), 3500)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    const titleKey = `${kind}-${id}-${season}-${episode}`
    const titleChanged = titleKeyRef.current !== titleKey
    if (titleChanged) {
      titleKeyRef.current = titleKey
      triedRef.current.clear()
    }
    const resolved = getCurrentServerIndex()
    if (!titleChanged && currentSrcRef.current === initialSrc) {
      triedRef.current.add(resolved)
      return
    }
    currentSrcRef.current = initialSrc
    setSrc(initialSrc)
    hasLoadedRef.current = false
    hasConfirmedMediaRef.current = false
    hasShiftedRef.current = false
    setServerIdx(resolved)
    triedRef.current.add(resolved)
  }, [initialSrc, kind, id, season, episode, getCurrentServerIndex])

  const shiftToNextWorkingEmbed = useCallback((isManual = false, reasonText = '') => {
    if (hasShiftedRef.current) return
    if (!isManual && hasConfirmedMediaRef.current) return
    hasShiftedRef.current = true

    const current = EMBED_SERVERS[serverIdx] || EMBED_SERVERS[0]
    if (!isManual) {
      recordSourceFailure(current.id, reasonText || 'Embed failed or has no media')
    }

    // Find next untried embed server
    let nextIdx = -1
    for (let i = 1; i <= EMBED_SERVERS.length; i++) {
      const candidate = (serverIdx + i) % EMBED_SERVERS.length
      if (!triedRef.current.has(candidate)) {
        nextIdx = candidate
        break
      }
    }

    if (nextIdx === -1) {
      console.warn('[IframeWithFallback] All embed servers exhausted for this title.')
      onAllExhausted?.()
      return
    }

    triedRef.current.add(nextIdx)
    const nextServer = EMBED_SERVERS[nextIdx]
    let nextUrl = ''
    try {
      nextUrl = nextServer.url(kind, id, season, episode)
    } catch {
      return
    }

    console.log(`[IframeWithFallback] ${isManual ? 'Manual' : 'Auto'}-shifting from ${current.name} to ${nextServer.name}`)
    currentSrcRef.current = nextUrl
    setServerIdx(nextIdx)
    setSrc(nextUrl)
    hasLoadedRef.current = false
    hasConfirmedMediaRef.current = false
    hasShiftedRef.current = false
    triggerToast(
      reasonText
        ? `${reasonText} → ${nextServer.label || nextServer.name}`
        : `Auto-shifted to ${nextServer.label || nextServer.name} (${nextIdx + 1}/${EMBED_SERVERS.length})`
    )
    onFallback?.(nextServer.name, nextUrl, nextServer.id)
  }, [serverIdx, kind, id, season, episode, triggerToast, onFallback, onAllExhausted])

  useEffect(() => {
    const iframe = iframeRef.current
    if (!iframe || !src) return

    let active = true
    let probeDone = false
    let probeOk = false
    let emptyMediaCount = 0
    const currentServer = EMBED_SERVERS[serverIdx] || EMBED_SERVERS[0]
    recordSourceAttempt(currentServer.id)
    hasLoadedRef.current = false
    hasConfirmedMediaRef.current = false
    hasShiftedRef.current = false

    const confirmNonTelemetryIfReady = () => {
      if (!active || currentServer.verifyMediaViaPostMessage) return
      if (hasLoadedRef.current && probeDone && probeOk && !hasConfirmedMediaRef.current) {
        hasConfirmedMediaRef.current = true
        recordSourceSuccess(currentServer.id, 800)
      }
    }

    // Real Edge availability probe (catches HTTP 404/500, dead hosts, and SSR "Media Not Found" pages)
    const probeCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null
    const probeTimer = setTimeout(() => {
      try { probeCtrl?.abort() } catch {}
    }, 4500)

    fetch(`/api/embed/probe?url=${encodeURIComponent(src)}`, {
      cache: 'no-store',
      signal: probeCtrl?.signal,
    })
      .then((r) => (r.ok ? r.json() : { ok: true }))
      .then((res) => {
        clearTimeout(probeTimer)
        probeDone = true
        if (!active || hasConfirmedMediaRef.current) return
        if (res && res.ok === false) {
          probeOk = false
          const reasonLabel =
            res.reason === 'unreachable'
              ? `${currentServer.label} unreachable`
              : `No media on ${currentServer.label}`
          console.warn(`[IframeWithFallback] Edge probe rejected ${currentServer.name} (${res.reason}, status=${res.status || 'n/a'}), shifting`)
          clearTimeout(failTimer)
          if (mediaVerifyTimer) clearTimeout(mediaVerifyTimer)
          if (emptyMediaTimer) clearTimeout(emptyMediaTimer)
          shiftToNextWorkingEmbed(false, reasonLabel)
          return
        }
        probeOk = true
        confirmNonTelemetryIfReady()
      })
      .catch(() => {
        clearTimeout(probeTimer)
        probeDone = true
        probeOk = true
        confirmNonTelemetryIfReady()
      })

    // Stage 1: iframe HTML load timeout (6s)
    const failTimer = setTimeout(() => {
      if (active && !hasLoadedRef.current && !hasConfirmedMediaRef.current) {
        console.warn(`[IframeWithFallback] ${currentServer.name} did not load within 6s, shifting`)
        shiftToNextWorkingEmbed(false, `${currentServer.label} timed out`)
      }
    }, 6000)

    // Stage 2: for telemetry-aware embeds, verify media actually resolves within 8s; never shift if confirmed
    const mediaVerifyTimer = currentServer.verifyMediaViaPostMessage
      ? setTimeout(() => {
          if (active && !hasConfirmedMediaRef.current) {
            console.warn(`[IframeWithFallback] ${currentServer.name} reported no media within 8s, shifting`)
            shiftToNextWorkingEmbed(false, `No media on ${currentServer.label}`)
          }
        }, 8000)
      : null

    let emptyMediaTimer = null

    const handleLoad = () => {
      if (!active) return
      hasLoadedRef.current = true
      clearTimeout(failTimer)
      confirmNonTelemetryIfReady()
      onLoad?.()
    }

    const handleError = () => {
      if (!active || hasConfirmedMediaRef.current) return
      clearTimeout(failTimer)
      if (mediaVerifyTimer) clearTimeout(mediaVerifyTimer)
      if (emptyMediaTimer) clearTimeout(emptyMediaTimer)
      console.warn(`[IframeWithFallback] ${currentServer.name} reported error, shifting`)
      shiftToNextWorkingEmbed(false, `${currentServer.label} error`)
    }

    // Verify media-ready vs error vs empty_media postMessage events accurately
    const handleMsg = (e) => {
      if (!active) return
      if (e.source !== iframe.contentWindow) return
      const verdict = classifyEmbedMessage(e.data)
      if (verdict === 'error') {
        if (hasConfirmedMediaRef.current) return
        clearTimeout(failTimer)
        if (mediaVerifyTimer) clearTimeout(mediaVerifyTimer)
        if (emptyMediaTimer) clearTimeout(emptyMediaTimer)
        shiftToNextWorkingEmbed(false, `No media on ${currentServer.label}`)
        return
      }
      if (verdict === 'empty_media') {
        if (hasConfirmedMediaRef.current || emptyMediaTimer) return
        emptyMediaCount += 1
        if (emptyMediaCount >= 2) {
          emptyMediaTimer = setTimeout(() => {
            if (active && !hasConfirmedMediaRef.current) {
              clearTimeout(failTimer)
              if (mediaVerifyTimer) clearTimeout(mediaVerifyTimer)
              shiftToNextWorkingEmbed(false, `No media on ${currentServer.label}`)
            }
          }, 1500)
        }
        return
      }
      if (verdict === 'media_ready') {
        hasLoadedRef.current = true
        hasConfirmedMediaRef.current = true
        clearTimeout(failTimer)
        if (mediaVerifyTimer) clearTimeout(mediaVerifyTimer)
        if (emptyMediaTimer) clearTimeout(emptyMediaTimer)
        recordSourceSuccess(currentServer.id, 800)
      }
    }

    iframe.addEventListener('load', handleLoad)
    iframe.addEventListener('error', handleError)
    window.addEventListener('message', handleMsg)

    return () => {
      active = false
      clearTimeout(failTimer)
      if (mediaVerifyTimer) clearTimeout(mediaVerifyTimer)
      if (emptyMediaTimer) clearTimeout(emptyMediaTimer)
      clearTimeout(probeTimer)
      try { probeCtrl?.abort() } catch {}
      iframe.removeEventListener('load', handleLoad)
      iframe.removeEventListener('error', handleError)
      window.removeEventListener('message', handleMsg)
    }
  }, [src, serverIdx, shiftToNextWorkingEmbed, onLoad])

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', background: '#000', overflow: 'hidden' }}>
      <iframe
        ref={iframeRef}
        src={src}
        title="stream"
        loading="eager"
        fetchPriority="high"
        referrerPolicy="origin"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
        allowFullScreen
        style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
      />

      {toast && (
        <div
          style={{
            position: 'absolute',
            top: '68px',
            left: '16px',
            zIndex: 30,
            pointerEvents: 'none',
            padding: '6px 14px',
            borderRadius: '8px',
            background: 'rgba(10, 14, 20, 0.92)',
            border: '1px solid rgba(16, 185, 129, 0.4)',
            color: '#fff',
            fontSize: '11px',
            fontWeight: '600',
            boxShadow: '0 4px 16px rgba(0, 0, 0, 0.5)',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            animation: 'fadeIn 0.2s ease',
          }}
        >
          <span style={{ color: '#10b981' }}>✓</span>
          <span>{toast}</span>
        </div>
      )}
    </div>
  )
}