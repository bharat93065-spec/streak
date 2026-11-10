'use client'
import { useEffect, useRef, useState, useCallback } from 'react'
import {
  recordSourceAttempt,
  recordSourceSuccess,
  recordSourceFailure,
} from '../lib/sourceAnalytics'

const FALLBACK_SERVERS = [
  {
    id: 'vidsrc_bypass',
    name: 'JUPITER (VidLink Bypass)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidlink.pro/tv/${id}/${s}/${e}?primaryColor=ffffff`
        : `https://vidlink.pro/movie/${id}?primaryColor=ffffff`,
  },
  {
    id: 'vidsrc_me',
    name: 'JUPITER (VidSrc Bypass)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidsrc.me/embed/tv?tmdb=${id}&sea=${s}&epi=${e}`
        : `https://vidsrc.me/embed/movie?tmdb=${id}`,
  },
  {
    id: 'vidspark',
    name: 'Avalon (Bollywood)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidspark.to/tv/${id}/${s}/${e}`
        : `https://vidspark.to/movie/${id}`,
  },
  {
    id: 'vidlink',
    name: 'Excalibur (Bollywood & Global)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidlink.pro/tv/${id}/${s}/${e}`
        : `https://vidlink.pro/movie/${id}`,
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
    id: 'vidsrc_pm',
    name: 'Olympius (ads)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidsrc.pm/embed/tv/${id}/${s}/${e}`
        : `https://vidsrc.pm/embed/movie/${id}`,
  },
  {
    id: 'vidsrc_to',
    name: 'Valhalla (ads)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidsrc.to/embed/tv/${id}/${s}/${e}`
        : `https://vidsrc.to/embed/movie/${id}`,
  },
  {
    id: 'vidsrc_su',
    name: 'Titan (ads)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidsrc.su/embed/tv/${id}/${s}/${e}`
        : `https://vidsrc.su/embed/movie/${id}`,
  },
]

export default function IframeWithFallback({
  src: initialSrc,
  kind,
  id,
  season,
  episode,
  onFallback,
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

  const shiftToNextWorkingEmbed = useCallback(() => {
    if (hasShiftedRef.current || hasLoadedRef.current) return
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
  }, [serverIdx, kind, id, season, episode, onFallback])

  useEffect(() => {
    const iframe = iframeRef.current
    if (!iframe) return

    const currentServer = FALLBACK_SERVERS[serverIdx] || FALLBACK_SERVERS[0]
    recordSourceAttempt(currentServer.id)
    hasLoadedRef.current = false
    hasShiftedRef.current = false

    // Safety timeout: only if the iframe has NOT loaded or communicated in 13 seconds, auto shift
    const failTimer = setTimeout(() => {
      if (!hasLoadedRef.current) {
        console.warn(`[IframeWithFallback] ${currentServer.name} did not load within 13s, shifting to next embed`)
        shiftToNextWorkingEmbed()
      }
    }, 13000)

    const handleLoad = () => {
      hasLoadedRef.current = true
      clearTimeout(failTimer)
      recordSourceSuccess(currentServer.id, 1000)
      onLoad?.()
    }

    const handleError = () => {
      clearTimeout(failTimer)
      if (!hasLoadedRef.current) {
        console.warn(`[IframeWithFallback] ${currentServer.name} error event, shifting to next embed`)
        shiftToNextWorkingEmbed()
      }
    }

    // Embed players frequently postMessage events (e.g. playback, ready, timeupdate)
    const handleMsg = (e) => {
      if (e.source === iframe.contentWindow || e.data) {
        try {
          const d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data
          if (d?.event === 'error' || d?.type === 'error') {
            clearTimeout(failTimer)
            shiftToNextWorkingEmbed()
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
      clearTimeout(failTimer)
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
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
        allowFullScreen
        style={{ width: '100%', height: '100%', border: 'none' }}
      />
    </div>
  )
}