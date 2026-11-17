'use client'
import { useEffect, useRef, useState, useCallback } from 'react'
import {
  recordSourceAttempt,
  recordSourceSuccess,
  recordSourceFailure,
} from '../lib/sourceAnalytics'

const FALLBACK_SERVERS = [
  {
    id: 'vidqueen',
    name: 'Avalon (ads)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://player.vidqueen.st/embed/tv/${id}/${s}/${e}?primarycolor=e50914&autoplay=true`
        : `https://player.vidqueen.st/embed/movie/${id}?primarycolor=e50914&autoplay=true`,
  },
  {
    id: 'vidy',
    name: 'Olympius (ads)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://www.vidy.st/tv/${id}/${s}/${e}?color=e50914&autoplay=true`
        : `https://www.vidy.st/movie/${id}?color=e50914&autoplay=true`,
  },
  {
    id: 'atlantic',
    name: 'Atlantis (ads)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://atlantic.st/embed/tv/${id}/${s}/${e}`
        : `https://atlantic.st/embed/movie/${id}`,
  },
  {
    id: 'vidbolt',
    name: 'Excalibur (ads)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidbolt.xyz/embed/tv/${id}/${s}/${e}?theme=e50914&autoPlay=true`
        : `https://vidbolt.xyz/embed/movie/${id}?theme=e50914&autoPlay=true`,
  },
  {
    id: 'vidly',
    name: 'Valhalla (ads)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidly.pro/embed/tv/${id}/${s}/${e}`
        : `https://vidly.pro/embed/movie/${id}`,
  },
  {
    id: 'vidrift',
    name: 'Titan (ads)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://embed.vidrift.in/embed/tv/${id}/${s}/${e}?brand=4Movie&brandColor=e50914`
        : `https://embed.vidrift.in/embed/movie/${id}?brand=4Movie&brandColor=e50914`,
  },
  {
    id: 'cinezo',
    name: 'Apollo (ads)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://player.cinezo.live/embed/tv/${id}/${s}/${e}?autoplay=true`
        : `https://player.cinezo.live/embed/movie/${id}?autoplay=true`,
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

  // Match current server by initialSrc
  const getCurrentServerIndex = useCallback(() => {
    const idx = FALLBACK_SERVERS.findIndex((s) => {
      try {
        const u = s.url(kind, id, season, episode)
        const baseU = u.split('?')[0]
        const baseSrc = (initialSrc || '').split('?')[0]
        return baseSrc === baseU || initialSrc?.includes(s.id)
      } catch {
        return false
      }
    })
    return idx >= 0 ? idx : 0
  }, [initialSrc, kind, id, season, episode])

  const [serverIdx, setServerIdx] = useState(getCurrentServerIndex)

  useEffect(() => {
    setSrc(initialSrc)
    hasLoadedRef.current = false
    hasShiftedRef.current = false
    const resolved = getCurrentServerIndex()
    setServerIdx(resolved)
    triedRef.current.add(resolved)
  }, [initialSrc, getCurrentServerIndex])

  const shiftToNextWorkingEmbed = useCallback((force = false) => {
    if (hasShiftedRef.current || (!force && hasLoadedRef.current)) return
    hasShiftedRef.current = true

    const current = FALLBACK_SERVERS[serverIdx] || FALLBACK_SERVERS[0]
    recordSourceFailure(current.id, 'Embed failed or unreachable')

    // Find next untried embed server
    let nextIdx = -1
    for (let i = 1; i <= FALLBACK_SERVERS.length; i++) {
      const candidate = (serverIdx + i) % FALLBACK_SERVERS.length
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
    const nextServer = FALLBACK_SERVERS[nextIdx]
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
    onFallback?.(nextServer.name, nextUrl, nextServer.id)
  }, [serverIdx, kind, id, season, episode, onFallback, onAllExhausted])

  useEffect(() => {
    const iframe = iframeRef.current
    if (!iframe || !src) return

    let active = true
    const currentServer = FALLBACK_SERVERS[serverIdx] || FALLBACK_SERVERS[0]
    recordSourceAttempt(currentServer.id)
    hasLoadedRef.current = false
    hasShiftedRef.current = false

    // Parallel network reachability probe: catches DNS/TLS/connection-refused hosts
    // even when Chromium fires an iframe 'load' event on its chrome-error:// page!
    const probeCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null
    const probeTimer = setTimeout(() => {
      try { probeCtrl?.abort() } catch {}
    }, 7000)

    fetch(src, {
      mode: 'no-cors',
      credentials: 'omit',
      cache: 'no-store',
      signal: probeCtrl?.signal,
    })
      .then(() => {
        clearTimeout(probeTimer)
      })
      .catch(() => {
        clearTimeout(probeTimer)
        if (!active) return
        console.warn(`[IframeWithFallback] ${currentServer.name} unreachable on network probe, shifting to next embed`)
        shiftToNextWorkingEmbed(true)
      })

    // Safety timeout: if the iframe has NOT loaded or communicated within 10 seconds, auto shift
    const failTimer = setTimeout(() => {
      if (active && !hasLoadedRef.current) {
        console.warn(`[IframeWithFallback] ${currentServer.name} did not load within 10s, shifting to next embed`)
        shiftToNextWorkingEmbed()
      }
    }, 10000)

    const handleLoad = () => {
      if (!active) return
      hasLoadedRef.current = true
      clearTimeout(failTimer)
      recordSourceSuccess(currentServer.id, 1000)
      onLoad?.()
    }

    const handleError = () => {
      if (!active) return
      clearTimeout(failTimer)
      console.warn(`[IframeWithFallback] ${currentServer.name} error event, shifting to next embed`)
      shiftToNextWorkingEmbed(true)
    }

    // Embed players frequently postMessage events (e.g. playback, ready, timeupdate)
    const handleMsg = (e) => {
      if (!active) return
      if (e.source === iframe.contentWindow) {
        try {
          const d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data
          if (d?.event === 'error' || d?.type === 'error') {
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

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', background: '#000' }}>
      <iframe
        ref={iframeRef}
        src={src}
        title="stream"
        loading="eager"
        fetchPriority="high"
        referrerPolicy="origin"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
        allowFullScreen
        style={{ width: '100%', height: '100%', border: 'none' }}
      />
    </div>
  )
}