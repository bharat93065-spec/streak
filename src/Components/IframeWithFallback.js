'use client'
import { useEffect, useRef, useState, useCallback } from 'react'
import {
  recordSourceAttempt,
  recordSourceSuccess,
  recordSourceFailure,
  sortServersByHealth,
} from '../lib/sourceAnalytics'

const FALLBACK_SERVERS = [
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


function IframeWithFallback({ src: initialSrc, kind, id, season, episode, onFallback, onLoad }) {
  const [src, setSrc] = useState(initialSrc)
  const [serverIdx, setServerIdx] = useState(0)
  const [tried, setTried] = useState([0])
  const [isSlow, setIsSlow] = useState(false)
  const [countdown, setCountdown] = useState(5)
  const [adsBlocked, setAdsBlocked] = useState(false)
  const iframeRef = useRef(null)
  const timeoutRef = useRef(null)
  const countdownIntervalRef = useRef(null)
  const loadStartRef = useRef(Date.now())
  const hasReportedRef = useRef(false)

  useEffect(() => {
    const checkAds = () => {
      try {
        const off =
          localStorage.getItem('4movie_ads_off') === '1' ||
          sessionStorage.getItem('4movie_ads_off') === '1' ||
          (document.cookie && document.cookie.indexOf('4movie_ads_off=1') !== -1)
        setAdsBlocked(Boolean(off))
      } catch {
        setAdsBlocked(false)
      }
    }
    checkAds()

    const onAdsChanged = (e) => {
      if (e?.detail?.enabled !== undefined) {
        setAdsBlocked(!e.detail.enabled)
      } else {
        checkAds()
      }
    }
    window.addEventListener('4movie:ads-changed', onAdsChanged)
    return () => window.removeEventListener('4movie:ads-changed', onAdsChanged)
  }, [])

  useEffect(() => {
    setSrc(initialSrc)
    setIsSlow(false)
    setCountdown(5)
    if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current)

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

  const tryNext = useCallback((targetIndex = null) => {
    if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current)
    const currentServer = FALLBACK_SERVERS[serverIdx] || FALLBACK_SERVERS[0]
    if (!hasReportedRef.current) {
      recordSourceFailure(currentServer.id, isSlow ? 'Mirror timed out (>6s)' : 'Mirror load error')
      hasReportedRef.current = true
    }

    let nextIdx = targetIndex
    if (nextIdx === null || typeof nextIdx !== 'number') {
      // Pick next healthiest server that hasn't been tried yet
      const untried = FALLBACK_SERVERS.filter((_, idx) => !tried.includes(idx))
      const candidates = untried.length > 0 ? untried : FALLBACK_SERVERS
      const sorted = sortServersByHealth(candidates)
      const chosen = sorted.find((s) => s.id !== currentServer.id) || sorted[0]
      nextIdx = FALLBACK_SERVERS.findIndex((s) => s.id === chosen.id)
      if (nextIdx < 0) nextIdx = (serverIdx + 1) % FALLBACK_SERVERS.length
    }

    setTried((t) => (t.includes(nextIdx) ? t : [...t, nextIdx]))
    setServerIdx(nextIdx)
    setIsSlow(false)
    setCountdown(5)
    const s = FALLBACK_SERVERS[nextIdx]
    const nextUrl = s.url(kind, id, season, episode)
    setSrc(nextUrl)
    onFallback?.(s.name, nextUrl, s.id)
  }, [serverIdx, isSlow, tried, kind, id, season, episode, onFallback])

  // Countdown auto-shift timer when mirror is slow
  useEffect(() => {
    if (isSlow) {
      setCountdown(5)
      if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current)
      countdownIntervalRef.current = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(countdownIntervalRef.current)
            tryNext()
            return 0
          }
          return prev - 1
        })
      }, 1000)
    } else {
      if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current)
    }
    return () => {
      if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current)
    }
  }, [isSlow, tryNext])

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
      if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current)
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
      setTimeout(() => tryNext(), 400)
    }

    iframe.addEventListener('load', handleLoad)
    iframe.addEventListener('error', handleError)

    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
      if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current)
      iframe.removeEventListener('load', handleLoad)
      iframe.removeEventListener('error', handleError)
    }
  }, [src, serverIdx, tryNext, onLoad])

  const currentServer = FALLBACK_SERVERS[serverIdx] || FALLBACK_SERVERS[0]
  const untried = FALLBACK_SERVERS.filter((_, idx) => !tried.includes(idx))
  const pool = untried.length > 0 ? untried : FALLBACK_SERVERS
  const sortedNext = sortServersByHealth(pool).filter((s) => s.id !== currentServer.id)
  const nextServer = sortedNext[0] || FALLBACK_SERVERS[(serverIdx + 1) % FALLBACK_SERVERS.length]

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', background: '#000' }}>
      {/* Auto-Fallback Toast with Countdown */}
      {isSlow && (
        <div
          style={{
            position: 'absolute',
            top: '64px',
            right: '16px',
            zIndex: 40,
            background: 'rgba(20, 20, 28, 0.94)',
            backdropFilter: 'blur(20px)',
            border: '1px solid rgba(255, 255, 255, 0.15)',
            borderRadius: '12px',
            padding: '12px 18px',
            color: '#fff',
            fontSize: '0.82rem',
            boxShadow: '0 12px 36px rgba(0,0,0,0.85)',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            animation: 'fadeIn 0.3s ease',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            <span style={{ color: '#f87171', fontWeight: 600 }}>
              {currentServer.name} taking longer than usual
            </span>
            <span style={{ color: '#9ca3af', fontSize: '0.75rem' }}>
              Auto-shifting to {nextServer.name} in {countdown}s…
            </span>
          </div>

          <button
            type="button"
            onClick={() => tryNext()}
            style={{
              background: 'linear-gradient(135deg, #e50914, #b20710)',
              color: '#fff',
              border: 'none',
              padding: '7px 14px',
              borderRadius: '6px',
              fontWeight: 600,
              fontSize: '0.78rem',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              boxShadow: '0 2px 8px rgba(229, 9, 20, 0.4)',
            }}
          >
            Switch to {nextServer.name} Now
          </button>

          <button
            type="button"
            onClick={() => {
              setIsSlow(false)
              if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current)
            }}
            style={{
              background: 'rgba(255, 255, 255, 0.08)',
              color: '#cbd5e1',
              border: 'none',
              padding: '6px 10px',
              borderRadius: '6px',
              fontSize: '0.75rem',
              cursor: 'pointer',
            }}
            title="Keep waiting on current server"
          >
            Keep Waiting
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
        sandbox={
          adsBlocked
            ? 'allow-scripts allow-same-origin allow-forms allow-presentation'
            : undefined
        }
        style={{ width: '100%', height: '100%', border: 'none' }}
      />
    </div>
  )
}

export default IframeWithFallback