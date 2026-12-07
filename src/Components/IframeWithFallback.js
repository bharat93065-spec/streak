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
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidlink.pro/tv/${id}/${s}/${e}?primaryColor=e50914&autoplay=true`
        : `https://vidlink.pro/movie/${id}?primaryColor=e50914&autoplay=true`,
  },
  {
    id: 'cinesrc',
    name: 'Valhalla (ads)',
    label: 'Valhalla',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://cinesrc.st/embed/tv/${id}?s=${s}&e=${e}`
        : `https://cinesrc.st/embed/movie/${id}`,
  },
  {
    id: 'vidrock',
    name: 'Titan (ads)',
    label: 'Titan',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidrock.net/tv/${id}/${s}/${e}?autoplay=true`
        : `https://vidrock.net/movie/${id}?autoplay=true`,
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
    id: 'vidzee',
    name: 'Hermes (ads)',
    label: 'Hermes',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://player.vidzee.wtf/embed/tv/${id}/${s}/${e}`
        : `https://player.vidzee.wtf/embed/movie/${id}`,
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
  const hasShiftedRef = useRef(false)
  const triedRef = useRef(new Set())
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
    setSrc(initialSrc)
    hasLoadedRef.current = false
    hasShiftedRef.current = false
    const resolved = getCurrentServerIndex()
    setServerIdx(resolved)
    triedRef.current.add(resolved)
  }, [initialSrc, getCurrentServerIndex])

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

  const shiftToNextWorkingEmbed = useCallback((force = false) => {
    if (hasShiftedRef.current || (!force && hasLoadedRef.current)) return
    hasShiftedRef.current = true

    const current = EMBED_SERVERS[serverIdx] || EMBED_SERVERS[0]
    recordSourceFailure(current.id, 'Embed failed or unreachable')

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

    console.log(`[IframeWithFallback] Auto-shifting from ${current.name} to ${nextServer.name}`)
    setServerIdx(nextIdx)
    setSrc(nextUrl)
    hasLoadedRef.current = false
    hasShiftedRef.current = false
    triggerToast(`Auto-shifted to ${nextServer.label || nextServer.name} (${nextIdx + 1}/${EMBED_SERVERS.length})`)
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
    setServerIdx(targetIdx)
    setSrc(nextUrl)
    hasLoadedRef.current = false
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
        if (!active || hasLoadedRef.current || err?.name === 'AbortError' || probeCtrl?.signal?.aborted) return
        console.warn(`[IframeWithFallback] ${currentServer.name} unreachable on probe, shifting`)
        shiftToNextWorkingEmbed(true)
      })

    // Safety timeout: if iframe fails to load or handshake within 6s, auto-shift to next mirror
    const failTimer = setTimeout(() => {
      if (active && !hasLoadedRef.current) {
        console.warn(`[IframeWithFallback] ${currentServer.name} did not load within 6s, shifting`)
        shiftToNextWorkingEmbed(true)
      }
    }, 6000)

    const handleLoad = () => {
      if (!active) return
      hasLoadedRef.current = true
      clearTimeout(failTimer)
      recordSourceSuccess(currentServer.id, 800)
      onLoad?.()
    }

    const handleError = () => {
      if (!active) return
      clearTimeout(failTimer)
      console.warn(`[IframeWithFallback] ${currentServer.name} reported error, shifting`)
      shiftToNextWorkingEmbed(true)
    }

    // Embed players frequently postMessage events (e.g. error, ready, playback)
    const handleMsg = (e) => {
      if (!active) return
      if (e.source === iframe.contentWindow) {
        try {
          const d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data
          if (d?.event === 'error' || d?.type === 'error' || d?.type === 'MEDIA_ERROR') {
            clearTimeout(failTimer)
            shiftToNextWorkingEmbed(true)
            return
          }
        } catch {}
        hasLoadedRef.current = true
        clearTimeout(failTimer)
      }
    }

    iframe.addEventListener('load', handleLoad)
    iframe.addEventListener('error', handleError)
    window.addEventListener('message', handleMsg)

    return () => {
      active = false
      clearTimeout(failTimer)
      clearTimeout(probeTimer)
      try { probeCtrl?.abort() } catch {}
      iframe.removeEventListener('load', handleLoad)
      iframe.removeEventListener('error', handleError)
      window.removeEventListener('message', handleMsg)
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