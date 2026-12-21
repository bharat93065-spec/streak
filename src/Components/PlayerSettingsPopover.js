'use client'
import React, { useMemo, useState, useEffect, useRef } from 'react'

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2]
const PICTURES = [
  { id: 'default', label: 'Fit' },
  { id: 'cover', label: 'Fill' },
  { id: 'fill', label: 'Stretch' },
]
const SKIPS = [5, 10, 15, 30]
const SLEEP_OPTIONS = [
  { min: 0, label: 'Off' },
  { min: 15, label: '15 min' },
  { min: 30, label: '30 min' },
  { min: 45, label: '45 min' },
  { min: 60, label: '60 min' },
  { min: 90, label: '90 min' },
]
const SUB_SIZES = [
  { id: 's', label: 'S' },
  { id: 'm', label: 'M' },
  { id: 'l', label: 'L' },
  { id: 'xl', label: 'XL' },
]
const SUB_BGS = [
  { id: 'none', label: 'None' },
  { id: 'soft', label: 'Soft' },
  { id: 'box', label: 'Box' },
]
const SUB_COLORS = [
  { id: 'white', label: 'White', hex: '#ffffff' },
  { id: 'yellow', label: 'Yellow', hex: '#fde047' },
  { id: 'cyan', label: 'Cyan', hex: '#67e8f9' },
]

function BackIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M19 12H5" />
      <path d="M12 19l-7-7 7-7" />
    </svg>
  )
}

function ChevronIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 18l6-6-6-6" />
    </svg>
  )
}

function CheckIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 6L9 17l-5-5" />
    </svg>
  )
}

const ISO_MAP = {
  en: 'English', eng: 'English',
  hi: 'Hindi', hin: 'Hindi',
  es: 'Spanish', spa: 'Spanish',
  fr: 'French', fra: 'French', fre: 'French',
  de: 'German', deu: 'German', ger: 'German',
  it: 'Italian', ita: 'Italian',
  pt: 'Portuguese', por: 'Portuguese',
  ar: 'Arabic', ara: 'Arabic',
  bn: 'Bengali', ben: 'Bengali',
  ta: 'Tamil', tam: 'Tamil',
  te: 'Telugu', tel: 'Telugu',
  ml: 'Malayalam', mal: 'Malayalam',
  kn: 'Kannada', kan: 'Kannada',
  mr: 'Marathi', mar: 'Marathi',
  pa: 'Punjabi', pan: 'Punjabi',
  ur: 'Urdu', urd: 'Urdu',
  ru: 'Russian', rus: 'Russian',
  ja: 'Japanese', jpn: 'Japanese',
  ko: 'Korean', kor: 'Korean',
  zh: 'Chinese', zho: 'Chinese', chi: 'Chinese',
  tr: 'Turkish', tur: 'Turkish',
  nl: 'Dutch', nld: 'Dutch', dut: 'Dutch',
  pl: 'Polish', pol: 'Polish',
  sv: 'Swedish', swe: 'Swedish',
  da: 'Danish', dan: 'Danish',
  fi: 'Finnish', fin: 'Finnish',
  no: 'Norwegian', nor: 'Norwegian',
  cs: 'Czech', ces: 'Czech', cze: 'Czech',
  el: 'Greek', ell: 'Greek', gre: 'Greek',
  he: 'Hebrew', heb: 'Hebrew',
  fa: 'Persian', fas: 'Persian', per: 'Persian',
  id: 'Indonesian', ind: 'Indonesian',
  ms: 'Malay', msa: 'Malay', may: 'Malay',
  th: 'Thai', tha: 'Thai',
  vi: 'Vietnamese', vie: 'Vietnamese',
  uk: 'Ukrainian', ukr: 'Ukrainian',
  ro: 'Romanian', ron: 'Romanian', rum: 'Romanian',
  hu: 'Hungarian', hun: 'Hungarian',
  bg: 'Bulgarian', bul: 'Bulgarian',
  sq: 'Albanian', sqi: 'Albanian', alb: 'Albanian',
}

function cleanLangName(sub) {
  const raw = (sub?.label || sub?.lang || sub?.language || 'Unknown').toString()
  const cleaned = raw
    .replace(/\s*\(\d+\)\s*$/, '')
    .replace(/\s*\[[^\]]*\]\s*/g, ' ')
    .replace(/\s*[-•|·]\s*.*$/, '')
    .replace(/\b(forced|sdh|hi|cc|hearing impaired)\b/gi, '')
    .trim()
  if (!cleaned) return 'Unknown'
  const mapped = ISO_MAP[cleaned.toLowerCase()]
  if (mapped) return mapped
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
}

export default function PlayerSettingsPopover({
  open,
  view,
  openedFromCC = false,
  onViewChange,
  onClose,
  qualityLabel,
  qualityOptions,
  activeQuality,
  onSelectQuality,
  serverLabel,
  servers,
  currentServer,
  onSelectServer,
  sourceTracks,
  currentTrack,
  onSelectSource,
  audioLabel,
  audioTracks,
  onSelectAudio,
  subtitles,
  activeSubUrl,
  showSubtitles,
  onToggleSubtitles,
  onSelectSubtitle,
  onUploadSubtitle,
  speed,
  onSpeedChange,
  picture,
  onPictureChange,
  skipBy,
  onSkipByChange,
  sleepMinutes,
  sleepRemainingSec,
  onSleepChange,
  subDelay,
  onSubDelayChange,
  subSize,
  onSubSizeChange,
  subBg,
  onSubBgChange,
  subColor,
  onSubColorChange,
}) {
  const [subFilter, setSubFilter] = useState('')
  const panelRef = useRef(null)

  useEffect(() => {
    if (!open) setSubFilter('')
  }, [open])

  const groupedSubs = useMemo(() => {
    const map = new Map()
    ;(subtitles || []).forEach((s) => {
      if (!s?.url) return
      const lang = cleanLangName(s)
      if (!map.has(lang)) map.set(lang, [])
      map.get(lang).push(s)
    })
    const list = Array.from(map.entries()).map(([lang, items]) => ({ lang, items }))
    list.sort((a, b) => {
      const aEn = a.lang.toLowerCase().startsWith('english')
      const bEn = b.lang.toLowerCase().startsWith('english')
      if (aEn && !bEn) return -1
      if (!aEn && bEn) return 1
      return a.lang.localeCompare(b.lang)
    })
    const q = subFilter.trim().toLowerCase()
    if (!q) return list
    return list.filter((g) => g.lang.toLowerCase().includes(q))
  }, [subtitles, subFilter])

  if (!open) return null

  const activeSubLabel = (() => {
    if (!showSubtitles || !activeSubUrl) return 'Off'
    const found = (subtitles || []).find((s) => s?.url === activeSubUrl)
    return found ? cleanLangName(found) : 'On'
  })()

  const activeSourceIndex = Math.max(
    0,
    (sourceTracks || []).findIndex((t) => currentTrack && (t.id === currentTrack.id || t.url === currentTrack.url))
  )
  const sourceLabel = (sourceTracks?.length || 0) > 1
    ? `${serverLabel || 'Server'} ${activeSourceIndex + 1}`
    : (serverLabel || 'Default')

  const sleepLabel = sleepRemainingSec > 0
    ? `${Math.ceil(sleepRemainingSec / 60)}m`
    : sleepMinutes > 0
      ? `${sleepMinutes}m`
      : 'Off'

  const delayLabel = subDelay === 0
    ? '0 s'
    : `${subDelay > 0 ? '+' : ''}${Number.isInteger(subDelay) ? subDelay : subDelay.toFixed(1)} s`

  const stop = (e) => {
    e.stopPropagation()
  }

  return (
    <div
      className="sm7Overlay"
      onClick={(e) => {
        e.stopPropagation()
        e.preventDefault()
        onClose?.()
      }}
      onMouseDown={stop}
      onPointerDown={stop}
      onTouchStart={stop}
      onDoubleClick={stop}
    >
      <div
        ref={panelRef}
        className={`sm7Panel sm7View-${view}`}
        role="dialog"
        aria-label="Player settings"
        onClick={stop}
        onMouseDown={stop}
        onPointerDown={stop}
        onTouchStart={stop}
        onTouchMove={stop}
        onTouchEnd={stop}
        onWheel={stop}
        onDoubleClick={stop}
      >
        {/* ==================== MAIN VIEW ==================== */}
        {view === 'main' && (
          <div className="sm7Body">
            <div className="sm7TileGrid">
              <button type="button" className="sm7Tile" onClick={() => onViewChange('quality')}>
                <span className="sm7TileTop">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="2" y="5" width="20" height="14" rx="2.5" />
                    <path d="M7.5 15V9m3.5 6V9m-3.5 3h3.5M14.5 9h2a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-2V9z" />
                  </svg>
                  Quality
                </span>
                <span className="sm7TileVal">{qualityLabel || 'Auto'}</span>
              </button>

              <button type="button" className="sm7Tile" onClick={() => onViewChange('server')}>
                <span className="sm7TileTop">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="4" width="18" height="6.5" rx="1.5" />
                    <rect x="3" y="13.5" width="18" height="6.5" rx="1.5" />
                    <circle cx="7" cy="7.25" r="0.9" fill="currentColor" />
                    <circle cx="7" cy="16.75" r="0.9" fill="currentColor" />
                  </svg>
                  Server
                </span>
                <span className="sm7TileVal">{serverLabel || 'Default'}</span>
              </button>

              <button type="button" className="sm7Tile" onClick={() => onViewChange('subtitles')}>
                <span className="sm7TileTop">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="2" y="5" width="20" height="14" rx="2.5" />
                    <path d="M6 12h4m3 0h5M6 15.5h7m3 0h2" />
                  </svg>
                  Subtitles
                </span>
                <span className="sm7TileVal">{activeSubLabel}</span>
              </button>

              <button
                type="button"
                className={`sm7Tile${(audioTracks?.length || 0) <= 1 ? ' is-disabled' : ''}`}
                disabled={(audioTracks?.length || 0) <= 1}
                onClick={() => onViewChange('audio')}
              >
                <span className="sm7TileTop">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 18V5l12-2v13" />
                    <circle cx="6" cy="18" r="3" />
                    <circle cx="18" cy="16" r="3" />
                  </svg>
                  Audio
                </span>
                <span className="sm7TileVal">{(audioTracks?.length || 0) <= 1 ? 'Default' : (audioLabel || 'Default')}</span>
              </button>
            </div>

            <div className="sm7Rows">
              {(sourceTracks?.length || 0) > 1 && (
                <button type="button" className="sm7Row" onClick={() => onViewChange('source')}>
                  <span className="sm7RowLeft">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                      <polygon points="12 2 2 7 12 12 22 7 12 2" />
                      <polyline points="2 17 12 22 22 17" />
                      <polyline points="2 12 12 17 22 12" />
                    </svg>
                    Source
                  </span>
                  <span className="sm7RowRight">{sourceLabel} <ChevronIcon /></span>
                </button>
              )}

              <button type="button" className="sm7Row" onClick={() => onViewChange('playback')}>
                <span className="sm7RowLeft">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 14l4-4" />
                    <path d="M3.34 19a10 10 0 1 1 17.32 0" />
                  </svg>
                  Playback
                </span>
                <span className="sm7RowRight">
                  {speed !== 1 || picture !== 'default'
                    ? `${speed}× · ${PICTURES.find((p) => p.id === picture)?.label || 'Fit'}`
                    : ''}
                  <ChevronIcon />
                </span>
              </button>

              <button type="button" className="sm7Row" onClick={() => onViewChange('sleep')}>
                <span className="sm7RowLeft">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                  </svg>
                  Sleep timer
                </span>
                <span className="sm7RowRight">{sleepLabel} <ChevronIcon /></span>
              </button>

              <div className="sm7Divider" />

              <button
                type="button"
                className="sm7Row"
                onClick={() => onToggleSubtitles?.(!showSubtitles)}
                role="switch"
                aria-checked={showSubtitles}
              >
                <span className="sm7RowLeft">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="2" y="5" width="20" height="14" rx="2.5" />
                    <path d="M6 12h4m3 0h5M6 15.5h7" />
                  </svg>
                  Show subtitles
                </span>
                <span className={`sm7Switch${showSubtitles ? ' is-on' : ''}`} aria-hidden="true" />
              </button>

              <button type="button" className="sm7Row" onClick={() => onViewChange('subStyle')}>
                <span className="sm7RowLeft">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 7V4h16v3M9 20h6M12 4v16" />
                  </svg>
                  Subtitle style
                </span>
                <span className="sm7RowRight"><ChevronIcon /></span>
              </button>
            </div>
          </div>
        )}

        {/* ==================== SUBTITLES VIEW ==================== */}
        {view === 'subtitles' && (
          <div className="sm7SubWrap">
            {openedFromCC ? (
              <div className="sm7HeaderPlain">Subtitles</div>
            ) : (
              <button type="button" className="sm7Header" onClick={() => onViewChange('main')}>
                <BackIcon /> <span>Subtitles</span>
              </button>
            )}

            {groupedSubs.length > 8 && (
              <div className="sm7SearchWrap">
                <input
                  type="text"
                  className="sm7Search"
                  placeholder="Search language…"
                  value={subFilter}
                  onChange={(e) => setSubFilter(e.target.value)}
                />
              </div>
            )}

            <div className="sm7Scroll">
              <button
                type="button"
                className={`sm7Opt${!showSubtitles || !activeSubUrl ? ' is-active' : ''}`}
                onClick={() => {
                  onSelectSubtitle?.(null)
                  onClose?.()
                }}
              >
                <span>Off</span>
                {!showSubtitles || !activeSubUrl ? <CheckIcon /> : null}
              </button>

              {groupedSubs.map((g) => {
                const isSel = showSubtitles && g.items.some((it) => it.url === activeSubUrl)
                return (
                  <button
                    key={g.lang}
                    type="button"
                    className={`sm7Opt${isSel ? ' is-active' : ''}`}
                    onClick={() => {
                      onSelectSubtitle?.(g.items[0])
                      if (openedFromCC) onClose?.()
                      else onViewChange('main')
                    }}
                  >
                    <span className="sm7OptLabel">{g.lang}</span>
                    <span className="sm7OptRight">
                      {g.items.length > 1 ? <span className="sm7Count">{g.items.length}</span> : null}
                      {isSel ? <CheckIcon /> : null}
                    </span>
                  </button>
                )
              })}

              {groupedSubs.length === 0 && (
                <div className="sm7Empty">No subtitles found</div>
              )}
            </div>

            <div className="sm7SubFooter">
              <button type="button" className="sm7FootBtn" onClick={() => onViewChange('subStyle')}>
                <span>Style</span> <ChevronIcon />
              </button>
              <button type="button" className="sm7FootBtn" onClick={() => onViewChange('subTiming')}>
                <span>Timing</span> <ChevronIcon />
              </button>
              <button
                type="button"
                className="sm7FootUpload"
                title="Upload .srt / .vtt subtitle"
                aria-label="Upload subtitle file"
                onClick={() => onUploadSubtitle?.()}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" />
                  <line x1="12" y1="3" x2="12" y2="15" />
                </svg>
              </button>
            </div>
          </div>
        )}

        {/* ==================== PLAYBACK VIEW ==================== */}
        {view === 'playback' && (
          <div className="sm7SubWrap">
            <button type="button" className="sm7Header" onClick={() => onViewChange('main')}>
              <BackIcon /> <span>Playback</span>
            </button>
            <div className="sm7Pad">
              <div className="sm7SecLabel">Speed</div>
              <div className="sm7PillGroup">
                {SPEEDS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    className={`sm7Pill${speed === v ? ' is-on' : ''}`}
                    onClick={() => onSpeedChange?.(v)}
                  >
                    {v}×
                  </button>
                ))}
              </div>

              <div className="sm7SecLabel">Picture</div>
              <div className="sm7PillRow3">
                {PICTURES.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`sm7Pill${picture === p.id ? ' is-on' : ''}`}
                    onClick={() => onPictureChange?.(p.id)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="sm7SecLabel">Skip by</div>
              <div className="sm7PillRow4">
                {SKIPS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`sm7Pill${skipBy === s ? ' is-on' : ''}`}
                    onClick={() => onSkipByChange?.(s)}
                  >
                    {s} s
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ==================== SUBTITLE TIMING VIEW ==================== */}
        {view === 'subTiming' && (
          <div className="sm7SubWrap">
            <button
              type="button"
              className="sm7Header"
              onClick={() => onViewChange(openedFromCC ? 'subtitles' : 'subtitles')}
            >
              <BackIcon /> <span>Subtitle timing</span>
            </button>
            <div className="sm7Pad">
              <div className="sm7SecLabel">Subtitle delay</div>
              <input
                type="range"
                className="sm7Slider"
                min={-10}
                max={10}
                step={0.5}
                value={subDelay}
                onChange={(e) => onSubDelayChange?.(Number(e.target.value))}
              />
              <div className="sm7TimingGrid">
                <button
                  type="button"
                  className="sm7TimingBtn"
                  onClick={() => onSubDelayChange?.(Math.max(-10, Number((subDelay - 0.5).toFixed(1))))}
                >
                  <span className="sm7Arrow">‹</span>
                  <span>Earlier</span>
                </button>
                <button
                  type="button"
                  className="sm7TimingVal"
                  title="Tap to reset delay to 0 s"
                  onClick={() => onSubDelayChange?.(0)}
                >
                  {delayLabel}
                </button>
                <button
                  type="button"
                  className="sm7TimingBtn"
                  onClick={() => onSubDelayChange?.(Math.min(10, Number((subDelay + 0.5).toFixed(1))))}
                >
                  <span className="sm7Arrow">›</span>
                  <span>Later</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================== SUBTITLE STYLE VIEW ==================== */}
        {view === 'subStyle' && (
          <div className="sm7SubWrap">
            <button
              type="button"
              className="sm7Header"
              onClick={() => onViewChange(openedFromCC ? 'subtitles' : 'main')}
            >
              <BackIcon /> <span>Subtitle style</span>
            </button>
            <div className="sm7Pad">
              <div className={`sm7Preview is-${subSize} bg-${subBg} color-${subColor}`}>
                <span>Sample subtitle line</span>
              </div>

              <div className="sm7SecLabel">Size</div>
              <div className="sm7PillRow4">
                {SUB_SIZES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`sm7Pill${subSize === s.id ? ' is-on' : ''}`}
                    onClick={() => onSubSizeChange?.(s.id)}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <div className="sm7SecLabel">Background</div>
              <div className="sm7PillRow3">
                {SUB_BGS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    className={`sm7Pill${subBg === b.id ? ' is-on' : ''}`}
                    onClick={() => onSubBgChange?.(b.id)}
                  >
                    {b.label}
                  </button>
                ))}
              </div>

              <div className="sm7SecLabel">Color</div>
              <div className="sm7PillRow3">
                {SUB_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`sm7Pill${subColor === c.id ? ' is-on' : ''}`}
                    onClick={() => onSubColorChange?.(c.id)}
                  >
                    <span className="sm7ColorDot" style={{ background: c.hex }} />
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ==================== QUALITY VIEW ==================== */}
        {view === 'quality' && (
          <div className="sm7SubWrap">
            <button type="button" className="sm7Header" onClick={() => onViewChange('main')}>
              <BackIcon /> <span>Quality</span>
            </button>
            <div className="sm7Scroll">
              {(qualityOptions || []).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`sm7Opt${activeQuality === opt.id ? ' is-active' : ''}`}
                  onClick={() => {
                    onSelectQuality?.(opt)
                    onViewChange('main')
                  }}
                >
                  <span>{opt.label}</span>
                  {activeQuality === opt.id ? <CheckIcon /> : null}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ==================== SERVER VIEW ==================== */}
        {view === 'server' && (
          <div className="sm7SubWrap">
            <button type="button" className="sm7Header" onClick={() => onViewChange('main')}>
              <BackIcon /> <span>Server</span>
            </button>
            <div className="sm7Scroll">
              {(servers || []).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`sm7Opt${currentServer === s.id ? ' is-active' : ''}`}
                  onClick={() => {
                    onSelectServer?.(s.id)
                    onClose?.()
                  }}
                >
                  <span>{s.name || s.label || s.id}</span>
                  {currentServer === s.id ? <CheckIcon /> : null}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ==================== SOURCE VIEW ==================== */}
        {view === 'source' && (
          <div className="sm7SubWrap">
            <button type="button" className="sm7Header" onClick={() => onViewChange('main')}>
              <BackIcon /> <span>Source</span>
            </button>
            <div className="sm7Scroll">
              {(sourceTracks || []).map((t, idx) => {
                const isSel = currentTrack && (t.id === currentTrack.id || t.url === currentTrack.url)
                return (
                  <button
                    key={t.id || idx}
                    type="button"
                    className={`sm7Opt${isSel ? ' is-active' : ''}`}
                    onClick={() => {
                      onSelectSource?.(t)
                      onClose?.()
                    }}
                  >
                    <span>{t.name || t.label || `${serverLabel || 'Source'} ${idx + 1}`}</span>
                    {isSel ? <CheckIcon /> : null}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* ==================== AUDIO VIEW ==================== */}
        {view === 'audio' && (
          <div className="sm7SubWrap">
            <button type="button" className="sm7Header" onClick={() => onViewChange('main')}>
              <BackIcon /> <span>Audio</span>
            </button>
            <div className="sm7Scroll">
              {(audioTracks || []).map((t, idx) => {
                const isSel = currentTrack && (t.id === currentTrack.id || t.url === currentTrack.url)
                return (
                  <button
                    key={t.id || idx}
                    type="button"
                    className={`sm7Opt${isSel ? ' is-active' : ''}`}
                    onClick={() => {
                      onSelectAudio?.(t)
                      onClose?.()
                    }}
                  >
                    <span>{t.languageLabel || t.language || t.label || `Track ${idx + 1}`}</span>
                    {isSel ? <CheckIcon /> : null}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* ==================== SLEEP TIMER VIEW ==================== */}
        {view === 'sleep' && (
          <div className="sm7SubWrap">
            <button type="button" className="sm7Header" onClick={() => onViewChange('main')}>
              <BackIcon /> <span>Sleep timer</span>
            </button>
            <div className="sm7Scroll">
              {SLEEP_OPTIONS.map((opt) => (
                <button
                  key={opt.min}
                  type="button"
                  className={`sm7Opt${sleepMinutes === opt.min ? ' is-active' : ''}`}
                  onClick={() => {
                    onSleepChange?.(opt.min)
                    onViewChange('main')
                  }}
                >
                  <span>{opt.label}</span>
                  {sleepMinutes === opt.min ? <CheckIcon /> : null}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
