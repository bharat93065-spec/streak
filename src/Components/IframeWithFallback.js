'use client'
import { useEffect, useRef, useState } from 'react'

const FALLBACK_SERVERS = [
  {
    id: 'vidlove',
    name: 'VidLove (Fast)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://player.vidlove.cc/embed/tv/${id}/${s}/${e}`
        : `https://player.vidlove.cc/embed/movie/${id}`,
  },
  {
    id: 'smashy',
    name: 'SmashyStream',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://embed.smashystream.com/playere.php?tmdb=${id}&season=${s}&episode=${e}`
        : `https://embed.smashystream.com/playere.php?tmdb=${id}`,
  },
  {
    id: 'vidsrc',
    name: 'VidSrc',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidsrc.pm/embed/tv/${id}/${s}/${e}`
        : `https://vidsrc.pm/embed/movie/${id}`,
  },
  {
    id: 'vidlink',
    name: 'VidLink',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidlink.pro/tv/${id}/${s}/${e}`
        : `https://vidlink.pro/movie/${id}`,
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
        return initialSrc && (initialSrc.startsWith(u) || u.startsWith(initialSrc))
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
    onFallback?.(s.name, nextUrl)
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

  const nextServer = FALLBACK_SERVERS[(serverIdx + 1) % FALLBACK_SERVERS.length]

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <iframe
        ref={iframeRef}
        src={src}
        title="stream"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        style={{ width: '100%', height: '100%', border: 'none' }}
      />
      <button
        onClick={tryNext}
        type="button"
        style={{
          position: 'absolute',
          top: '72px',
          right: '20px',
          zIndex: 40,
          padding: '8px 16px',
          background: 'rgba(0, 0, 0, 0.75)',
          backdropFilter: 'blur(8px)',
          color: '#fff',
          border: '1px solid rgba(255, 255, 255, 0.25)',
          borderRadius: '99px',
          fontSize: '12px',
          fontWeight: '600',
          cursor: 'pointer',
          boxShadow: '0 4px 12px rgba(0, 0, 0, 0.4)',
          transition: 'all 0.2s ease',
        }}
      >
        Switch to {nextServer?.name || 'next server'}
      </button>
    </div>
  )
}

export default IframeWithFallback