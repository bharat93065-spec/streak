'use client'
import { useEffect, useRef, useState, useCallback } from 'react'
import {
  recordSourceAttempt,
  recordSourceSuccess,
  recordSourceFailure,
} from '../lib/sourceAnalytics'

export const EMBED_SERVERS = [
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
    id: 'vidsrcsu',
    name: 'Athena (ads)',
    label: 'Athena',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidsrc.su/embed/tv/${id}/${s}/${e}`
        : `https://vidsrc.su/embed/movie/${id}`,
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
    id: 'vidsrcto',
    name: 'Helios (ads)',
    label: 'Helios',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidsrc.to/embed/tv/${id}/${s}/${e}`
        : `https://vidsrc.to/embed/movie/${id}`,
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
    id: 'atlantic',
    name: 'Atlantis (ads)',
    label: 'Atlantis',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://atlantic.st/embed/tv/${id}/${s}/${e}`
        : `https://atlantic.st/embed/movie/${id}`,
  },
  {
    id: 'vidy',
    name: 'Olympius (ads)',
    label: 'Olympius',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://www.vidy.st/tv/${id}/${s}/${e}?color=e50914&autoplay=true`
        : `https://www.vidy.st/movie/${id}?color=e50914&autoplay=true`,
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
    id: 'viduki',
    name: 'Phoenix (ads)',
    label: 'Phoenix',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://www.viduki.net/1/tv/${id}/${s}/${e}?id=${id}&s=${s}&e=${e}`
        : `https://www.viduki.net/1/movie/${id}?id=${id}`,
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
    evt === 'not_found'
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

  if (type === 'media_data' && msg.data && typeof msg.data === 'object') {
    if (Array.isArray(msg.data) ? msg.data.length > 0 : Object.keys(msg.data).length > 0) {
      return 'media_ready'
    }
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
  const iframeRef = useRef(null)
  const hasLoadedRef = useRef(false)
  const hasConfirmedMediaRef = useRef(false)
  const hasShiftedRef = useRef(false)
  const triedRef = useRef(new Set())
  const titleKeyRef = useRef(`${kind}-${id}-${season}-${episode}`)
  const [menuOpen, setMenuOpen] = useState(false)
  const [toast, setToast] = useState('')
  const [showControls, setShowControls] = useState(true)
  const hideTimerRef = useRef(null)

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
    if (titleKeyRef.current !== titleKey) {
      titleKeyRef.current = titleKey
      triedRef.current.clear()
    }
    setSrc(initialSrc)
    hasLoadedRef.current = false
    hasConfirmedMediaRef.current = false
    hasShiftedRef.current = false
    const resolved = getCurrentServerIndex()
    setServerIdx(resolved)
    triedRef.current.add(resolved)
  }, [initialSrc, kind, id, season, episode, getCurrentServerIndex])

  const resetHideTimer = useCallback(() => {
    setShowControls(true)
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current)
    hideTimerRef.current = setTimeout(() => {
      setShowControls(false)
      setMenuOpen(false)
    }, 4500)
  }, [])

  useEffect(() => {
    resetHideTimer()
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current)
    }
  }, [resetHideTimer])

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

  const switchToServer = useCallback((targetIdx) => {
    if (targetIdx < 0 || targetIdx >= EMBED_SERVERS.length) return
    const target = EMBED_SERVERS[targetIdx]
    let nextUrl = ''
    try {
      nextUrl = target.url(kind, id, season, episode)
    } catch {
      return
    }
    triedRef.current.add(targetIdx)
    setServerIdx(targetIdx)
    setSrc(nextUrl)
    hasLoadedRef.current = false
    hasConfirmedMediaRef.current = false
    hasShiftedRef.current = false
    setMenuOpen(false)
    triggerToast(`Switched to ${target.label || target.name}`)
    onFallback?.(target.name, nextUrl, target.id)
  }, [kind, id, season, episode, triggerToast, onFallback])

  useEffect(() => {
    const iframe = iframeRef.current
    if (!iframe || !src) return

    let active = true
    const currentServer = EMBED_SERVERS[serverIdx] || EMBED_SERVERS[0]
    recordSourceAttempt(currentServer.id)
    hasLoadedRef.current = false
    hasConfirmedMediaRef.current = false
    hasShiftedRef.current = false

    // Fast network reachability probe (4.5s HEAD) to catch dead DNS, TLS, or refused connections
    const probeCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null
    const probeTimer = setTimeout(() => {
      try { probeCtrl?.abort() } catch {}
    }, 4500)

    fetch(src, {
      method: 'HEAD',
      mode: 'no-cors',
      credentials: 'omit',
      cache: 'no-store',
      signal: probeCtrl?.signal,
    })
      .then(() => {
        clearTimeout(probeTimer)
      })
      .catch((err) => {
        clearTimeout(probeTimer)
        if (!active || hasConfirmedMediaRef.current || err?.name === 'AbortError' || probeCtrl?.signal?.aborted) return
        console.warn(`[IframeWithFallback] ${currentServer.name} unreachable on probe, shifting`)
        shiftToNextWorkingEmbed(false, `${currentServer.label} unreachable`)
      })

    // Stage 1: iframe HTML load timeout (6s)
    const failTimer = setTimeout(() => {
      if (active && !hasLoadedRef.current && !hasConfirmedMediaRef.current) {
        console.warn(`[IframeWithFallback] ${currentServer.name} did not load within 6s, shifting`)
        shiftToNextWorkingEmbed(false, `${currentServer.label} timed out`)
      }
    }, 6000)

    // Stage 2: for telemetry-aware embeds, verify media actually resolves within 11s; never shift if confirmed
    const mediaVerifyTimer = currentServer.verifyMediaViaPostMessage
      ? setTimeout(() => {
          if (active && !hasConfirmedMediaRef.current) {
            console.warn(`[IframeWithFallback] ${currentServer.name} reported no media within 11s, shifting`)
            shiftToNextWorkingEmbed(false, `No media on ${currentServer.label}`)
          }
        }, 11000)
      : null

    const handleLoad = () => {
      if (!active) return
      hasLoadedRef.current = true
      clearTimeout(failTimer)
      if (!currentServer.verifyMediaViaPostMessage) {
        // Non-telemetry embeds: stay once loaded unless an explicit error arrives
        hasConfirmedMediaRef.current = true
        recordSourceSuccess(currentServer.id, 800)
      }
      onLoad?.()
    }

    const handleError = () => {
      if (!active || hasConfirmedMediaRef.current) return
      clearTimeout(failTimer)
      if (mediaVerifyTimer) clearTimeout(mediaVerifyTimer)
      console.warn(`[IframeWithFallback] ${currentServer.name} reported error, shifting`)
      shiftToNextWorkingEmbed(false, `${currentServer.label} error`)
    }

    // If user actively clicks inside the iframe (e.g. picking an internal server), keep them on it
    const handleWindowBlur = () => {
      if (!active) return
      if (document.activeElement === iframe && !hasConfirmedMediaRef.current) {
        hasConfirmedMediaRef.current = true
        if (mediaVerifyTimer) clearTimeout(mediaVerifyTimer)
      }
    }

    // Verify media-ready vs error postMessage events accurately
    const handleMsg = (e) => {
      if (!active) return
      if (e.source !== iframe.contentWindow) return
      const verdict = classifyEmbedMessage(e.data)
      if (verdict === 'error') {
        if (hasConfirmedMediaRef.current) return
        clearTimeout(failTimer)
        if (mediaVerifyTimer) clearTimeout(mediaVerifyTimer)
        shiftToNextWorkingEmbed(false, `No media on ${currentServer.label}`)
        return
      }
      if (verdict === 'media_ready') {
        hasLoadedRef.current = true
        hasConfirmedMediaRef.current = true
        clearTimeout(failTimer)
        if (mediaVerifyTimer) clearTimeout(mediaVerifyTimer)
        recordSourceSuccess(currentServer.id, 800)
      }
    }

    iframe.addEventListener('load', handleLoad)
    iframe.addEventListener('error', handleError)
    window.addEventListener('message', handleMsg)
    window.addEventListener('blur', handleWindowBlur)

    return () => {
      active = false
      clearTimeout(failTimer)
      if (mediaVerifyTimer) clearTimeout(mediaVerifyTimer)
      clearTimeout(probeTimer)
      try { probeCtrl?.abort() } catch {}
      iframe.removeEventListener('load', handleLoad)
      iframe.removeEventListener('error', handleError)
      window.removeEventListener('message', handleMsg)
      window.removeEventListener('blur', handleWindowBlur)
    }
  }, [src, serverIdx, shiftToNextWorkingEmbed, onLoad])

  const currentServer = EMBED_SERVERS[serverIdx] || EMBED_SERVERS[0]

  return (
    <div
      style={{ position: 'relative', width: '100%', height: '100%', background: '#000', overflow: 'hidden' }}
      onMouseMove={resetHideTimer}
      onTouchStart={resetHideTimer}
    >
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

      {/* Floating Quick Mirror Switcher Bar (pointer-events-none container with clickable buttons) */}
      <div
        className={`embedMirrorBarWrap ${showControls ? 'is-visible' : 'is-faded'}`}
        style={{
          position: 'absolute',
          top: '68px',
          left: '16px',
          zIndex: 30,
          pointerEvents: 'none',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          alignItems: 'flex-start',
          transition: 'opacity 0.3s ease, transform 0.3s ease',
          opacity: showControls ? 1 : 0.25,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', pointerEvents: 'auto' }}>
          {/* Active Mirror Pill */}
          <button
            type="button"
            className="embedMirrorPill"
            onClick={() => setMenuOpen((v) => !v)}
            title="Click to switch mirror"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              padding: '6px 12px',
              borderRadius: '9999px',
              background: 'rgba(12, 16, 24, 0.85)',
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              color: '#fff',
              fontSize: '12px',
              fontWeight: '600',
              cursor: 'pointer',
              boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
              transition: 'all 0.2s ease',
            }}
          >
            <span
              style={{
                width: '7px',
                height: '7px',
                borderRadius: '50%',
                background: '#10b981',
                boxShadow: '0 0 6px #10b981',
                display: 'inline-block',
              }}
            />
            <span>Mirror: <strong style={{ color: '#fff' }}>{currentServer.label || currentServer.name}</strong></span>
            <svg
              width="10"
              height="10"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              style={{ transform: menuOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease' }}
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>

          {/* Quick "Next Mirror" Button */}
          <button
            type="button"
            onClick={() => shiftToNextWorkingEmbed(true)}
            title="Try next mirror if stream is buffering or unavailable"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '6px 12px',
              borderRadius: '9999px',
              background: 'rgba(229, 9, 20, 0.9)',
              border: '1px solid rgba(255, 255, 255, 0.2)',
              color: '#fff',
              fontSize: '11px',
              fontWeight: '700',
              letterSpacing: '0.02em',
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(229, 9, 20, 0.35)',
              transition: 'transform 0.15s ease, background 0.15s ease',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.04)' }}
            onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)' }}
          >
            Next Mirror ⏭
          </button>
        </div>

        {/* Dropdown Mirror Selector */}
        {menuOpen && (
          <div
            style={{
              pointerEvents: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              padding: '8px',
              minWidth: '220px',
              maxHeight: '280px',
              overflowY: 'auto',
              background: 'rgba(15, 20, 30, 0.95)',
              backdropFilter: 'blur(16px)',
              WebkitBackdropFilter: 'blur(16px)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              borderRadius: '12px',
              boxShadow: '0 8px 32px rgba(0, 0, 0, 0.6)',
              animation: 'fadeIn 0.15s ease',
            }}
          >
            <div style={{ fontSize: '10px', textTransform: 'uppercase', color: 'rgba(255,255,255,0.45)', padding: '4px 8px', letterSpacing: '0.08em', fontWeight: 700 }}>
              Available HD Mirrors
            </div>
            {EMBED_SERVERS.map((server, idx) => {
              const isActive = idx === serverIdx
              return (
                <button
                  key={server.id}
                  type="button"
                  onClick={() => switchToServer(idx)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    background: isActive ? 'rgba(229, 9, 20, 0.2)' : 'transparent',
                    border: isActive ? '1px solid rgba(229, 9, 20, 0.4)' : '1px solid transparent',
                    color: isActive ? '#fff' : 'rgba(255, 255, 255, 0.8)',
                    fontSize: '12px',
                    fontWeight: isActive ? '700' : '500',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'background 0.15s ease',
                  }}
                  onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.background = 'rgba(255, 255, 255, 0.08)' }}
                  onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.background = 'transparent' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span
                      style={{
                        width: '6px',
                        height: '6px',
                        borderRadius: '50%',
                        background: isActive ? '#e50914' : '#10b981',
                      }}
                    />
                    <span>{server.label || server.name}</span>
                  </div>
                  {isActive && (
                    <span style={{ fontSize: '10px', color: '#e50914', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 800 }}>
                      Active
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        )}

        {/* Temporary Notification Toast */}
        {toast && (
          <div
            style={{
              pointerEvents: 'auto',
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
    </div>
  )
}