'use client'
import { useEffect, useRef, useState } from 'react'
import { recordSourceAttempt, recordSourceSuccess, recordSourceFailure } from '../lib/sourceAnalytics'

const FALLBACK_SERVERS = [
  {
    id: 'vidlink',
    name: 'VidLink',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidlink.pro/tv/${id}/${s}/${e}`
        : `https://vidlink.pro/movie/${id}`,
  },
  {
    id: 'vidsrc',
    name: 'Olympius',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidsrc.pm/embed/tv/${id}/${s}/${e}`
        : `https://vidsrc.pm/embed/movie/${id}`,
  },
  {
    id: 'vidy',
    name: 'Excalibur',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://www.vidy.st/tv/${id}/${s}/${e}`
        : `https://www.vidy.st/movie/${id}`,
  },
  {
    id: 'cinesrc',
    name: 'Apollo',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://cinesrc.st/embed/tv/${id}?s=${s}&e=${e}`
        : `https://cinesrc.st/embed/movie/${id}`,
  },
]

function IframeWithFallback({ src: initialSrc, kind, id, season, episode, onFallback, onLoad }) {
  const [src, setSrc] = useState(initialSrc)
  const [serverIdx, setServerIdx] = useState(0)
  const [tried, setTried] = useState([0])
  const [isSlow, setIsSlow] = useState(false)
  const iframeRef = useRef(null)
  const timeoutRef = useRef(null)
  const loadStartRef = useRef(Date.now())
  const hasReportedRef = useRef(false)

  useEffect(() => {
    setSrc(initialSrc)
    setIsSlow(false)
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
    const failedServer = FALLBACK_SERVERS[serverIdx] || FALLBACK_SERVERS[0]
    if (!hasReportedRef.current) {
      recordSourceFailure(failedServer.id, isSlow ? 'Mirror timed out (>6s)' : 'Mirror load error')
      hasReportedRef.current = true
    }

    const nextIdx = (serverIdx + 1) % FALLBACK_SERVERS.length
    setTried((t) => (t.includes(nextIdx) ? t : [...t, nextIdx]))
    setServerIdx(nextIdx)
    setIsSlow(false)
    const s = FALLBACK_SERVERS[nextIdx]
    const nextUrl = s.url(kind, id, season, episode)
    setSrc(nextUrl)
    onFallback?.(s.name, nextUrl, s.id)
  }

  useEffect(() => {
    const iframe = iframeRef.current
    if (!iframe) return

    const currentServer = FALLBACK_SERVERS[serverIdx] || FALLBACK_SERVERS[0]
    loadStartRef.current = Date.now()
    hasReportedRef.current = false
    recordSourceAttempt(currentServer.id)

    // Set 6s timeout to flag slow server
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    timeoutRef.current = setTimeout(() => {
      setIsSlow(true)
    }, 6000)

    const handleLoad = () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
      setIsSlow(false)
      if (!hasReportedRef.current) {
        const elapsed = Math.max(50, Date.now() - loadStartRef.current)
        recordSourceSuccess(currentServer.id, elapsed)
        hasReportedRef.current = true
      }
      onLoad?.()
    }

    const handleError = () => {
      if (!hasReportedRef.current) {
        recordSourceFailure(currentServer.id, 'Iframe error')
        hasReportedRef.current = true
      }
      setTimeout(tryNext, 500)
    }

    iframe.addEventListener('load', handleLoad)
    iframe.addEventListener('error', handleError)

    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
      iframe.removeEventListener('load', handleLoad)
      iframe.removeEventListener('error', handleError)
      try {
        iframe.src = 'about:blank'
      } catch {}
    }
  }, [src])

  const currentServer = FALLBACK_SERVERS[serverIdx] || FALLBACK_SERVERS[0]
  const nextServer = FALLBACK_SERVERS[(serverIdx + 1) % FALLBACK_SERVERS.length]

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', background: '#000' }}>
      {isSlow && (
        <div
          style={{
            position: 'absolute',
            top: '72px',
            right: '20px',
            zIndex: 40,
            background: 'rgba(20, 20, 28, 0.92)',
            backdropFilter: 'blur(20px)',
            border: '1px solid rgba(255, 255, 255, 0.15)',
            borderRadius: '12px',
            padding: '10px 16px',
            color: '#fff',
            fontSize: '0.82rem',
            boxShadow: '0 10px 30px rgba(0,0,0,0.8)',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            animation: 'fadeIn 0.3s ease',
          }}
        >
          <span style={{ color: '#9ca3af' }}>
            {currentServer.name} taking longer than usual?
          </span>
          <button
            type="button"
            onClick={tryNext}
            style={{
              background: 'linear-gradient(135deg, #e50914, #b20710)',
              color: '#fff',
              border: 'none',
              padding: '6px 12px',
              borderRadius: '6px',
              fontWeight: 600,
              fontSize: '0.78rem',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            Switch to {nextServer.name}
          </button>
          <button
            type="button"
            onClick={() => setIsSlow(false)}
            style={{
              background: 'transparent',
              color: '#6b7280',
              border: 'none',
              cursor: 'pointer',
              padding: '4px',
              fontSize: '1rem',
              lineHeight: 1,
            }}
            aria-label="Dismiss notice"
          >
            ✕
          </button>
        </div>
      )}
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