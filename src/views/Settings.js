'use client'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import Icon from '../Components/Icon'
import { useRouter } from 'next/navigation'
import Header from '../Components/Header'
import Footer from '../Components/Footer'
import toast, { Toaster } from 'react-hot-toast'
import { readWinterThemeEnabled, writeWinterThemeEnabled } from '../lib/winterTheme'
import './Settings.css'

const SERVERS = [
  {
    id: 'castle',
    name: 'Earth (Direct)',
    type: 'direct',
    badge: 'Zero Ads',
    speed: 'Ultra Fast',
    desc: 'Multi-audio stream with Hindi, English, and Tamil tracks.',
  },
  {
    id: 'cb',
    name: 'Star (Direct)',
    type: 'direct',
    badge: 'Zero Ads',
    speed: 'Ultra Fast',
    desc: 'Multi-provider direct HLS engine with instant fallback coverage.',
  },
  {
    id: 'saturn',
    name: 'Milky Way (Direct)',
    type: 'direct',
    badge: 'Zero Ads',
    speed: 'Ultra Fast',
    desc: 'Regional & multi-audio direct HLS CDN (Hindi, Tamil, Telugu, English).',
  },
  {
    id: 'venus',
    name: 'Venus (Direct)',
    type: 'direct',
    badge: '1080p HD',
    speed: 'Fast',
    desc: 'Standard uncompressed 1080p direct stream with multi-audio.',
  },
  {
    id: 'mars',
    name: 'Mars (Direct)',
    type: 'direct',
    badge: 'Zero Ads',
    speed: 'Ultra Fast',
    desc: 'Direct HLS engine optimized for instant buffering.',
  },
  {
    id: 'jupiter',
    name: 'Jupiter (Direct)',
    type: 'direct',
    badge: 'Zero Ads',
    speed: 'Ultra Fast',
    desc: 'Multi-provider direct scraper engine with direct HD streams.',
  },
  {
    id: 'nova',
    name: 'Nova [Anime] (Direct)',
    type: 'direct',
    badge: 'Anime 1080p',
    speed: 'Fast',
    desc: 'Dedicated anime 1080p HLS engine powered by AniKage & AniZen.',
  },
  {
    id: 'hubcloud',
    name: 'Moon [4K UHD] (Direct)',
    type: 'direct',
    badge: '4K UHD',
    speed: 'Ultra Fast',
    desc: 'True 4K UHD Master stream (3840x2160) for 4K displays.',
  },
  {
    id: 'auto',
    name: 'Smart Auto',
    type: 'direct',
    badge: 'Recommended',
    speed: 'Fastest',
    desc: 'Automatically connects to the best working direct engine.',
  },
  {
    id: 'vidlink',
    name: 'Apollo',
    type: 'mirror',
    badge: 'HD Mirror',
    speed: 'Ultra Fast',
    desc: 'Ultra-fast multi-source embed engine with multi-language subtitle tracks.',
  },
  {
    id: 'vidsrcsu',
    name: 'Athena',
    type: 'mirror',
    badge: 'HD Mirror',
    speed: 'Ultra Fast',
    desc: 'High-speed TMDB-native mirror with maximum title coverage.',
  },
  {
    id: 'autoembed',
    name: 'Asgard',
    type: 'mirror',
    badge: 'HD Mirror',
    speed: 'Fast',
    desc: 'Multi-provider mirror with automatic stream fallback.',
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
    id: 'atlantic',
    name: 'Atlantis',
    type: 'mirror',
    badge: 'Mirror',
    speed: 'Fast',
    desc: 'Dependable streaming mirror with high-quality playback.',
  },
  {
    id: 'vidy',
    name: 'Olympius',
    type: 'mirror',
    badge: 'Mirror',
    speed: 'Fast',
    desc: 'Adaptive multi-resolution stream for smooth playback.',
  },
  {
    id: 'cinesrc',
    name: 'Valhalla',
    type: 'mirror',
    badge: '1080p Mirror',
    speed: 'Ultra Fast',
    desc: 'Clean 1080p HLS mirror with multi-server fallback.',
  },
  {
    id: 'vidrock',
    name: 'Titan',
    type: 'mirror',
    badge: '1080p Mirror',
    speed: 'Ultra Fast',
    desc: 'High-speed multi-provider embed engine with 1080p playback.',
  },
  {
    id: 'vidzee',
    name: 'Hermes',
    type: 'mirror',
    badge: 'HD Mirror',
    speed: 'Fast',
    desc: 'Fast multi-server embed player with wide catalog coverage.',
  },
  {
    id: 'vidsrcto',
    name: 'Helios',
    type: 'mirror',
    badge: 'HD Mirror',
    speed: 'Fast',
    desc: 'Classic multi-mirror TMDB embed player.',
  },
  {
    id: 'vidapi',
    name: 'Elysium',
    type: 'mirror',
    badge: 'Mirror',
    speed: 'Fast',
    desc: 'Multi-host embed aggregator with fallback sources.',
  },
  {
    id: 'twoembed',
    name: 'Kronos',
    type: 'mirror',
    badge: 'Mirror',
    speed: 'Fast',
    desc: 'Broad archive mirror for older and rare titles.',
  },
  {
    id: 'viduki',
    name: 'Phoenix',
    type: 'mirror',
    badge: 'Mirror',
    speed: 'Fast',
    desc: 'Multi-engine backup mirror with automatic stream rotation.',
  },
]

const SUBTITLE_LANGS = [
  { code: 'en', name: 'English' },
  { code: 'hi', name: 'Hindi (हिन्दी)' },
  { code: 'es', name: 'Spanish (Español)' },
  { code: 'fr', name: 'French (Français)' },
  { code: 'de', name: 'German (Deutsch)' },
  { code: 'it', name: 'Italian (Italiano)' },
  { code: 'pt', name: 'Portuguese (Português)' },
  { code: 'ar', name: 'Arabic (العربية)' },
  { code: 'ja', name: 'Japanese (日本語)' },
  { code: 'ko', name: 'Korean (한국어)' },
]

const TABS = [
  { id: 'servers', label: 'SERVERS', icon: 'zap' },
  { id: 'playback', label: 'PLAYBACK', icon: 'play' },
  { id: 'captions', label: 'CAPTIONS', icon: 'film' },
  { id: 'sync', label: 'SYNC & DATA', icon: 'bookmark' },
  { id: 'embed', label: 'EMBED API', icon: 'code' },
  { id: 'system', label: 'SYSTEM', icon: 'compass' },
]

export default function Settings() {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState('servers')
  const [server, setServer] = useState('castle')
  const [serverFilter, setServerFilter] = useState('direct')
  const [autoplay, setAutoplay] = useState(true)
  const [autoSubtitles, setAutoSubtitles] = useState(true)
  const [subLang, setSubLang] = useState('en')
  const [subOffset, setSubOffset] = useState('0.0')
  const [quality, setQuality] = useState('1080p')
  const [adsBlocked, setAdsBlocked] = useState(false)
  const [winterTheme, setWinterTheme] = useState(true)
  const [listCount, setListCount] = useState(0)
  const [syncCode, setSyncCode] = useState('')
  const [importInput, setImportInput] = useState('')
  const [embedType, setEmbedType] = useState('movie')
  const [embedId, setEmbedId] = useState('872585')
  const [embedSeason, setEmbedSeason] = useState('1')
  const [embedEpisode, setEmbedEpisode] = useState('1')
  const [embedCopied, setEmbedCopied] = useState(false)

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
        sessionStorage.getItem('4movie_ads_off') === '1' ||
        (typeof document !== 'undefined' && document.cookie && document.cookie.indexOf('4movie_ads_off=1') !== -1)
      setAdsBlocked(Boolean(isOff))

      const ap = localStorage.getItem('4movie.autoplay')
      if (ap !== null) setAutoplay(ap === 'true')

      const as = localStorage.getItem('4movie.subtitles.auto')
      if (as !== null) setAutoSubtitles(as === 'true')

      if (typeof window !== 'undefined') {
        const qTab = new URLSearchParams(window.location.search).get('tab')
        if (qTab && TABS.some((t) => t.id === qTab)) {
          setActiveTab(qTab)
        }
      }

      const sl = localStorage.getItem('4movie.subtitles.lang')
      if (sl) setSubLang(sl)

      const so = localStorage.getItem('4movie.subtitles.offset')
      if (so) setSubOffset(so)

      const q = localStorage.getItem('4movie.quality')
      if (q) setQuality(q)

      const lib = JSON.parse(localStorage.getItem('library') || '[]')
      setListCount(lib.length)
      setWinterTheme(readWinterThemeEnabled())
    } catch {
      /* ignore */
    }
  }, [])

  function handleServerChange(id) {
    setServer(id)
    try {
      localStorage.setItem('streak.server', id)
      toast.success(`Server connected: ${SERVERS.find((s) => s.id === id)?.name || id}`)
    } catch {
      /* ignore */
    }
  }

  function handleAutoplayToggle() {
    const next = !autoplay
    setAutoplay(next)
    try {
      localStorage.setItem('4movie.autoplay', String(next))
      toast.success(next ? 'Autoplay enabled' : 'Autoplay disabled')
    } catch {
      /* ignore */
    }
  }

  function handleAutoSubtitlesToggle() {
    const next = !autoSubtitles
    setAutoSubtitles(next)
    try {
      localStorage.setItem('4movie.subtitles.auto', String(next))
      toast.success(next ? 'Auto-captions enabled' : 'Auto-captions disabled')
    } catch {
      /* ignore */
    }
  }

  function handleWinterThemeToggle() {
    const next = !winterTheme
    setWinterTheme(next)
    writeWinterThemeEnabled(next)
    toast.success(next ? 'Winter & Christmas theme enabled' : 'Winter & Christmas theme disabled')
  }

  function handleAdsBlockedToggle() {
    const next = !adsBlocked
    setAdsBlocked(next)
    try {
      if (next) {
        localStorage.removeItem('4movie_ads_off')
        sessionStorage.setItem('4movie_session_init', '1')
        sessionStorage.setItem('4movie_ads_off', '1')
        document.cookie = '4movie_ads_off=1; path=/; SameSite=Lax'
        toast.success('Ad-Shield enabled (session only)')
      } else {
        localStorage.removeItem('4movie_ads_off')
        sessionStorage.removeItem('4movie_ads_off')
        const d = typeof window !== 'undefined' ? window.location.hostname : ''
        document.cookie = '4movie_ads_off=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax'
        if (d) {
          document.cookie = '4movie_ads_off=; path=/; domain=' + d + '; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax'
          document.cookie = '4movie_ads_off=; path=/; domain=.' + d + '; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax'
        }
        toast.success('Ad-Shield disabled')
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
      toast.success(`Subtitle language: ${langObj?.name || code}`)
    } catch {
      /* ignore */
    }
  }

  function handleOffsetChange(offset) {
    setSubOffset(offset)
    try {
      localStorage.setItem('4movie.subtitles.offset', offset)
      toast.success(`Subtitle sync: ${offset}s`)
    } catch {
      /* ignore */
    }
  }

  function handleQualityChange(q) {
    setQuality(q)
    try {
      localStorage.setItem('4movie.quality', q)
      if (q === '4K') {
        localStorage.setItem('streak_preferred_quality', '4K (2160p)')
      } else {
        localStorage.setItem('streak_preferred_quality', q)
      }
      toast.success(`Default quality: ${q}`)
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
      toast.success('Sync code copied to clipboard')
    } catch {
      toast.error('Could not generate sync code')
    }
  }

  function handleImportSync() {
    if (!importInput.trim()) {
      toast.error('Paste your sync code first')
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
      toast.success('Data imported successfully')
    } catch {
      toast.error('Invalid sync code')
    }
  }

  function clearLibrary() {
    if (!window.confirm('Clear all saved titles from your library?')) return
    try {
      localStorage.setItem('library', JSON.stringify([]))
      setListCount(0)
      toast.success('Library cleared')
    } catch {
      /* ignore */
    }
  }

  function clearAllCache() {
    if (!window.confirm('Reset all saved settings and clear local cache?')) return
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
      toast.success('All settings reset to defaults')
    } catch {
      /* ignore */
    }
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://4movie.in'
  const embedUrl =
    embedType === 'tv'
      ? `${origin}/embed/tv/${embedId || '1399'}/${embedSeason || '1'}/${embedEpisode || '1'}`
      : `${origin}/embed/movie/${embedId || '872585'}`
  const embedIframe = `<iframe src="${embedUrl}" width="100%" height="100%" frameborder="0" allowfullscreen allow="autoplay; fullscreen; encrypted-media"></iframe>`

  const handleCopyEmbed = async () => {
    try {
      await navigator.clipboard.writeText(embedIframe)
      setEmbedCopied(true)
      toast.success('Embed iframe code copied!')
      setTimeout(() => setEmbedCopied(false), 2200)
    } catch {
      toast.error('Failed to copy embed code')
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
            background: '#0d0e12',
            color: '#ffffff',
            border: '1px solid rgba(255, 255, 255, 0.14)',
            boxShadow: '0 12px 32px rgba(0, 0, 0, 0.8)',
            borderRadius: '8px',
            fontSize: '11px',
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
            letterSpacing: '0.04em',
            padding: '8px 16px',
          },
        }}
      />
      <Header />
      <main className="archSettingsPage">
        <div className="archSettingsContainer">
          {/* Top Breadcrumb & Live Indicator */}
          <div className="archSettingsTopRow">
            <button
              type="button"
              className="archSettingsBackBtn"
              onClick={() => router.back()}
              aria-label="Go Back"
            >
              <Icon name="chevron-left" />
              <span>BACK</span>
            </button>
            <div className="archSettingsLiveBadge">
              <span className="archStatusPulseDot" />
              <span>READY</span>
            </div>
          </div>

          {/* Page Heading */}
          <header className="archSettingsHeader">
            <span className="archSettingsEyebrow">CONFIGURATION // SYSTEM</span>
            <h1 className="archSettingsTitle">SETTINGS</h1>
            <p className="archSettingsSubtitle">
              Fine-tune video engines, playback behavior, caption timing, and multi-screen sync.
            </p>
          </header>

          {/* Categorized Architectural Tabs */}
          <nav className="archSettingsTabsNav" aria-label="Settings Categories">
            <div className="archSettingsTabsScroll">
              {TABS.map((tab) => {
                const isActive = activeTab === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    className={`archSettingsTabBtn ${isActive ? 'is-active' : ''}`}
                    onClick={() => setActiveTab(tab.id)}
                  >
                    <Icon name={tab.icon} />
                    <span>{tab.label}</span>
                    {isActive && <span className="archTabActiveIndicator" />}
                  </button>
                )
              })}
            </div>
          </nav>

          {/* Tab 1: SERVERS */}
          {activeTab === 'servers' && (
            <section className="archSettingsPanel">
              <div className="archPanelHeader">
                <div>
                  <h2 className="archPanelTitle">STREAMING ENGINES</h2>
                  <p className="archPanelSubtitle">Select the primary server engine used for media playback.</p>
                </div>
                <div className="archFilterPills">
                  <button
                    type="button"
                    className={`archFilterPill ${serverFilter === 'direct' ? 'is-active' : ''}`}
                    onClick={() => setServerFilter('direct')}
                  >
                    DIRECT (ZERO ADS)
                  </button>
                  <button
                    type="button"
                    className={`archFilterPill ${serverFilter === 'all' ? 'is-active' : ''}`}
                    onClick={() => setServerFilter('all')}
                  >
                    ALL ({SERVERS.length})
                  </button>
                </div>
              </div>

              <div className="archServerGrid">
                {displayedServers.map((s) => {
                  const isSelected = server === s.id
                  return (
                    <div
                      key={s.id}
                      className={`archServerCard ${isSelected ? 'is-selected' : ''}`}
                      onClick={() => handleServerChange(s.id)}
                      role="button"
                      tabIndex={0}
                    >
                      <div className="archServerCardHead">
                        <div className="archServerRadio">
                          <span className="archRadioBox">
                            {isSelected && <span className="archRadioCheck" />}
                          </span>
                        </div>
                        <span className="archServerName">{s.name}</span>
                        {s.badge && (
                          <span className={`archServerBadge ${s.badge.toLowerCase().replace(/\s+/g, '-')}`}>
                            {s.badge}
                          </span>
                        )}
                        <span className="archServerSpeed">
                          <Icon name="zap" /> {s.speed}
                        </span>
                      </div>
                      <p className="archServerDesc">{s.desc}</p>
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          {/* Tab 2: PLAYBACK */}
          {activeTab === 'playback' && (
            <section className="archSettingsPanel">
              <div className="archPanelHeader">
                <div>
                  <h2 className="archPanelTitle">PLAYBACK BEHAVIOR</h2>
                  <p className="archPanelSubtitle">Default video controls, binge options, and ad blocking.</p>
                </div>
              </div>

              <div className="archSettingsRows">
                {/* Autoplay */}
                <div className="archRow">
                  <div className="archRowInfo">
                    <span className="archRowTitle">Autoplay Next Episode</span>
                    <span className="archRowDesc">Advance to the following episode automatically when finished.</span>
                  </div>
                  <button
                    type="button"
                    className={`archToggleSwitch ${autoplay ? 'is-active' : ''}`}
                    onClick={handleAutoplayToggle}
                    aria-label="Toggle autoplay"
                  >
                    <span className="archToggleKnob" />
                  </button>
                </div>

                {/* Auto Subtitles */}
                <div className="archRow">
                  <div className="archRowInfo">
                    <span className="archRowTitle">Auto-Enable Captions</span>
                    <span className="archRowDesc">Search and display subtitle tracks when media begins.</span>
                  </div>
                  <button
                    type="button"
                    className={`archToggleSwitch ${autoSubtitles ? 'is-active' : ''}`}
                    onClick={handleAutoSubtitlesToggle}
                    aria-label="Toggle auto subtitles"
                  >
                    <span className="archToggleKnob" />
                  </button>
                </div>

                {/* Ad Blocker */}
                <div className="archRow">
                  <div className="archRowInfo">
                    <span className="archRowTitle">Ad-Free Mode</span>
                    <span className="archRowDesc">Block video popunders and third-party redirects for this browsing session.</span>
                  </div>
                  <button
                    type="button"
                    className={`archToggleSwitch ${adsBlocked ? 'is-active' : ''}`}
                    onClick={handleAdsBlockedToggle}
                    aria-label="Toggle ad free protection"
                  >
                    <span className="archToggleKnob" />
                  </button>
                </div>

                {/* Winter & Christmas Theme */}
                <div className="archRow">
                  <div className="archRowInfo">
                    <span className="archRowTitle">Winter &amp; Christmas Theme</span>
                    <span className="archRowDesc">Festive snowfall, fairy lights, Santa logo, and Christmas Classics rail (auto-hidden during video playback).</span>
                  </div>
                  <button
                    type="button"
                    className={`archToggleSwitch ${winterTheme ? 'is-active' : ''}`}
                    onClick={handleWinterThemeToggle}
                    aria-label="Toggle Winter and Christmas theme"
                  >
                    <span className="archToggleKnob" />
                  </button>
                </div>

                {/* Quality */}
                <div className="archRow">
                  <div className="archRowInfo">
                    <span className="archRowTitle">Default Resolution</span>
                    <span className="archRowDesc">Target quality tier to request from host streams.</span>
                  </div>
                  <div className="archSegmentedGroup">
                    {['4K', '1080p', '720p', 'Auto'].map((q) => (
                      <button
                        key={q}
                        type="button"
                        className={`archSegmentedBtn ${quality === q ? 'is-active' : ''}`}
                        onClick={() => handleQualityChange(q)}
                      >
                        {q.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Tab 3: CAPTIONS */}
          {activeTab === 'captions' && (
            <section className="archSettingsPanel">
              <div className="archPanelHeader">
                <div>
                  <h2 className="archPanelTitle">CAPTIONS &amp; AUDIO</h2>
                  <p className="archPanelSubtitle">Language preferences and audio synchronization offsets.</p>
                </div>
              </div>

              <div className="archSettingsRows">
                {/* Language Select */}
                <div className="archRow">
                  <div className="archRowInfo">
                    <span className="archRowTitle">Preferred Language</span>
                    <span className="archRowDesc">Default subtitle track language selected upon playback.</span>
                  </div>
                  <div className="archSelectContainer">
                    <select
                      className="archSelect"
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
                <div className="archRow">
                  <div className="archRowInfo">
                    <span className="archRowTitle">Timing Offset</span>
                    <span className="archRowDesc">Nudge caption sync forward or backward to align with speech.</span>
                  </div>
                  <div className="archSegmentedGroup">
                    {['-1.0', '-0.5', '0.0', '+0.5', '+1.0', '+2.0'].map((off) => (
                      <button
                        key={off}
                        type="button"
                        className={`archSegmentedBtn ${subOffset === off ? 'is-active' : ''}`}
                        onClick={() => handleOffsetChange(off)}
                      >
                        {off}s
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Tab 4: SYNC & DATA */}
          {activeTab === 'sync' && (
            <section className="archSettingsPanel">
              <div className="archPanelHeader">
                <div>
                  <h2 className="archPanelTitle">DEVICE SYNC &amp; STORAGE</h2>
                  <p className="archPanelSubtitle">Transfer your watchlist and preferences between devices.</p>
                </div>
              </div>

              <div className="archSettingsRows">
                {/* Generate Code */}
                <div className="archRow">
                  <div className="archRowInfo">
                    <span className="archRowTitle">Export Sync Code</span>
                    <span className="archRowDesc">Generate a portable token with your library and configuration.</span>
                  </div>
                  <button
                    type="button"
                    className="archBtn"
                    onClick={handleExportSync}
                  >
                    GENERATE CODE
                  </button>
                </div>

                {syncCode && (
                  <div className="archSyncCard">
                    <div className="archSyncCardTop">
                      <span className="archSyncCardLabel">SYNC CODE (COPIED TO CLIPBOARD)</span>
                      <button
                        type="button"
                        className="archSyncCopyBtn"
                        onClick={() => {
                          navigator.clipboard?.writeText(syncCode)
                          toast.success('Copied to clipboard')
                        }}
                      >
                        COPY AGAIN
                      </button>
                    </div>
                    <input
                      readOnly
                      value={syncCode}
                      className="archSyncInput"
                    />
                  </div>
                )}

                {/* Import Code */}
                <div className="archRow" style={{ alignItems: 'flex-start' }}>
                  <div className="archRowInfo">
                    <span className="archRowTitle">Import Sync Code</span>
                    <span className="archRowDesc">Paste a code from another device to restore your watchlist.</span>
                    <div className="archImportRow">
                      <input
                        type="text"
                        placeholder="Paste sync code here..."
                        value={importInput}
                        onChange={(e) => setImportInput(e.target.value)}
                        className="archTextInput"
                      />
                      <button
                        type="button"
                        className="archBtn is-primary"
                        onClick={handleImportSync}
                      >
                        IMPORT
                      </button>
                    </div>
                  </div>
                </div>

                {/* Library Count */}
                <div className="archRow">
                  <div className="archRowInfo">
                    <span className="archRowTitle">Saved Watchlist</span>
                    <span className="archRowDesc">{listCount} {listCount === 1 ? 'title' : 'titles'} stored in local browser cache.</span>
                  </div>
                  <button
                    type="button"
                    className="archBtn is-danger"
                    onClick={clearLibrary}
                    disabled={listCount === 0}
                  >
                    CLEAR WATCHLIST
                  </button>
                </div>

                {/* Reset All */}
                <div className="archRow">
                  <div className="archRowInfo">
                    <span className="archRowTitle">Factory Reset</span>
                    <span className="archRowDesc">Wipe all stored tokens, history, and preferences to defaults.</span>
                  </div>
                  <button
                    type="button"
                    className="archBtn is-danger"
                    onClick={clearAllCache}
                  >
                    RESET EVERYTHING
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* Tab 5: EMBED API */}
          {activeTab === 'embed' && (
            <section className="archSettingsPanel">
              <div className="archPanelHeader">
                <div>
                  <h2 className="archPanelTitle">EMBED API &amp; IFRAMES</h2>
                  <p className="archPanelSubtitle">Embed 4movie's high-speed video player on your website, blog, or application.</p>
                </div>
              </div>

              <div className="archSettingsRows">
                {/* Media Type Selector */}
                <div className="archRow">
                  <div className="archRowInfo">
                    <span className="archRowTitle">Media Type</span>
                    <span className="archRowDesc">Choose whether to embed a full movie or an episode of a TV show.</span>
                  </div>
                  <div className="archSegmentedGroup">
                    <button
                      type="button"
                      className={`archSegmentedBtn ${embedType === 'movie' ? 'is-active' : ''}`}
                      onClick={() => setEmbedType('movie')}
                    >
                      MOVIE
                    </button>
                    <button
                      type="button"
                      className={`archSegmentedBtn ${embedType === 'tv' ? 'is-active' : ''}`}
                      onClick={() => {
                        setEmbedType('tv')
                        if (embedId === '872585') setEmbedId('1399')
                      }}
                    >
                      TV SHOW
                    </button>
                  </div>
                </div>

                {/* TMDB ID & Episode Config */}
                <div className="archRow" style={{ alignItems: 'flex-start' }}>
                  <div className="archRowInfo">
                    <span className="archRowTitle">TMDB Media ID</span>
                    <span className="archRowDesc">Enter the TheMovieDB ID of the title to stream.</span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px' }}>
                      <input
                        type="text"
                        placeholder="e.g. 872585"
                        value={embedId}
                        onChange={(e) => setEmbedId(e.target.value.replace(/[^0-9]/g, ''))}
                        className="archTextInput"
                        style={{ width: '130px' }}
                      />
                      {embedType === 'tv' && (
                        <>
                          <input
                            type="number"
                            placeholder="Season"
                            min="1"
                            value={embedSeason}
                            onChange={(e) => setEmbedSeason(e.target.value)}
                            className="archTextInput"
                            style={{ width: '90px' }}
                            title="Season Number"
                          />
                          <input
                            type="number"
                            placeholder="Episode"
                            min="1"
                            value={embedEpisode}
                            onChange={(e) => setEmbedEpisode(e.target.value)}
                            className="archTextInput"
                            style={{ width: '90px' }}
                            title="Episode Number"
                          />
                        </>
                      )}
                      <a
                        href={embedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="archBtn is-primary"
                        style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      >
                        PREVIEW EMBED ↗
                      </a>
                    </div>
                  </div>
                </div>

                {/* Live Generated Iframe */}
                <div className="archRow" style={{ alignItems: 'flex-start' }}>
                  <div className="archRowInfo" style={{ width: '100%' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span className="archRowTitle">HTML Embed Code</span>
                      <button
                        type="button"
                        className="archBtn is-primary"
                        onClick={handleCopyEmbed}
                      >
                        {embedCopied ? 'COPIED TO CLIPBOARD' : 'COPY IFRAME CODE'}
                      </button>
                    </div>
                    <textarea
                      readOnly
                      rows={3}
                      value={embedIframe}
                      className="archTextInput"
                      style={{
                        width: '100%',
                        resize: 'none',
                        height: '75px',
                        fontFamily: 'monospace',
                        fontSize: '0.82rem',
                        lineHeight: 1.4,
                      }}
                      onClick={(e) => e.target.select()}
                    />
                  </div>
                </div>

                {/* API Reference Guide */}
                <div className="archRow" style={{ alignItems: 'flex-start' }}>
                  <div className="archRowInfo" style={{ width: '100%' }}>
                    <span className="archRowTitle">API Endpoint Formats</span>
                    <span className="archRowDesc" style={{ marginBottom: '10px', display: 'block' }}>
                      Standard REST URLs for automated web scraping and CMS integrations:
                    </span>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.82rem', fontFamily: 'monospace' }}>
                      <div style={{ background: 'rgba(255,255,255,0.04)', padding: '10px 14px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.08)' }}>
                        <span style={{ color: '#94a3b8' }}># Movie Embed:</span><br />
                        <strong style={{ color: '#38bdf8' }}>{origin}/embed/movie/:tmdb_id</strong>
                      </div>
                      <div style={{ background: 'rgba(255,255,255,0.04)', padding: '10px 14px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.08)' }}>
                        <span style={{ color: '#94a3b8' }}># TV Show Episode Embed:</span><br />
                        <strong style={{ color: '#38bdf8' }}>{origin}/embed/tv/:tmdb_id/:season/:episode</strong>
                      </div>
                      <div style={{ background: 'rgba(255,255,255,0.04)', padding: '10px 14px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.08)' }}>
                        <span style={{ color: '#94a3b8' }}># Query Parameter Format:</span><br />
                        <strong style={{ color: '#38bdf8' }}>{origin}/embed?tmdb=:id&amp;type=tv&amp;s=1&amp;e=1</strong>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Tab 6: SYSTEM */}
          {activeTab === 'system' && (
            <section className="archSettingsPanel">
              <div className="archPanelHeader">
                <div>
                  <h2 className="archPanelTitle">SYSTEM SPECIFICATIONS</h2>
                  <p className="archPanelSubtitle">Application build, edge runtime, and content infrastructure.</p>
                </div>
              </div>

              <div className="archSpecGrid">
                <div className="archSpecCard">
                  <span className="archSpecKey">APPLICATION</span>
                  <span className="archSpecVal">4Movie Edge Web</span>
                </div>
                <div className="archSpecCard">
                  <span className="archSpecKey">VERSION</span>
                  <span className="archSpecVal">v2.4.0 (Global Edge)</span>
                </div>
                <div className="archSpecCard">
                  <span className="archSpecKey">INFRASTRUCTURE</span>
                  <span className="archSpecVal">Cloudflare V8 Edge</span>
                </div>
                <div className="archSpecCard">
                  <span className="archSpecKey">MEDIA ENGINE</span>
                  <span className="archSpecVal">HLS.js / HTML5 Video</span>
                </div>
                <div className="archSpecCard">
                  <span className="archSpecKey">METADATA SOURCE</span>
                  <span className="archSpecVal">TMDB API v3</span>
                </div>
                <div className="archSpecCard">
                  <span className="archSpecKey">NETWORK STATUS</span>
                  <span className="archSpecVal is-online">
                    <span className="archStatusPulseDot" /> OPERATIONAL
                  </span>
                </div>
              </div>

              <div className="archLegalNotice">
                <p>
                  4Movie does not host or store media files on its servers. Video streams and content are delivered via verified third-party API providers and media embeds.
                </p>
              </div>
            </section>
          )}
        </div>
      </main>
      <Footer />
    </>
  )
}
