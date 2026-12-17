'use client'
import { useEffect, useState, useRef, useCallback } from 'react'

function readIsAdsOff() {
  if (typeof window === 'undefined') return false
  try {
    return (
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
  const pendingOffCleanupRef = useRef(null)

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
      pendingOffCleanupRef.current?.()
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

  const commitAdsOff = useCallback(() => {
    // Turn ads OFF -> temporary session-only (no permanent 1-year cookie or localStorage)
    try {
      localStorage.removeItem('4movie_ads_off')
      sessionStorage.setItem('4movie_session_init', '1')
      sessionStorage.setItem('4movie_ads_off', '1')
      // Pure session cookie: omitting max-age and expires discards it when browser session closes
      document.cookie = '4movie_ads_off=1; path=/; SameSite=Lax'
    } catch {}
    setAdsOn(false)
    showFeedback('Ads Free enabled (session only)')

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
  }, [showFeedback])

  const setAdsEnabled = (enable) => {
    if (enable === adsOn) return
    if (!enable) {
      if (pendingOffCleanupRef.current) return
      showFeedback('Activating Ads Free…')

      // Defer setting 4movie_ads_off=1 and reloading so Profiton's mobile touch/click ad
      // listeners can trigger cleanly without being blocked by layout.js [AdBlock] or cut off by reload.
      let finished = false
      let sawHidden = false
      let fallbackTimer = null
      let hiddenWaitTimer = null

      const cleanup = () => {
        if (fallbackTimer) clearTimeout(fallbackTimer)
        if (hiddenWaitTimer) clearTimeout(hiddenWaitTimer)
        document.removeEventListener('visibilitychange', onVis)
        window.removeEventListener('focus', onFocus)
        window.removeEventListener('blur', onBlur)
        pendingOffCleanupRef.current = null
      }

      const finish = () => {
        if (finished) return
        finished = true
        cleanup()
        commitAdsOff()
      }

      const onVis = () => {
        if (document.hidden) {
          sawHidden = true
          if (fallbackTimer) {
            clearTimeout(fallbackTimer)
            fallbackTimer = null
          }
          // Safety cap if user returns via another path or browser delays visible event
          if (!hiddenWaitTimer) {
            hiddenWaitTimer = setTimeout(finish, 15000)
          }
        } else if (sawHidden) {
          setTimeout(finish, 250)
        }
      }

      const onFocus = () => {
        if (sawHidden) {
          setTimeout(finish, 250)
        }
      }

      const onBlur = () => {
        if (fallbackTimer) clearTimeout(fallbackTimer)
        fallbackTimer = setTimeout(() => {
          if (!document.hidden) finish()
        }, 1200)
      }

      pendingOffCleanupRef.current = cleanup
      document.addEventListener('visibilitychange', onVis)
      window.addEventListener('focus', onFocus)
      window.addEventListener('blur', onBlur)

      // Allow Profiton ~1.5s to open its mobile popunder/tabup before enabling ad-block & reloading
      fallbackTimer = setTimeout(finish, 1500)
    } else {
      pendingOffCleanupRef.current?.()
      // Turn ads back ON
      try {
        localStorage.removeItem('4movie_ads_off')
        sessionStorage.removeItem('4movie_ads_off')
        const d = typeof window !== 'undefined' ? window.location.hostname : ''
        document.cookie = '4movie_ads_off=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax'
        if (d) {
          document.cookie = '4movie_ads_off=; path=/; domain=' + d + '; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax'
          document.cookie = '4movie_ads_off=; path=/; domain=.' + d + '; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax'
        }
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
      <div
        className={`adsSegmentedControl ${adsOn ? 'is-ads-on' : 'is-ads-off'}`}
        role="group"
        aria-label="Ad blocker mode"
      >
        <span className="adsSegmentGlider" aria-hidden="true" />
        <button
          type="button"
          role="tab"
          aria-selected={adsOn}
          className={`adsSegmentTab ${adsOn ? 'is-active' : ''}`}
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            setAdsEnabled(true)
          }}
          title="Enable ads"
        >
          Ads
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={!adsOn}
          className={`adsSegmentTab ${!adsOn ? 'is-active' : ''}`}
          onClick={() => {
            setAdsEnabled(false)
          }}
          title="Ads Free mode"
        >
          {!adsOn && <span className="adsBlockedDot" aria-hidden="true" />}
          Ads Free
        </button>
      </div>

      {toast && (
        <div className="adsToast" role="status" aria-live="polite">
          <span className="adsToastDot" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  )
}
