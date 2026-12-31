'use client'

import { useEffect, useState } from 'react'

const STORAGE_KEY = '4movie.ambient.last'
const FALLBACK_API = 'https://api.4movie.sbs/api/tmdb/trending/all/day'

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
        <img
          key={`prev-${prevUrl}`}
          src={prevUrl}
          alt=""
          className="ambientBackdropImg is-prev"
          decoding="async"
        />
      )}
      {url && (
        <img
          key={`cur-${url}`}
          src={url}
          alt=""
          className="ambientBackdropImg is-current"
          decoding="async"
        />
      )}
      <div className="ambientBackdropScrim" />
    </div>
  )
}
