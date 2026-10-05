'use client'
import { useEffect, useRef, useState } from 'react'

const FALLBACK_SERVERS = [
  {
    id: 'vidy',
    name: 'Server 1 (Vidy)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://www.vidy.st/tv/${id}/${s}/${e}`
        : `https://www.vidy.st/movie/${id}`,
  },
  {
    id: 'vidrift',
    name: 'Server 2 (VidRift)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://embed.vidrift.in/embed/tv/${id}/${s}/${e}`
        : `https://embed.vidrift.in/embed/movie/${id}`,
  },
  {
    id: 'vidsrc',
    name: 'Server 3 (VidSrc)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidsrc.pm/embed/tv/${id}/${s}/${e}`
        : `https://vidsrc.pm/embed/movie/${id}`,
  },
]

function IframeWithFallback({ src: initialSrc, kind, id, season, episode, onFallback, onLoad }) {
  const [src, setSrc] = useState(initialSrc)
  const [serverIdx, setServerIdx] = useState(0)
  const [tried, setTried] = useState([0])
  const iframeRef = useRef(null)

  useEffect(() => {
    setSrc(initialSrc)
    const idx = FALLBACK_SERVERS.findIndex((s) => {
      try {
        const u = s.url(kind, id, season, episode)
        const baseU = u.split('?')[0]
        const baseSrc = (initialSrc || '').split('?')[0]
        return (
          baseSrc === baseU ||
          initialSrc?.startsWith(baseU) ||
          baseU?.startsWith(baseSrc) ||
          initialSrc?.includes(s.id)
        )
      } catch {
        return false
      }
    })
    const resolvedIdx = idx >= 0 ? idx : 0
    setServerIdx(resolvedIdx)
    setTried([resolvedIdx])
  }, [initialSrc, kind, id, season, episode])

  const tryNext = () => {
    const nextIdx = (serverIdx + 1) % FALLBACK_SERVERS.length
    setTried((t) => (t.includes(nextIdx) ? t : [...t, nextIdx]))
    setServerIdx(nextIdx)
    const s = FALLBACK_SERVERS[nextIdx]
    const nextUrl = s.url(kind, id, season, episode)
    setSrc(nextUrl)
    onFallback?.(s.name, nextUrl, s.id)
  }

  useEffect(() => {
    const iframe = iframeRef.current
    if (!iframe) return
    const handleLoad = () => {
      onLoad?.()
    }
    iframe.addEventListener('load', handleLoad)
    iframe.addEventListener('error', () => {
      setTimeout(tryNext, 500)
    })
    return () => {
      iframe.removeEventListener('load', handleLoad)
      iframe.removeEventListener('error', tryNext)
    }
  }, [src])

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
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

export default IframeWithFallback