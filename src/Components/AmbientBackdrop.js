'use client'

import { useEffect, useState } from 'react'

const STORAGE_KEY = '4movie.ambient.last'
const DATA_KEY = '4movie.ambient.data'
const FALLBACK_API = 'https://api.4movie.sbs/api/tmdb/trending/all/day'
const CACHE_MAX = 24
const preblurDataCache = new Map() // url -> { src: dataUrlOrRaw, isFallbackBlur: bool }

export function toAmbientUrl(raw) {
  if (!raw || typeof raw !== 'string') return ''
  const s = raw.trim()
  if (!s) return ''
  if (s.startsWith('/')) {
    if (!/\.(jpe?g|webp)(\?|$)/i.test(s)) return ''
    return `https://image.tmdb.org/t/p/w300${s}`
  }
  if (s.includes('image.tmdb.org/t/p/')) {
    if (!/\.(jpe?g|webp)(\?|$)/i.test(s)) return ''
    const clean = s.split('?')[0]
    return clean.replace(/\/t\/p\/(original|w1280|w780|w500|w342|w300|w185)\//, '/t/p/w300/')
  }
  return ''
}

function buildPreblurredDataUrl(img) {
  const w = 96
  const h = 54
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''

  if (typeof ctx.filter === 'string') {
    ctx.filter = 'blur(6px) saturate(165%) brightness(0.84)'
    ctx.drawImage(img, -10, -6, w + 20, h + 12)
    ctx.filter = 'none'
  } else {
    // Two-stage downsample -> upsample fallback for Safari/WebView without ctx.filter
    const tiny = document.createElement('canvas')
    tiny.width = 20
    tiny.height = 12
    const tctx = tiny.getContext('2d')
    if (tctx) {
      tctx.imageSmoothingEnabled = true
      tctx.imageSmoothingQuality = 'high'
      tctx.drawImage(img, 0, 0, tiny.width, tiny.height)
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(tiny, -6, -4, w + 12, h + 8)
    } else {
      ctx.drawImage(img, 0, 0, w, h)
    }
  }
  return canvas.toDataURL('image/jpeg', 0.82)
}

function loadAmbientResult(rawUrl) {
  const clean = toAmbientUrl(rawUrl)
  if (!clean) return Promise.resolve(null)
  const hit = preblurDataCache.get(clean)
  if (hit) return Promise.resolve(hit)

  return new Promise((resolve) => {
    const img = new Image()
    // Append ?amb=1 so Safari never reuses a non-CORS cached TMDB image entry and rejects canvas readback
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    let settled = false
    const done = (res) => {
      if (settled) return
      settled = true
      if (res) {
        if (preblurDataCache.size >= CACHE_MAX) {
          const oldest = preblurDataCache.keys().next().value
          if (oldest) preblurDataCache.delete(oldest)
        }
        preblurDataCache.set(clean, res)
      }
      resolve(res)
    }
    img.onload = () => {
      try {
        const dataUrl = buildPreblurredDataUrl(img)
        if (dataUrl && dataUrl.startsWith('data:image/')) {
          try {
            localStorage.setItem(DATA_KEY, dataUrl)
            localStorage.setItem(STORAGE_KEY, clean)
          } catch {}
          done({ url: clean, src: dataUrl, isFallback: false })
          return
        }
      } catch {}
      // If canvas readback is ever blocked, fall back to plain image (never leave background black)
      done({ url: clean, src: clean, isFallback: true })
    }
    img.onerror = () => {
      // Fallback straight to the clean URL without crossOrigin so Safari still paints a glow
      done({ url: clean, src: clean, isFallback: true })
    }
    img.src = `${clean}?amb=1`
  })
}

export function setAmbientBackdrop(raw) {
  if (typeof window === 'undefined') return
  const next = toAmbientUrl(raw)
  if (!next || window.__4movieAmbientUrl === next) return
  window.__4movieAmbientUrl = next
  try {
    localStorage.setItem(STORAGE_KEY, next)
  } catch {}
  window.dispatchEvent(new CustomEvent('4movie:ambient', { detail: next }))
}

function readCachedInitial() {
  try {
    const data = localStorage.getItem(DATA_KEY) || ''
    const url = toAmbientUrl(window.__4movieAmbientUrl || localStorage.getItem(STORAGE_KEY) || '')
    if (data && data.startsWith('data:image/')) {
      return { url, src: data, isFallback: false }
    }
    if (url) return { url, src: url, isFallback: true }
  } catch {}
  return null
}

export function AmbientLayer({ url, className = '' }) {
  const [cur, setCur] = useState(null)
  const [prev, setPrev] = useState(null)

  useEffect(() => {
    const initial = (url ? preblurDataCache.get(toAmbientUrl(url)) : null) || readCachedInitial()
    if (initial) {
      setCur((existing) => existing || initial)
    }
  }, [])

  useEffect(() => {
    const target = toAmbientUrl(url)
    if (!target) return
    let cancelled = false
    loadAmbientResult(target).then((res) => {
      if (cancelled || !res) return
      setCur((existing) => {
        if (existing?.src === res.src) return existing
        if (existing?.src) setPrev(existing)
        return res
      })
    })
    return () => {
      cancelled = true
    }
  }, [url])

  return (
    <div className={`ambientBackdrop ${className}`.trim()} aria-hidden="true">
      {prev?.src && prev.src !== cur?.src && (
        <img
          key={`prev-${prev.src.slice(-28)}`}
          src={prev.src}
          alt=""
          className={`ambientBackdropImg is-prev is-ready ${prev.isFallback ? 'is-fallback-blur' : ''}`.trim()}
          decoding="async"
        />
      )}
      {cur?.src && (
        <img
          key={`cur-${cur.src.slice(-28)}`}
          src={cur.src}
          alt=""
          className={`ambientBackdropImg is-current is-ready ${cur.isFallback ? 'is-fallback-blur' : ''}`.trim()}
          decoding="async"
        />
      )}
      <div className="ambientBackdropScrim" />
    </div>
  )
}

export default function AmbientBackdrop() {
  const [targetUrl, setTargetUrl] = useState('')

  useEffect(() => {
    let initial = ''
    try {
      initial = toAmbientUrl(window.__4movieAmbientUrl || localStorage.getItem(STORAGE_KEY) || '')
    } catch {}
    if (initial) {
      window.__4movieAmbientUrl = initial
      setTargetUrl(initial)
    } else {
      fetch(FALLBACK_API)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          const item = (d?.results || []).find((x) => x?.backdrop_path || x?.poster_path)
          const pick = item?.backdrop_path || item?.poster_path
          if (pick && !window.__4movieAmbientUrl) setAmbientBackdrop(pick)
        })
        .catch(() => {})
    }

    const onUpdate = (e) => {
      const next = toAmbientUrl(e?.detail || '')
      if (next) setTargetUrl(next)
    }
    window.addEventListener('4movie:ambient', onUpdate)
    return () => window.removeEventListener('4movie:ambient', onUpdate)
  }, [])

  return <AmbientLayer url={targetUrl} />
}
