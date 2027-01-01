'use client'

import { useEffect, useRef, useState } from 'react'

const STORAGE_KEY = '4movie.ambient.last'
const FALLBACK_API = 'https://api.4movie.sbs/api/tmdb/trending/all/day'
const CACHE_MAX = 24
const preblurCache = new Map()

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
    return s.replace(/\/t\/p\/(original|w1280|w780|w500|w342|w300|w185)\//, '/t/p/w300/')
  }
  return ''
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

function renderBlurredToCanvas(canvas, img) {
  const w = 96
  const h = 54
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, w, h)

  // Always prefer pre-blurring once into a tiny 96x54 texture so scrolling runs at a locked 60 FPS
  // with zero per-frame CSS Gaussian blur on mobile/desktop GPUs.
  if (typeof ctx.filter === 'string') {
    ctx.filter = 'blur(6px) saturate(165%) brightness(0.84)'
    ctx.drawImage(img, -10, -6, w + 20, h + 12)
    ctx.filter = 'none'
    return
  }

  // Fallback for older Safari/WebView without CanvasRenderingContext2D.filter:
  // two-stage bilinear downsample -> upsample creates an identical soft aura with zero CSS blur cost.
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

export function AmbientCanvas({ src, className = '' }) {
  const ref = useRef(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || !src) {
      setReady(false)
      return
    }
    let cancelled = false
    const cached = preblurCache.get(src)
    if (cached) {
      renderBlurredToCanvas(canvas, cached)
      setReady(true)
      return
    }
    setReady(false)
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    img.onload = () => {
      if (cancelled) return
      if (preblurCache.size >= CACHE_MAX) {
        const oldest = preblurCache.keys().next().value
        if (oldest) preblurCache.delete(oldest)
      }
      preblurCache.set(src, img)
      renderBlurredToCanvas(canvas, img)
      setReady(true)
    }
    img.src = src
    return () => {
      cancelled = true
    }
  }, [src])

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className={`ambientBackdropImg ${className} ${ready ? 'is-ready' : ''}`.trim()}
    />
  )
}

export default function AmbientBackdrop() {
  const [url, setUrl] = useState('')
  const [prevUrl, setPrevUrl] = useState('')

  useEffect(() => {
    let initial = ''
    try {
      initial = toAmbientUrl(window.__4movieAmbientUrl || localStorage.getItem(STORAGE_KEY) || '')
    } catch {}
    if (initial) {
      window.__4movieAmbientUrl = initial
      setUrl(initial)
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
      if (!next) return
      setUrl((cur) => {
        if (cur === next) return cur
        if (cur) setPrevUrl(cur)
        return next
      })
    }
    window.addEventListener('4movie:ambient', onUpdate)
    return () => window.removeEventListener('4movie:ambient', onUpdate)
  }, [])

  return (
    <div className="ambientBackdrop" aria-hidden="true">
      {prevUrl && prevUrl !== url && (
        <AmbientCanvas key={`prev-${prevUrl}`} src={prevUrl} className="is-prev" />
      )}
      {url && (
        <AmbientCanvas key={`cur-${url}`} src={url} className="is-current" />
      )}
      <div className="ambientBackdropScrim" />
    </div>
  )
}
