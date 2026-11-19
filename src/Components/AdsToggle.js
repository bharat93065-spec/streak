'use client'
import { useEffect, useState, useRef, useCallback } from 'react'

function readIsAdsOff() {
  if (typeof window === 'undefined') return false
  try {
    return (
      localStorage.getItem('4movie_ads_off') === '1' ||
      sessionStorage.getItem('4movie_ads_off') === '1' ||
      (typeof document !== 'undefined' && document.cookie && document.cookie.indexOf('4movie_ads_off=1') !== -1)
    )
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
        if (navigator.serviceWorker) {
          navigator.serviceWorker.getRegistrations().then((regs) => {
            regs.forEach((r) => r.unregister())
          }).catch(() => {})
        }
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
        document.cookie = '4movie_ads_off=1; path=/; max-age=31536000; SameSite=Lax'
      } catch {}
      setAdsOn(false)
      showFeedback('Ads blocked')

      // Unregister any lingering service workers from ad networks
      if (typeof navigator !== 'undefined' && navigator.serviceWorker) {
        navigator.serviceWorker.getRegistrations().then((regs) => {
          regs.forEach((r) => r.unregister())
        }).catch(() => {})
      }

      // Remove any injected ad scripts or elements immediately
      if (typeof document !== 'undefined') {
        const adElements = document.querySelectorAll(
          'script[src*="roxyfervid"], [id*="profiton"]'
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
        document.cookie = '4movie_ads_off=; path=/; max-age=0; SameSite=Lax'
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
        aria-checked={!adsOn}
        aria-label={adsOn ? 'Block ads' : 'Enable ads'}
        className={`adsToggleBtn ${adsOn ? 'is-on' : 'is-off'}`}
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          toggleAds()
        }}
        title={adsOn ? 'Ads active (click to block)' : 'Ad-Free active (click to allow)'}
      >
        {adsOn ? (
          <svg
            className="adsShieldIcon adsShieldInactive"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            <line x1="1" y1="1" x2="23" y2="23" opacity="0.6" />
          </svg>
        ) : (
          <svg
            className="adsShieldIcon adsShieldActive"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            <path d="m9 12 2 2 4-4" />
          </svg>
        )}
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
