'use client'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import Icon from '../Components/Icon'
import { useRouter } from 'next/navigation'
import Loading from '../Components/Loading'
import Header from '../Components/Header'
import Footer from '../Components/Footer'
import toast, { Toaster } from 'react-hot-toast'
import { getSourceAnalytics, resetSourceAnalytics, exportSourceAnalyticsJSON } from '../lib/sourceAnalytics'

const SERVERS = [
  {
    id: 'castle',
    name: 'EARTH (NO ADS)',
    speed: 'Ultra Fast',
    badge: 'Primary Direct',
    desc: 'Primary direct HLS engine with multi-language audio tracks (Hindi, English, Tamil) and zero ads.',
  },
  {
    id: 'hubcloud',
    name: 'MOON (NO ADS)',
    speed: 'Ultra Fast',
    badge: 'Secondary Direct',
    desc: 'Secondary direct multi-audio HLS engine (Hindi, English, Tamil, Telugu) with multi-language subtitles and zero ads.',
  },
  {
    id: 'mars',
    name: 'MARS (NO ADS)',
    speed: 'Ultra Fast',
    badge: 'Tertiary Direct',
    desc: 'High-speed direct HLS engine with multi-language audio tracks and zero ads.',
  },
  {
    id: 'vidlink',
    name: 'VidLink (ads)',
    speed: 'Ultra Fast',
    badge: 'Mirror',
    desc: 'Ultra fast adaptive cloud stream engine with instant start for movies and TV shows.',
  },
  {
    id: 'vidsrc',
    name: 'Olympius',
    speed: 'Fast',
    badge: 'Mirror',
    desc: 'Worldwide content mirror offering full movie and television series catalog with clean SSL.',
  },
  {
    id: 'vidy',
    name: 'Excalibur',
    speed: 'Fast',
    badge: 'Mirror',
    desc: 'Alternative high-speed adaptive HLS streaming mirror with multi-audio support.',
  },
  {
    id: 'cinesrc',
    name: 'Apollo',
    speed: 'Ultra Fast',
    badge: 'Mirror',
    desc: 'High-speed cloud stream engine with instant start for movies and TV shows.',
  },
  {
    id: 'auto',
    name: 'Auto (Prefer Direct)',
    speed: 'Adaptive',
    badge: 'Auto',
    desc: 'Prioritizes EARTH, MOON and MARS, smoothly auto-shifting to fast mirrors if unavailable on all direct servers.',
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
  const [autoplay, setAutoplay] = useState(true)
  const [autoSubtitles, setAutoSubtitles] = useState(true)
  const [subLang, setSubLang] = useState('en')
  const [subOffset, setSubOffset] = useState('0.0')
  const [quality, setQuality] = useState('1080p')
  const [listCount, setListCount] = useState(0)
  const [syncCode, setSyncCode] = useState('')
  const [importInput, setImportInput] = useState('')
  const [showSyncModal, setShowSyncModal] = useState(false)
  const [analytics, setAnalytics] = useState(null)

  useEffect(() => {
    try {
      const s = localStorage.getItem('streak.server')
      if (s && ['castle', 'hubcloud', 'mars', 'vidlink', 'vidsrc', 'vidrift', 'vidy', 'cinesrc', 'yapgrid', 'auto'].includes(s)) {
        setServer(s)
      } else {
        setServer('castle')
      }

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

      setAnalytics(getSourceAnalytics())
      const onAnalyticsChange = () => {
        setAnalytics(getSourceAnalytics())
      }
      window.addEventListener('streak:analytics-updated', onAnalyticsChange)
      return () => {
        window.removeEventListener('streak:analytics-updated', onAnalyticsChange)
      }
    } catch {
      /* ignore */
    }
  }, [])

  function handleResetAnalytics() {
    if (!window.confirm('Reset all mirror health telemetry and source analytics?')) return
    resetSourceAnalytics()
    setAnalytics(getSourceAnalytics())
    toast.success('Source health analytics have been reset.')
  }

  function handleExportAnalytics() {
    try {
      const json = exportSourceAnalyticsJSON()
      navigator.clipboard?.writeText(json)
      toast.success('Source analytics report copied to clipboard!')
    } catch {
      toast.error('Failed to copy analytics report.')
    }
  }

  function handleRefreshAnalytics() {
    setAnalytics(getSourceAnalytics())
    toast.success('Analytics refreshed.')
  }

  function handleServerChange(id) {
    setServer(id)
    try {
      localStorage.setItem('streak.server', id)
      toast.success(`Default player set to ${SERVERS.find((s) => s.id === id)?.name || id}`)
    } catch {
      /* ignore */
    }
  }

  function handleAutoplayToggle() {
    const next = !autoplay
    setAutoplay(next)
    try {
      localStorage.setItem('4movie.autoplay', String(next))
      toast.success(next ? 'Autoplay next episode enabled' : 'Autoplay next episode disabled')
    } catch {
      /* ignore */
    }
  }

  function handleAutoSubtitlesToggle() {
    const next = !autoSubtitles
    setAutoSubtitles(next)
    try {
      localStorage.setItem('4movie.subtitles.auto', String(next))
      toast.success(next ? 'Subtitles will auto-load' : 'Subtitles turned off by default')
    } catch {
      /* ignore */
    }
  }

  function handleLangChange(code) {
    setSubLang(code)
    try {
      localStorage.setItem('4movie.subtitles.lang', code)
      const langObj = SUBTITLE_LANGS.find((l) => l.code === code)
      toast.success(`Preferred subtitle language: ${langObj?.name || code}`)
    } catch {
      /* ignore */
    }
  }

  function handleOffsetChange(offset) {
    setSubOffset(offset)
    try {
      localStorage.setItem('4movie.subtitles.offset', offset)
      toast.success(`Subtitle timing offset set to ${offset}s`)
    } catch {
      /* ignore */
    }
  }

  function handleQualityChange(q) {
    setQuality(q)
    try {
      localStorage.setItem('4movie.quality', q)
      toast.success(`Default quality preference: ${q}`)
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
      toast.success('Sync Code copied to clipboard! Paste it on your other device.')
    } catch {
      toast.error('Failed to generate sync code.')
    }
  }

  function handleImportSync() {
    if (!importInput.trim()) {
      toast.error('Please paste a valid sync code first.')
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
      toast.success('Data imported successfully! Your watchlist and preferences are synchronized.')
    } catch (err) {
      toast.error('Invalid sync code format. Please check and try again.')
    }
  }

  function clearLibrary() {
    if (!window.confirm('Are you sure you want to remove all saved movies and shows from My List?')) return
    try {
      localStorage.setItem('library', JSON.stringify([]))
      setListCount(0)
      toast.success('My List has been cleared.')
    } catch {
      /* ignore */
    }
  }

  function clearAllCache() {
    if (!window.confirm('Reset app cache and temporary storage? Your preferences will be set to defaults.')) return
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
      setServer('castle')
      setAutoplay(true)
      setAutoSubtitles(true)
      setSubLang('en')
      setSubOffset('0.0')
      setQuality('1080p')
      setListCount(0)
      toast.success('Cache cleared and settings restored to default.')
    } catch {
      /* ignore */
    }
  }

  return (
    <>
      <Loading />
      <Toaster
        position="bottom-center"
        toastOptions={{
          style: {
            background: '#16161c',
            color: '#fff',
            border: '1px solid rgba(255,255,255,0.15)',
            boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
            borderRadius: '12px',
            fontSize: '0.85rem',
            fontWeight: '600',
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
          {/* Profile Header */}
          <div className="settingsHeroCard">
            <div className="settingsHeroAvatar">
              <span className="settingsHeroIcon">4M</span>
            </div>
            <div className="settingsHeroDetails">
              <div className="settingsHeroBadge">4MOVIE PRO</div>
              <h1 className="settingsHeroTitle">Settings & Preferences</h1>
              <p className="settingsHeroSubtitle">Customize your playback experience, streaming mirrors, and library.</p>
            </div>
          </div>

          {/* Section 1: Streaming Server */}
          <section className="settingsCard">
            <div className="settingsCardHeader">
              <div className="settingsCardIconWrap">
                <Icon name="tv" />
              </div>
              <div>
                <h2>Default Streaming Server</h2>
                <p>Choose your preferred primary player engine for movies and TV shows.</p>
              </div>
            </div>

            <div className="settingsServerList">
              {SERVERS.map((s) => {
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
                      <span className="settingsRadioCircle">{isSelected && <span className="settingsRadioDot" />}</span>
                    </div>
                    <div className="settingsServerContent">
                      <div className="settingsServerTop">
                        <span className="settingsServerName">{s.name}</span>
                        {s.badge && <span className={`settingsServerBadge ${s.badge.toLowerCase().replace(/\s+/g, '-')}`}>{s.badge}</span>}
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

          {/* Section 2: Server Health & Mirror Analytics */}
          <section className="settingsCard">
            <div className="settingsCardHeader" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div className="settingsCardIconWrap">
                  <Icon name="activity" />
                </div>
                <div>
                  <h2>Server Health & Mirror Diagnostics</h2>
                  <p>Real-time telemetry tracking success rates, latency, and dying mirror detections across sources.</p>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="settingsActionBtn"
                  onClick={handleRefreshAnalytics}
                  title="Refresh Health Telemetry"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '6px 12px', fontSize: '0.78rem' }}
                >
                  <Icon name="refresh-cw" size="0.85em" />
                  <span>Refresh</span>
                </button>
                <button
                  type="button"
                  className="settingsActionBtn"
                  onClick={handleExportAnalytics}
                  title="Export diagnostics JSON"
                  style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                >
                  Export JSON
                </button>
                <button
                  type="button"
                  className="settingsActionBtn danger"
                  onClick={handleResetAnalytics}
                  title="Reset source analytics"
                  style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                >
                  Reset Stats
                </button>
              </div>
            </div>

            {/* Quick Fleet Health Overview Stats */}
            <div className="analyticsFleetGrid">
              <div className="analyticsStatBox">
                <span className="analyticsStatLabel">Fleet Success Rate</span>
                <span className="analyticsStatValue">
                  {analytics?.overallRate !== null && analytics?.overallRate !== undefined ? `${analytics.overallRate}%` : 'N/A'}
                </span>
                <span className="analyticsStatSub">
                  {analytics?.totalAttempts ? `${analytics.totalSuccesses}/${analytics.totalAttempts} played` : 'No attempts logged'}
                </span>
              </div>
              <div className="analyticsStatBox healthy">
                <span className="analyticsStatLabel">Healthy Engines</span>
                <span className="analyticsStatValue green">{analytics?.healthyCount || 0}</span>
                <span className="analyticsStatSub">&gt;80% reliability</span>
              </div>
              <div className="analyticsStatBox degraded">
                <span className="analyticsStatLabel">Degraded</span>
                <span className="analyticsStatValue yellow">{analytics?.degradedCount || 0}</span>
                <span className="analyticsStatSub">50%–79% success</span>
              </div>
              <div className="analyticsStatBox dying">
                <span className="analyticsStatLabel">Dying / Failing</span>
                <span className={`analyticsStatValue ${analytics?.dyingCount > 0 ? 'red' : 'muted'}`}>
                  {analytics?.dyingCount || 0}
                </span>
                <span className="analyticsStatSub">&lt;50% success (unstable)</span>
              </div>
            </div>

            {/* Detailed per-source list */}
            <div className="analyticsSourceList">
              {analytics?.sources?.map((s) => {
                const status = s.status // 'healthy' | 'degraded' | 'dying' | 'untested'
                const statusLabel =
                  status === 'healthy'
                    ? 'Healthy'
                    : status === 'degraded'
                    ? 'Degraded'
                    : status === 'dying'
                    ? 'Dying Mirror'
                    : 'Untested'
                const progressWidth = s.successRate !== null ? `${s.successRate}%` : '0%'

                return (
                  <div key={s.id} className={`analyticsSourceRow ${status}`}>
                    <div className="analyticsSourceTop">
                      <div className="analyticsSourceIdentity">
                        <span className="analyticsSourceName">{s.name}</span>
                        <span className={`settingsServerBadge ${s.badge.toLowerCase().replace(/\s+/g, '-')}`}>{s.badge}</span>
                        <span className={`sourceHealthPill ${status}`}>
                          <span className="sourceHealthDot" />
                          {statusLabel} {s.successRate !== null ? `(${s.successRate}%)` : ''}
                        </span>
                      </div>
                      <div className="analyticsSourceMetrics">
                        <span className="metricLatency">
                          <Icon name="zap" /> {s.avgLatencyMs ? `${s.avgLatencyMs}ms` : '--'}
                        </span>
                        <span className="metricAttempts">
                          {s.attempts > 0 ? `${s.successes}/${s.attempts} ok (${s.failures} err)` : 'No attempts'}
                        </span>
                      </div>
                    </div>

                    {/* Visual Progress Bar */}
                    <div className="analyticsProgressBar">
                      <div className={`analyticsProgressFill ${status}`} style={{ width: progressWidth }} />
                    </div>

                    {/* Diagnostic Context Note */}
                    <div className="analyticsSourceBottom">
                      {status === 'dying' ? (
                        <span className="analyticsWarning">
                          ⚠️ Mirror failing frequently (&lt;50% success rate) — auto-shift will bypass or prioritize healthier engines.
                        </span>
                      ) : s.lastError ? (
                        <span className="analyticsLastError">
                          Last failure note: {s.lastError}
                        </span>
                      ) : (
                        <span className="analyticsOkNote">
                          {s.attempts > 0 ? 'Stream engine operational with active connection' : 'Ready to stream — untested on this device'}
                        </span>
                      )}
                      {s.lastSuccess && (
                        <span className="analyticsTimestamp">
                          Active {new Date(s.lastSuccess).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>

          {/* Section 3: Playback & Quality */}
          <section className="settingsCard">
            <div className="settingsCardHeader">
              <div className="settingsCardIconWrap">
                <Icon name="play" />
              </div>
              <div>
                <h2>Playback & Subtitles</h2>
                <p>Configure episode transitions and subtitle defaults.</p>
              </div>
            </div>

            <div className="settingsRowList">
              {/* Autoplay Next Toggle */}
              <div className="settingsRow">
                <div className="settingsRowText">
                  <h3>Autoplay Next Episode</h3>
                  <p>Automatically queue and start the subsequent episode when watching series.</p>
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

              {/* Subtitles Auto-Load Toggle */}
              <div className="settingsRow">
                <div className="settingsRowText">
                  <h3>Auto-Enable Subtitles</h3>
                  <p>Automatically search and load subtitles when starting playback.</p>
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

              {/* Preferred Language */}
              <div className="settingsRow">
                <div className="settingsRowText">
                  <h3>Preferred Subtitle Language</h3>
                  <p>Primary language used for automatic subtitle matching.</p>
                </div>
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

              {/* Subtitle Offset */}
              <div className="settingsRow">
                <div className="settingsRowText">
                  <h3>Subtitle Timing Offset</h3>
                  <p>Default sync offset adjustment to align subtitles with video speech.</p>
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

              {/* Preferred Quality */}
              <div className="settingsRow">
                <div className="settingsRowText">
                  <h3>Preferred Stream Quality</h3>
                  <p>Target stream resolution (subject to provider availability).</p>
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

          {/* Section 3: Cross-Device Sync & Storage */}
          <section className="settingsCard">
            <div className="settingsCardHeader">
              <div className="settingsCardIconWrap">
                <Icon name="bookmark" />
              </div>
              <div>
                <h2>Cross-Device Sync & Data</h2>
                <p>Transfer your watchlist and continue watching progress across PC, phone, or tablet.</p>
              </div>
            </div>

            <div className="settingsRowList">
              <div className="settingsRow">
                <div className="settingsRowText">
                  <h3>Sync Code Generator</h3>
                  <p>Export your saved titles and settings as a quick transfer code.</p>
                </div>
                <button
                  type="button"
                  className="settingsActionBtn"
                  onClick={handleExportSync}
                >
                  Generate Sync Code
                </button>
              </div>

              {syncCode && (
                <div style={{ background: 'rgba(255,255,255,0.04)', padding: '12px', borderRadius: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.78rem', color: '#9ca3af', fontWeight: 600 }}>Your Sync Code (Copied)</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(syncCode)
                        toast.success('Sync Code copied again!')
                      }}
                      style={{ background: 'none', border: 'none', color: '#e50914', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}
                    >
                      Copy Again
                    </button>
                  </div>
                  <input
                    readOnly
                    value={syncCode}
                    style={{ background: '#101016', border: '1px solid rgba(255,255,255,0.12)', color: '#fff', padding: '8px 12px', borderRadius: '8px', fontSize: '0.74rem', width: '100%', fontFamily: 'monospace' }}
                  />
                </div>
              )}

              <div className="settingsRow" style={{ alignItems: 'flex-start' }}>
                <div className="settingsRowText">
                  <h3>Import from Another Device</h3>
                  <p>Paste a sync code from your other device to import watchlist and history.</p>
                  <div style={{ display: 'flex', gap: '8px', marginTop: '10px', maxWidth: '420px' }}>
                    <input
                      type="text"
                      placeholder="Paste Sync Code here…"
                      value={importInput}
                      onChange={(e) => setImportInput(e.target.value)}
                      style={{ flex: 1, background: '#14141c', border: '1px solid rgba(255,255,255,0.12)', color: '#fff', padding: '7px 12px', borderRadius: '8px', fontSize: '0.8rem' }}
                    />
                    <button
                      type="button"
                      className="settingsActionBtn"
                      onClick={handleImportSync}
                      style={{ background: '#e50914', color: '#fff', borderColor: '#ff3b47' }}
                    >
                      Import
                    </button>
                  </div>
                </div>
              </div>

              <div className="settingsRow">
                <div className="settingsRowText">
                  <h3>My List</h3>
                  <p>{listCount} saved titles in your personal library.</p>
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
                  <h3>Browser Cache & Storage</h3>
                  <p>Reset stored server connections and cache tokens.</p>
                </div>
                <button type="button" className="settingsActionBtn" onClick={clearAllCache}>
                  Reset Cache
                </button>
              </div>
            </div>
          </section>

          {/* Section 4: About & System */}
          <section className="settingsCard">
            <div className="settingsCardHeader">
              <div className="settingsCardIconWrap">
                <Icon name="settings" />
              </div>
              <div>
                <h2>About 4movie.in</h2>
                <p>Application architecture and legal attributions.</p>
              </div>
            </div>

            <div className="settingsAboutGrid">
              <div className="settingsAboutItem">
                <span className="settingsAboutLabel">Application</span>
                <span className="settingsAboutValue">4movie.in Pro Web</span>
              </div>
              <div className="settingsAboutItem">
                <span className="settingsAboutLabel">Version</span>
                <span className="settingsAboutValue">v2.4.0 (Global Edge)</span>
              </div>
              <div className="settingsAboutItem">
                <span className="settingsAboutLabel">Metadata Provider</span>
                <span className="settingsAboutValue">The Movie Database (TMDb)</span>
              </div>
              <div className="settingsAboutItem">
                <span className="settingsAboutLabel">Status</span>
                <span className="settingsAboutValue green">
                  <span className="statusDot" /> All Systems Normal
                </span>
              </div>
            </div>

            <div className="settingsDisclaimer">
              <p>
                <strong>Notice:</strong> 4movie.in does not host, upload, or store media files on its servers. All video
                content is accessed via external third-party embed providers and APIs. For inquiries regarding content,
                please contact the respective media host providers directly.
              </p>
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </>
  )
}
