'use client'
import { useEffect, useState } from 'react'

export const WINTER_THEME_KEY = '4movie.winterTheme'
export const WINTER_THEME_EVENT = '4movie-winter-theme-change'

/** Read persisted Winter & Christmas theme preference (enabled by default for the holiday season). */
export function readWinterThemeEnabled() {
  if (typeof window === 'undefined') return true
  try {
    const val = localStorage.getItem(WINTER_THEME_KEY)
    if (val !== null) return val === 'true'
  } catch {}
  return true
}

/** Persist and broadcast Winter & Christmas theme preference across components. */
export function writeWinterThemeEnabled(enabled) {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(WINTER_THEME_KEY, String(Boolean(enabled)))
  } catch {}
  try {
    document.documentElement.classList.toggle('winter-theme', Boolean(enabled))
  } catch {}
  try {
    window.dispatchEvent(new CustomEvent(WINTER_THEME_EVENT, { detail: { enabled: Boolean(enabled) } }))
  } catch {}
}

/** Subscribe to live Winter & Christmas theme state across views and overlays. */
export function useWinterTheme() {
  const [enabled, setEnabled] = useState(true)

  useEffect(() => {
    const sync = () => setEnabled(readWinterThemeEnabled())
    sync()
    const onChange = (e) => {
      if (typeof e?.detail?.enabled === 'boolean') {
        setEnabled(e.detail.enabled)
      } else {
        sync()
      }
    }
    window.addEventListener(WINTER_THEME_EVENT, onChange)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(WINTER_THEME_EVENT, onChange)
      window.removeEventListener('storage', sync)
    }
  }, [])

  return enabled
}
