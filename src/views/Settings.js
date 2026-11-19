'use client'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import Icon from '../Components/Icon'
import { useRouter } from 'next/navigation'
import Header from '../Components/Header'
import Footer from '../Components/Footer'
import toast, { Toaster } from 'react-hot-toast'

const SERVERS = [
  {
    id: 'castle',
    name: 'Earth (Direct)',
    type: 'direct',
    badge: 'Zero Ads',
    speed: 'Ultra Fast',
    desc: 'Direct multi-audio stream with Hindi, English, and Tamil tracks.',
  },
  {
    id: 'hubcloud',
    name: 'Moon (Direct)',
    type: 'direct',
    badge: 'Zero Ads',
    speed: 'Ultra Fast',
    desc: 'Direct multi-audio stream with built-in multi-language subtitles.',
  },
  {
    id: 'mars',
    name: 'Mars (Direct)',
    type: 'direct',
    badge: 'Zero Ads',
    speed: 'Ultra Fast',
    desc: 'Lightning-fast direct HLS engine with zero ad interruptions.',
  },
  {
    id: 'auto',
    name: 'Smart Auto',
    type: 'direct',
    badge: 'Recommended',
    speed: 'Fastest Available',
    desc: 'Automatically connects to the fastest working direct engine for every title.',
  },
  {
    id: 'vidqueen',
    name: 'Avalon',
    type: 'mirror',
    badge: 'HD Mirror',
    speed: 'Fast',
    desc: 'High-definition player with multi-language subtitle tracks.',
  },
  {
    id: 'cinezo',
    name: 'Apollo',
    type: 'mirror',
    badge: 'HD Mirror',
    speed: 'Fast',
    desc: 'External HD player with quick buffering and responsive playback.',
  },
  {
    id: 'vidy',
    name: 'Olympius',
    type: 'mirror',
    badge: 'Mirror',
    speed: 'Fast',
    desc: 'Adaptive multi-resolution stream for smooth playback on any connection.',
  },
  {
    id: 'atlantic',
    name: 'Atlantis',
    type: 'mirror',
    badge: 'Mirror',
    speed: 'Fast',
    desc: 'Dependable streaming mirror with high-quality playback.',
  },
  {
    id: 'vidbolt',
    name: 'Excalibur',
    type: 'mirror',
    badge: 'Mirror',
    speed: 'Fast',
    desc: 'External player with instant load times and resume support.',
  },
  {
    id: 'vidly',
    name: 'Valhalla',
    type: 'mirror',
    badge: 'Mirror',
    speed: 'Fast',
    desc: 'Multi-source external mirror with versatile fallbacks.',
  },
  {
    id: 'vidrift',
    name: 'Titan',
    type: 'mirror',
    badge: 'Mirror',
    speed: 'Ultra Fast',
    desc: 'High-definition 7Movies multi-server embed player with adaptive HLS.',
  },
]

const SUBTITLE_LANGS = [
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Spanish (Español)' },
  { code: 'fr', name: 'French (Français)' },
  { code: 'de', name: 'German (Deutsch)' },
  { code: 'it', name: 'Italian (Italiano)' },
  { code: 'pt', name: 'Portuguese (Português)' },
  { code: 'hi', name: 'Hindi (हिन्दी)' },
  { code: 'ar', name: 'Arabic (العربية)' },
  { code: 'ja', name: 'Japanese (日本語)' },
  { code: 'ko', name: 'Korean (한국어)' },
]

export default function Settings() {
  const router = useRouter()
  const [server, setServer] = useState('castle')
  const [serverFilter, setServerFilter] = useState('direct')
  const [autoplay, setAutoplay] = useState(true)
  const [autoSubtitles, setAutoSubtitles] = useState(true)
  const [subLang, setSubLang] = useState('en')
  const [subOffset, setSubOffset] = useState('0.0')
  const [quality, setQuality] = useState('1080p')
  const [adsBlocked, setAdsBlocked] = useState(false)
  const [listCount, setListCount] = useState(0)
  const [syncCode, setSyncCode] = useState('')
  const [importInput, setImportInput] = useState('')

  useEffect(() => {
    try {
      const s = localStorage.getItem('streak.server')
      if (s) {
        const found = SERVERS.find((srv) => srv.id === s)
        if (found) {
          setServer(s)
          if (found.type === 'mirror') {
            setServerFilter('all')
          }
        }
      } else {
        setServer('castle')
      }

      const isOff =
        localStorage.getItem('4movie_ads_off') === '1' ||
        sessionStorage.getItem('4movie_ads_off') === '1' ||
        (document.cookie && document.cookie.indexOf('4movie_ads_off=1') !== -1)
      setAdsBlocked(Boolean(isOff))

      const ap = localStorage.getItem('4movie.autoplay')
      if (ap !== null) setAutoplay(ap === 'true')

      const as = localStorage.getItem('4movie.subtitles.auto')
      if (as !== null) setAutoSubtitles(as === 'true')

      const sl = localStorage.getItem('4movie.subtitles.lang')
      if (sl) setSubLang(sl)

      const so = localStorage.getItem('4movie.subtitles.offset')
      if (so) setSubOffset(so)

      const q = localStorage.getItem('4movie.quality')
      if (q) setQuality(q)

      const lib = JSON.parse(localStorage.getItem('library') || '[]')
      setListCount(lib.length)
    } catch {
      /* ignore */
    }
  }, [])

  function handleServerChange(id) {
    setServer(id)
    try {
      localStorage.setItem('streak.server', id)
      toast.success(`Connected to ${SERVERS.find((s) => s.id === id)?.name || id}`)
    } catch {
      /* ignore */
    }
  }

  function handleAutoplayToggle() {
    const next = !autoplay
    setAutoplay(next)
    try {
      localStorage.setItem('4movie.autoplay', String(next))
      toast.success(next ? 'Binge mode: Next episode will play automatically' : 'Next episode autoplay disabled')
    } catch {
      /* ignore */
    }
  }

  function handleAutoSubtitlesToggle() {
    const next = !autoSubtitles
    setAutoSubtitles(next)
    try {
      localStorage.setItem('4movie.subtitles.auto', String(next))
      toast.success(next ? 'Captions will turn on automatically' : 'Captions set to manual')
    } catch {
      /* ignore */
    }
  }

  function handleAdsBlockedToggle() {
    const next = !adsBlocked
    setAdsBlocked(next)
    try {
      if (next) {
        localStorage.setItem('4movie_ads_off', '1')
        sessionStorage.setItem('4movie_ads_off', '1')
        document.cookie = '4movie_ads_off=1; path=/; max-age=31536000; SameSite=Lax'
        toast.success('Ad-free mode active — zero popups.')
      } else {
        localStorage.removeItem('4movie_ads_off')
        sessionStorage.removeItem('4movie_ads_off')
        document.cookie = '4movie_ads_off=; path=/; max-age=0; SameSite=Lax'
        toast.success('Standard mode active.')
      }
      window.dispatchEvent(new CustomEvent('4movie:ads-changed', { detail: { enabled: !next } }))
      setTimeout(() => window.location.reload(), 400)
    } catch {
      /* ignore */
    }
  }

  function handleLangChange(code) {
    setSubLang(code)
    try {
      localStorage.setItem('4movie.subtitles.lang', code)
      const langObj = SUBTITLE_LANGS.find((l) => l.code === code)
      toast.success(`Preferred language: ${langObj?.name || code}`)
    } catch {
      /* ignore */
    }
  }

  function handleOffsetChange(offset) {
    setSubOffset(offset)
    try {
      localStorage.setItem('4movie.subtitles.offset', offset)
      toast.success(`Subtitle timing offset: ${offset}s`)
    } catch {
      /* ignore */
    }
  }

  function handleQualityChange(q) {
    setQuality(q)
    try {
      localStorage.setItem('4movie.quality', q)
      toast.success(`Default video quality: ${q}`)
    } catch {
      /* ignore */
    }
  }

  function handleExportSync() {
    try {
      const data = {
        version: 1,
        date: new Date().toISOString(),
        library: JSON.parse(localStorage.getItem('library') || '[]'),
        continueWatching: JSON.parse(localStorage.getItem('continueWatching') || '[]'),
        server: localStorage.getItem('streak.server') || 'castle',
        subLang: localStorage.getItem('4movie.subtitles.lang') || 'en',
      }
      const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(data))))
      setSyncCode(encoded)
      navigator.clipboard?.writeText(encoded)
      toast.success('Sync code copied! Paste it on your other screen.')
    } catch {
      toast.error('Could not generate sync code.')
    }
  }

  function handleImportSync() {
    if (!importInput.trim()) {
      toast.error('Please paste your sync code first.')
      return
    }
    try {
      const decoded = decodeURIComponent(escape(atob(importInput.trim())))
      const parsed = JSON.parse(decoded)
      if (parsed.library && Array.isArray(parsed.library)) {
        localStorage.setItem('library', JSON.stringify(parsed.library))
        setListCount(parsed.library.length)
      }
      if (parsed.continueWatching && Array.isArray(parsed.continueWatching)) {
        localStorage.setItem('continueWatching', JSON.stringify(parsed.continueWatching))
      }
      if (parsed.server) {
        localStorage.setItem('streak.server', parsed.server)
        setServer(parsed.server)
      }
      if (parsed.subLang) {
        localStorage.setItem('4movie.subtitles.lang', parsed.subLang)
        setSubLang(parsed.subLang)
      }
      setImportInput('')
      toast.success('Library and preferences synced successfully!')
    } catch {
      toast.error('Invalid sync code. Check and try again.')
    }
  }

  function clearLibrary() {
    if (!window.confirm('Clear all saved movies and shows from your library?')) return
    try {
      localStorage.setItem('library', JSON.stringify([]))
      setListCount(0)
      toast.success('Your library has been cleared.')
    } catch {
      /* ignore */
    }
  }

  function clearAllCache() {
    if (!window.confirm('Reset all saved settings, watch history, and cache to fresh defaults?')) return
    try {
      localStorage.removeItem('library')
      localStorage.removeItem('continueWatching')
      localStorage.removeItem('streak.server')
      localStorage.removeItem('streak.modules.engine')
      localStorage.removeItem('4movie.autoplay')
      localStorage.removeItem('4movie.subtitles.auto')
      localStorage.removeItem('4movie.subtitles.lang')
      localStorage.removeItem('4movie.subtitles.offset')
      localStorage.removeItem('4movie.quality')
      localStorage.removeItem('4movie_ads_off')
      sessionStorage.removeItem('4movie_ads_off')
      document.cookie = '4movie_ads_off=; path=/; max-age=0; SameSite=Lax'
      setAdsBlocked(false)
      setServer('castle')
      setServerFilter('direct')
      setAutoplay(true)
      setAutoSubtitles(true)
      setSubLang('en')
      setSubOffset('0.0')
      setQuality('1080p')
      setListCount(0)
      toast.success('Everything reset to fresh defaults.')
    } catch {
      /* ignore */
    }
  }

  const displayedServers =
    serverFilter === 'direct'
      ? SERVERS.filter((s) => s.type === 'direct')
      : SERVERS

  return (
    <>
      <Toaster
        position="bottom-center"
        toastOptions={{
          style: {
            background: 'rgba(20, 22, 32, 0.94)',
            backdropFilter: 'blur(20px)',
            color: '#ffffff',
            border: '1px solid rgba(255, 255, 255, 0.16)',
            boxShadow: '0 12px 36px rgba(0, 0, 0, 0.7)',
            borderRadius: '12px',
            fontSize: '0.84rem',
            fontWeight: '600',
            padding: '10px 18px',
          },
        }}
      />
      <Header />
      <main className="settingsPage">
        <div className="settingsTopBar">
          <button type="button" className="settingsBackBtn" onClick={() => router.back()} aria-label="Go Back">
            <Icon name="chevron-left" />
            <span>Back</span>
          </button>
        </div>

        <div className="settingsContainer">
          {/* Warm & Human Hero Header */}
          <div className="settingsHeroCard">
            <div className="settingsHeroAvatar">
              <Icon name="sliders" />
            </div>
            <div className="settingsHeroDetails">
              <span className="settingsHeroBadge">Personalized For You</span>
              <h1 className="settingsHeroTitle">Your Experience</h1>
              <p className="settingsHeroSubtitle">
                Fine-tune how you watch, pick your go-to servers, and keep your library in sync across all your screens.
              </p>
            </div>
          </div>

          {/* Section 1: Servers & Speed */}
          <section className="settingsCard">
            <div className="settingsCardHeader">
              <div className="settingsCardIconWrap">
                <Icon name="zap" />
              </div>
              <div>
                <h2>Servers &amp; Speed</h2>
                <p>Choose where videos stream from. We’ll connect here first whenever you hit play.</p>
              </div>
            </div>

            <div className="settingsFilterRow">
              <div className="settingsPillGroup">
                <button
                  type="button"
                  className={`settingsPillBtn ${serverFilter === 'direct' ? 'is-active' : ''}`}
                  onClick={() => setServerFilter('direct')}
                >
                  Direct Engines (Zero Ads)
                </button>
                <button
                  type="button"
                  className={`settingsPillBtn ${serverFilter === 'all' ? 'is-active' : ''}`}
                  onClick={() => setServerFilter('all')}
                >
                  All Mirrors ({SERVERS.length})
                </button>
              </div>
            </div>

            <div className="settingsServerList">
              {displayedServers.map((s) => {
                const isSelected = server === s.id
                return (
                  <div
                    key={s.id}
                    className={`settingsServerItem ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => handleServerChange(s.id)}
                    role="button"
                    tabIndex={0}
                  >
                    <div className="settingsServerRadio">
                      <span className="settingsRadioCircle">
                        {isSelected && <span className="settingsRadioDot" />}
                      </span>
                    </div>
                    <div className="settingsServerContent">
                      <div className="settingsServerTop">
                        <span className="settingsServerName">{s.name}</span>
                        {s.badge && (
                          <span className={`settingsServerBadge ${s.badge.toLowerCase().replace(/\s+/g, '-')}`}>
                            {s.badge}
                          </span>
                        )}
                        <span className="settingsServerSpeed">
                          <Icon name="zap" /> {s.speed}
                        </span>
                      </div>
                      <p className="settingsServerDesc">{s.desc}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>

          {/* Section 2: How You Watch */}
          <section className="settingsCard">
            <div className="settingsCardHeader">
              <div className="settingsCardIconWrap">
                <Icon name="play" />
              </div>
              <div>
                <h2>How You Watch</h2>
                <p>Episode transitions, default resolution, and distraction-free viewing.</p>
              </div>
            </div>

            <div className="settingsRowList">
              {/* Autoplay Toggle */}
              <div className="settingsRow">
                <div className="settingsRowText">
                  <h3>Keep the binge going</h3>
                  <p>Automatically roll into the next episode without having to click anything.</p>
                </div>
                <button
                  type="button"
                  className={`settingsToggle ${autoplay ? 'is-active' : ''}`}
                  onClick={handleAutoplayToggle}
                  aria-label="Toggle autoplay next episode"
                >
                  <span className="settingsToggleThumb" />
                </button>
              </div>

              {/* Auto-Enable Subtitles */}
              <div className="settingsRow">
                <div className="settingsRowText">
                  <h3>Instant subtitles</h3>
                  <p>Automatically search and turn on captions the moment playback starts.</p>
                </div>
                <button
                  type="button"
                  className={`settingsToggle ${autoSubtitles ? 'is-active' : ''}`}
                  onClick={handleAutoSubtitlesToggle}
                  aria-label="Toggle auto-enable subtitles"
                >
                  <span className="settingsToggleThumb" />
                </button>
              </div>

              {/* Ad Blocker Protection */}
              <div className="settingsRow">
                <div className="settingsRowText">
                  <h3>Ad-free experience</h3>
                  <p>Silently block third-party popups, redirects, and tracking scripts.</p>
                </div>
                <button
                  type="button"
                  className={`settingsToggle ${adsBlocked ? 'is-active' : ''}`}
                  onClick={handleAdsBlockedToggle}
                  aria-label="Toggle ad-free protection"
                >
                  <span className="settingsToggleThumb" />
                </button>
              </div>

              {/* Preferred Quality */}
              <div className="settingsRow">
                <div className="settingsRowText">
                  <h3>Default picture crispness</h3>
                  <p>Target resolution to request whenever the server supports it.</p>
                </div>
                <div className="settingsPillGroup">
                  {['1080p', '720p', 'Auto'].map((q) => (
                    <button
                      key={q}
                      type="button"
                      className={`settingsPillBtn ${quality === q ? 'is-active' : ''}`}
                      onClick={() => handleQualityChange(q)}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Section 3: Captions & Sound */}
          <section className="settingsCard">
            <div className="settingsCardHeader">
              <div className="settingsCardIconWrap">
                <Icon name="film" />
              </div>
              <div>
                <h2>Captions &amp; Sound</h2>
                <p>Make dialogue effortless to follow in any language.</p>
              </div>
            </div>

            <div className="settingsRowList">
              {/* Preferred Subtitle Language */}
              <div className="settingsRow">
                <div className="settingsRowText">
                  <h3>Preferred language</h3>
                  <p>What language you want subtitles to show up in first.</p>
                </div>
                <div className="settingsSelectWrap">
                  <select
                    className="settingsSelect"
                    value={subLang}
                    onChange={(e) => handleLangChange(e.target.value)}
                    aria-label="Select preferred subtitle language"
                  >
                    {SUBTITLE_LANGS.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Subtitle Offset */}
              <div className="settingsRow">
                <div className="settingsRowText">
                  <h3>Sync adjustment</h3>
                  <p>Nudge subtitle timing forward or backward if audio and text ever drift.</p>
                </div>
                <div className="settingsPillGroup">
                  {['-1.0', '-0.5', '0.0', '+0.5', '+1.0', '+2.0'].map((off) => (
                    <button
                      key={off}
                      type="button"
                      className={`settingsPillBtn ${subOffset === off ? 'is-active' : ''}`}
                      onClick={() => handleOffsetChange(off)}
                    >
                      {off}s
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Section 4: Library & Devices */}
          <section className="settingsCard">
            <div className="settingsCardHeader">
              <div className="settingsCardIconWrap">
                <Icon name="bookmark" />
              </div>
              <div>
                <h2>Library &amp; Devices</h2>
                <p>Take your saved movies, shows, and progress to your phone, tablet, or TV.</p>
              </div>
            </div>

            <div className="settingsRowList">
              <div className="settingsRow">
                <div className="settingsRowText">
                  <h3>Copy to another screen</h3>
                  <p>Create a quick transfer code with your watchlist and preferences.</p>
                </div>
                <button
                  type="button"
                  className="settingsActionBtn"
                  onClick={handleExportSync}
                >
                  Generate Code
                </button>
              </div>

              {syncCode && (
                <div className="settingsSyncBox">
                  <div className="settingsSyncBoxTop">
                    <span className="settingsSyncBoxLabel">Your Sync Code (Copied to Clipboard)</span>
                    <button
                      type="button"
                      className="settingsSyncCopyLink"
                      onClick={() => {
                        navigator.clipboard?.writeText(syncCode)
                        toast.success('Sync code copied again!')
                      }}
                    >
                      Copy Again
                    </button>
                  </div>
                  <input
                    readOnly
                    value={syncCode}
                    className="settingsSyncCodeInput"
                  />
                </div>
              )}

              <div className="settingsRow" style={{ alignItems: 'flex-start' }}>
                <div className="settingsRowText">
                  <h3>Bring a library over</h3>
                  <p>Paste a transfer code from another screen to merge your watchlist and settings.</p>
                  <div className="settingsSyncInputRow">
                    <input
                      type="text"
                      placeholder="Paste your sync code here…"
                      value={importInput}
                      onChange={(e) => setImportInput(e.target.value)}
                      className="settingsInput"
                    />
                    <button
                      type="button"
                      className="settingsActionBtn is-primary"
                      onClick={handleImportSync}
                    >
                      Import
                    </button>
                  </div>
                </div>
              </div>

              <div className="settingsRow">
                <div className="settingsRowText">
                  <h3>Saved titles</h3>
                  <p>{listCount} {listCount === 1 ? 'title' : 'titles'} currently in your personal library.</p>
                </div>
                <button
                  type="button"
                  className="settingsActionBtn danger"
                  onClick={clearLibrary}
                  disabled={listCount === 0}
                >
                  Clear Library
                </button>
              </div>

              <div className="settingsRow">
                <div className="settingsRowText">
                  <h3>Start fresh</h3>
                  <p>Reset cached tokens and restore default preferences.</p>
                </div>
                <button type="button" className="settingsActionBtn" onClick={clearAllCache}>
                  Reset Everything
                </button>
              </div>
            </div>
          </section>

          {/* Section 5: Behind the Scenes */}
          <section className="settingsCard">
            <div className="settingsCardHeader">
              <div className="settingsCardIconWrap">
                <Icon name="compass" />
              </div>
              <div>
                <h2>Behind the Scenes</h2>
                <p>App details, version info, and live system health.</p>
              </div>
            </div>

            <div className="settingsAboutGrid">
              <div className="settingsAboutItem">
                <span className="settingsAboutLabel">Application</span>
                <span className="settingsAboutValue">4Movie Web</span>
              </div>
              <div className="settingsAboutItem">
                <span className="settingsAboutLabel">Version</span>
                <span className="settingsAboutValue">v2.4.0 (Global Edge)</span>
              </div>
              <div className="settingsAboutItem">
                <span className="settingsAboutLabel">Catalog Provider</span>
                <span className="settingsAboutValue">The Movie Database</span>
              </div>
              <div className="settingsAboutItem">
                <span className="settingsAboutLabel">System Status</span>
                <span className="settingsAboutValue green">
                  <span className="statusDot" /> All Systems Running
                </span>
              </div>
            </div>

            <div className="settingsDisclaimer">
              <p>
                4Movie does not host or store media files. Video streams are delivered via verified third-party embed providers and APIs.
              </p>
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </>
  )
}
