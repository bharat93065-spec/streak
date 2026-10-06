'use client'
import { useState, useEffect } from 'react'
import Icon from './Icon'

export default function PwaInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState(null)
  const [isIOS, setIsIOS] = useState(false)
  const [isStandalone, setIsStandalone] = useState(false)
  const [showPrompt, setShowPrompt] = useState(false)
  const [showIOSGuide, setShowIOSGuide] = useState(false)

  useEffect(() => {
    // Check if already in standalone PWA mode
    const inStandalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      window.navigator?.standalone === true

    if (inStandalone) {
      setIsStandalone(true)
      return
    }

    // Check if user dismissed previously in the last 7 days
    try {
      const dismissed = localStorage.getItem('4movie.pwa_dismissed_at')
      if (dismissed && Date.now() - Number(dismissed) < 7 * 24 * 60 * 60 * 1000) {
        return
      }
    } catch {}

    // Check for iOS
    const ua = window.navigator.userAgent
    const isIosDevice = /iPad|iPhone|iPod/.test(ua) && !window.MSStream
    setIsIOS(isIosDevice)

    // Listen for native install prompt (Android / Chrome / Edge)
    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault()
      setDeferredPrompt(e)
      setShowPrompt(true)
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)

    // On iOS Safari, show after a short delay if not standalone
    let timer = null
    if (isIosDevice) {
      timer = setTimeout(() => {
        setShowPrompt(true)
      }, 4000)
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
      if (timer) clearTimeout(timer)
    }
  }, [])

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt()
      const { outcome } = await deferredPrompt.userChoice
      if (outcome === 'accepted') {
        setShowPrompt(false)
      }
      setDeferredPrompt(null)
    } else if (isIOS) {
      setShowIOSGuide(true)
    }
  }

  const handleDismiss = () => {
    setShowPrompt(false)
    setShowIOSGuide(false)
    try {
      localStorage.setItem('4movie.pwa_dismissed_at', String(Date.now()))
    } catch {}
  }

  if (isStandalone || !showPrompt) return null

  return (
    <>
      <div className="pwaBanner">
        <div className="pwaBannerInner">
          <div className="pwaAppIcon">
            <span className="pwaIconText">4M</span>
          </div>
          <div className="pwaInfo">
            <strong className="pwaTitle">Install 4movie App</strong>
            <p className="pwaDesc">Faster launch, fullscreen cinema view & zero address bar.</p>
          </div>
          <div className="pwaActionGroup">
            <button type="button" className="pwaInstallBtn" onClick={handleInstallClick}>
              Install
            </button>
            <button
              type="button"
              className="pwaDismissBtn"
              onClick={handleDismiss}
              aria-label="Dismiss app prompt"
            >
              ✕
            </button>
          </div>
        </div>
      </div>

      {/* iOS Safari Guide Modal */}
      {showIOSGuide && (
        <div className="pwaIosOverlay" onClick={() => setShowIOSGuide(false)}>
          <div className="pwaIosModal" onClick={(e) => e.stopPropagation()}>
            <div className="pwaIosHead">
              <div className="pwaAppIcon">
                <span className="pwaIconText">4M</span>
              </div>
              <div>
                <h3>Install on iPhone / iPad</h3>
                <p>Add 4movie to your home screen for the full app experience.</p>
              </div>
              <button
                type="button"
                className="pwaIosClose"
                onClick={() => setShowIOSGuide(false)}
              >
                ✕
              </button>
            </div>

            <div className="pwaIosSteps">
              <div className="pwaIosStep">
                <div className="pwaStepNumber">1</div>
                <div className="pwaStepText">
                  Tap the <strong>Share</strong> button <span className="pwaIosSymbol">⎙</span> in Safari&apos;s bottom toolbar.
                </div>
              </div>
              <div className="pwaIosStep">
                <div className="pwaStepNumber">2</div>
                <div className="pwaStepText">
                  Scroll down the menu and tap <strong>&ldquo;Add to Home Screen&rdquo;</strong> <span className="pwaIosSymbol">⊞</span>.
                </div>
              </div>
              <div className="pwaIosStep">
                <div className="pwaStepNumber">3</div>
                <div className="pwaStepText">
                  Tap <strong>&ldquo;Add&rdquo;</strong> in the top-right corner to complete installation.
                </div>
              </div>
            </div>

            <button
              type="button"
              className="pwaIosDoneBtn"
              onClick={() => {
                setShowIOSGuide(false)
                handleDismiss()
              }}
            >
              Got it!
            </button>
          </div>
        </div>
      )}
    </>
  )
}
