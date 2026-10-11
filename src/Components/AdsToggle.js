'use client'
import { useEffect, useState, useRef, useCallback } from 'react'

function readIsAdsOff() {
  if (typeof window === 'undefined') return false
  try {
    return localStorage.getItem('4movie_ads_off') === '1' || sessionStorage.getItem('4movie_ads_off') === '1'
  } catch {
    return false
  }
}

export default function AdsToggle() {
  const [adsOn, setAdsOn] = useState(() => !readIsAdsOff())
  const [toast, setToast] = useState('')
  const toastTimeoutRef = useRef(null)

  // Initialize and synchronize state from persistent storage
  useEffect(() => {
    if (typeof window === 'undefined') return
    const isOff = readIsAdsOff()
    setAdsOn(!isOff)

    // Install global popunder protection when ads are off
    const syncPopunderBlocker = () => {
      const off = readIsAdsOff()
      if (off) {
        if (!window.__4movie_orig_open) {
          window.__4movie_orig_open = window.open
          window.open = function (url, target, features) {
            if (readIsAdsOff()) {
              if (
                !url ||
                url.includes('about:blank') ||
                (!url.startsWith('/') && !url.includes(window.location.hostname))
              ) {
                return null
              }
            }
            return window.__4movie_orig_open.apply(this, arguments)
          }
        }
      }
    }

    syncPopunderBlocker()

    const handleAdsChanged = (e) => {
      if (e?.detail?.enabled !== undefined) {
        setAdsOn(e.detail.enabled)
      } else {
        setAdsOn(!readIsAdsOff())
      }
      syncPopunderBlocker()
    }

    window.addEventListener('4movie:ads-changed', handleAdsChanged)
    return () => {
      window.removeEventListener('4movie:ads-changed', handleAdsChanged)
    }
  }, [])

  const showFeedback = useCallback((msg) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current)
    setToast(msg)
    toastTimeoutRef.current = setTimeout(() => {
      setToast('')
      toastTimeoutRef.current = null
    }, 2400)
  }, [])

  const toggleAds = () => {
    if (adsOn) {
      // Turn ads OFF -> block ads across refreshes and sessions
      try {
        localStorage.setItem('4movie_ads_off', '1')
        sessionStorage.setItem('4movie_ads_off', '1')
      } catch {}
      setAdsOn(false)
      showFeedback('Ads blocked')

      // Remove any injected ad scripts or elements immediately
      if (typeof document !== 'undefined') {
        const adElements = document.querySelectorAll(
          'script[src*="al5sm.com"], script[data-zone="11985616"], [data-zone="11985616"]'
        )
        adElements.forEach((el) => el.remove())
      }

      window.dispatchEvent(
        new CustomEvent('4movie:ads-changed', { detail: { enabled: false } })
      )

      // Clean reload ensures all in-memory third-party listeners and timers are fully destroyed
      setTimeout(() => {
        window.location.reload()
      }, 350)
    } else {
      // Turn ads back ON
      try {
        localStorage.removeItem('4movie_ads_off')
        sessionStorage.removeItem('4movie_ads_off')
      } catch {}
      setAdsOn(true)
      showFeedback('Ads enabled')

      window.dispatchEvent(
        new CustomEvent('4movie:ads-changed', { detail: { enabled: true } })
      )

      setTimeout(() => {
        window.location.reload()
      }, 350)
    }
  }

  return (
    <div className="adsToggleWrapper">
      <button
        type="button"
        role="switch"
        aria-checked={adsOn}
        aria-label={adsOn ? 'Turn ads off' : 'Turn ads on'}
        className={`adsToggleBtn ${adsOn ? 'is-on' : 'is-off'}`}
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          toggleAds()
        }}
        title={adsOn ? 'Ads enabled (click to block)' : 'Ads blocked (click to enable)'}
      >
        <span className="adsToggleLabel">Ads</span>
        <span className="adsToggleTrack" aria-hidden="true">
          <span className="adsToggleThumb" />
        </span>
      </button>

      {toast && (
        <div className="adsToast" role="status" aria-live="polite">
          <span className="adsToastDot" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  )
}
