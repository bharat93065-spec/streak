'use client'
import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import Icon from './Icon'

const DISMISS_KEY = '4movie_pwa_dismissed_at'
const DISMISS_MS = 7 * 24 * 60 * 60 * 1000

export default function PwaInstallPrompt() {
  const pathname = usePathname()
  const [visible, setVisible] = useState(false)
  const [deferredPrompt, setDeferredPrompt] = useState(null)
  const [isIos, setIsIos] = useState(false)
  const [iosTipOpen, setIosTipOpen] = useState(false)
  const [playerActive, setPlayerActive] = useState(false)

  const blockedRoute = pathname?.startsWith('/embed') || pathname === '/login'

  useEffect(() => {
    if (blockedRoute || typeof window === 'undefined') return

    try {
      const isStandalone =
        window.matchMedia?.('(display-mode: standalone)')?.matches ||
        window.navigator?.standalone === true
      if (isStandalone) return

      const dismissedAt = Number(localStorage.getItem(DISMISS_KEY) || 0)
      if (dismissedAt && Date.now() - dismissedAt < DISMISS_MS) return
    } catch {
      return
    }

    const ua = window.navigator.userAgent || ''
    const iosDevice = /iphone|ipad|ipod/i.test(ua) && !window.MSStream
    setIsIos(iosDevice)

    let showTimer = null
    const onBeforeInstall = (e) => {
      e.preventDefault()
      setDeferredPrompt(e)
      setVisible(true)
    }
    const onInstalled = () => {
      setVisible(false)
      setDeferredPrompt(null)
    }

    window.addEventListener('beforeinstallprompt', onBeforeInstall)
    window.addEventListener('appinstalled', onInstalled)

    // Show retention + Telegram / Install card after short engagement delay (or scroll)
    const reveal = () => setVisible(true)
    const onScroll = () => {
      if (window.scrollY > 160) {
        reveal()
        window.removeEventListener('scroll', onScroll)
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    showTimer = window.setTimeout(reveal, 8000)

    const checkPlayer = () => {
      setPlayerActive(Boolean(document.querySelector('.Player.is-open')))
    }
    checkPlayer()
    const obs = new MutationObserver(checkPlayer)
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] })

    return () => {
      if (showTimer) window.clearTimeout(showTimer)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('beforeinstallprompt', onBeforeInstall)
      window.removeEventListener('appinstalled', onInstalled)
      obs.disconnect()
    }
  }, [blockedRoute])

  if (blockedRoute || !visible || playerActive) return null

  const dismiss = (e) => {
    if (e) e.stopPropagation()
    setVisible(false)
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()))
    } catch {}
  }

  const handleInstallClick = async (e) => {
    if (e) e.stopPropagation()
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt()
        const choice = await deferredPrompt.userChoice
        if (choice?.outcome === 'accepted') {
          setVisible(false)
        }
      } catch {}
      setDeferredPrompt(null)
      return
    }

    setIosTipOpen((v) => !v)
  }

  const canInstallAction = Boolean(deferredPrompt) || isIos

  return (
    <aside className="pwaPromptDock" aria-label="Install 4movie and Join Telegram">
      <div className="pwaPromptCard">
        <button
          type="button"
          className="pwaPromptClose"
          onClick={dismiss}
          aria-label="Dismiss banner"
          title="Dismiss for 7 days"
        >
          <Icon name="x" size={14} />
        </button>

        <div className="pwaPromptRow">
          <img
            src="/icon-192.png"
            alt="4movie app icon"
            className="pwaPromptIcon"
            width={36}
            height={36}
          />
          <div className="pwaPromptCopy">
            <strong>4movie App &amp; Daily Drops</strong>
            <span>Install for 1-tap launch or join Telegram.</span>
          </div>
        </div>

        <div className="pwaPromptActions">
          {canInstallAction && (
            <button type="button" className="pwaPromptBtn is-install" onClick={handleInstallClick}>
              <Icon name="download" size={14} />
              <span>{isIos ? 'Add App' : 'Install App'}</span>
            </button>
          )}
          <a
            href="https://t.me/fourmovie_update"
            target="_blank"
            rel="noopener noreferrer"
            data-allow-external="true"
            className="pwaPromptBtn is-telegram"
            onClick={(e) => e.stopPropagation()}
          >
            <Icon name="telegram" size={14} />
            <span>@fourmovie_update</span>
          </a>
          <a
            href="https://t.me/fourmoviesearch_bot"
            target="_blank"
            rel="noopener noreferrer"
            data-allow-external="true"
            className="pwaPromptBtn is-bot pwaPromptDesktopOnly"
            title="Search any movie on Telegram"
            onClick={(e) => e.stopPropagation()}
          >
            <Icon name="search" size={14} />
            <span>Search Bot</span>
          </a>
        </div>

        {iosTipOpen && (
          <p className="pwaPromptGuide">
            {isIos
              ? 'Tap the Safari Share button at the bottom, then choose "Add to Home Screen".'
              : 'Use your browser menu -> "Install app" or press Ctrl/Cmd + D to bookmark 4movie.in.'}
          </p>
        )}
      </div>
    </aside>
  )
}
