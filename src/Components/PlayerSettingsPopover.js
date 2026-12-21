'use client'
import React, { useMemo, useState } from 'react'

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2]
const PICTURES = [
  { id: 'contain', label: 'Fit' },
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

function BackIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M15 18l-6-6 6-6" />
    </svg>
  )
}

function ChevronIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 18l6-6-6-6" />
    </svg>
  )
}

function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 6L9 17l-5-5" />
    </svg>
  )
}

export default function PlayerSettingsPopover({
  open,
  view,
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
  audioLabel,
  audioTracks,
  currentTrack,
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
}) {
  const [subFilter, setSubFilter] = useState('')

  const groupedSubs = useMemo(() => {
    const map = new Map()
    ;(subtitles || []).forEach((s) => {
      if (!s?.url) return
      const rawLang = (s.label || s.lang || 'Unknown').replace(/\s*\(\d+\)\s*$/, '').replace(/\s*-\s*.*$/, '').trim() || 'Unknown'
      if (!map.has(rawLang)) map.set(rawLang, [])
      map.get(rawLang).push(s)
    })
    const list = Array.from(map.entries()).map(([lang, items]) => ({ lang, items }))
    list.sort((a, b) => {
      if (a.lang.toLowerCase().startsWith('english')) return -1
      if (b.lang.toLowerCase().startsWith('english')) return 1
      return a.lang.localeCompare(b.lang)
    })
    if (!subFilter.trim()) return list
    const q = subFilter.trim().toLowerCase()
    return list.filter((g) => g.lang.toLowerCase().includes(q))
  }, [subtitles, subFilter])

  if (!open) return null

  const activeSubLabel = (() => {
    if (!showSubtitles || !activeSubUrl) return 'Off'
    const found = (subtitles || []).find((s) => s?.url === activeSubUrl)
    return (found?.label || found?.lang || 'On').replace(/\s*-\s*.*$/, '').trim()
  })()

  const pictureLabel = PICTURES.find((p) => p.id === picture)?.label || 'Fit'
  const sleepLabel = sleepRemainingSec > 0
    ? `${Math.ceil(sleepRemainingSec / 60)}m left`
    : sleepMinutes > 0
      ? `${sleepMinutes}m`
      : 'Off'
  const delayText = subDelay === 0 ? '0s' : `${subDelay > 0 ? '+' : ''}${subDelay.toFixed(1)}s`

  return (
    <>
      <div className="p1Backdrop" onClick={(e) => { e.stopPropagation(); onClose?.() }} />
      <div
        className="p1Popover"
        role="dialog"
        aria-label="Player settings"
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
      >
        {view === 'main' && (
          <>
            <div className="p1TileGrid">
              <button type="button" className="p1Tile" onClick={() => onViewChange('quality')}>
                <span className="p1TileLabel">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
                    <rect x="2" y="5" width="20" height="14" rx="2" />
                    <path d="M7 15v-6m4 6v-6m4 6v-6" />
                  </svg>
                  Quality
                </span>
                <span className="p1TileVal">{qualityLabel || 'Auto'}</span>
              </button>

              <button type="button" className="p1Tile" onClick={() => onViewChange('server')}>
                <span className="p1TileLabel">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
                    <rect x="3" y="4" width="18" height="6" rx="1.5" />
                    <rect x="3" y="14" width="18" height="6" rx="1.5" />
                    <circle cx="7" cy="7" r="1" fill="currentColor" />
                    <circle cx="7" cy="17" r="1" fill="currentColor" />
                  </svg>
                  Server
                </span>
                <span className="p1TileVal">{serverLabel || 'Default'}</span>
              </button>

              <button type="button" className="p1Tile" onClick={() => onViewChange('subtitles')}>
                <span className="p1TileLabel">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
                    <rect x="2" y="5" width="20" height="14" rx="2" />
                    <path d="M6 12h4m4 0h4M6 15h8" />
                  </svg>
                  Subtitles
                </span>
                <span className="p1TileVal">{activeSubLabel}</span>
              </button>

              <button
                type="button"
                className={`p1Tile${(audioTracks?.length || 0) <= 1 ? ' is-muted' : ''}`}
                onClick={() => onViewChange('audio')}
                disabled={(audioTracks?.length || 0) <= 1}
              >
                <span className="p1TileLabel">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
                    <path d="M9 18V5l12-2v13" />
                    <circle cx="6" cy="18" r="3" />
                    <circle cx="18" cy="16" r="3" />
                  </svg>
                  Audio
                </span>
                <span className="p1TileVal">{audioLabel || 'Default'}</span>
              </button>
            </div>

            <div className="p1List">
              <button type="button" className="p1Row" onClick={() => onViewChange('playback')}>
                <span className="p1RowLeft">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 14l4-4" />
                    <path d="M3.34 19a10 10 0 1 1 17.32 0" />
                  </svg>
                  Playback
                </span>
                <span className="p1RowRight">{speed}× · {pictureLabel} <ChevronIcon /></span>
              </button>

              <button type="button" className="p1Row" onClick={() => onViewChange('sleep')}>
                <span className="p1RowLeft">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                  </svg>
                  Sleep timer
                </span>
                <span className="p1RowRight">{sleepLabel} <ChevronIcon /></span>
              </button>

              <button type="button" className="p1Row" onClick={() => onToggleSubtitles?.(!showSubtitles)}>
                <span className="p1RowLeft">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="2" y="5" width="20" height="14" rx="2" />
                    <path d="M6 12h4m4 0h4M6 15h8" />
                  </svg>
                  Show subtitles
                </span>
                <span className={`p1Switch${showSubtitles ? ' is-on' : ''}`} aria-hidden="true" />
              </button>

              <button type="button" className="p1Row" onClick={() => onViewChange('subStyle')}>
                <span className="p1RowLeft">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M4 7V4h16v3M9 20h6M12 4v16" />
                  </svg>
                  Subtitle style &amp; timing
                </span>
                <span className="p1RowRight">{delayText} <ChevronIcon /></span>
              </button>
            </div>
          </>
        )}

        {view === 'playback' && (
          <div className="p1SubView">
            <button type="button" className="p1SubHead" onClick={() => onViewChange('main')}>
              <BackIcon /> <span>Playback</span>
            </button>
            <div className="p1GrpLabel">Speed</div>
            <div className="p1PillRow">
              {SPEEDS.map((v) => (
                <button
                  key={v}
                  type="button"
                  className={`p1Pill${speed === v ? ' is-on' : ''}`}
                  onClick={() => onSpeedChange?.(v)}
                >
                  {v}×
                </button>
              ))}
            </div>

            <div className="p1GrpLabel">Picture</div>
            <div className="p1PillRow">
              {PICTURES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`p1Pill${picture === p.id ? ' is-on' : ''}`}
                  onClick={() => onPictureChange?.(p.id)}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="p1GrpLabel">Skip by</div>
            <div className="p1PillRow">
              {SKIPS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`p1Pill${skipBy === s ? ' is-on' : ''}`}
                  onClick={() => onSkipByChange?.(s)}
                >
                  {s} s
                </button>
              ))}
            </div>
          </div>
        )}

        {view === 'quality' && (
          <div className="p1SubView">
            <button type="button" className="p1SubHead" onClick={() => onViewChange('main')}>
              <BackIcon /> <span>Quality</span>
            </button>
            <div className="p1ScrollList">
              {(qualityOptions || []).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`p1Option${activeQuality === opt.id ? ' is-on' : ''}`}
                  onClick={() => { onSelectQuality?.(opt); onViewChange('main') }}
                >
                  <span>{opt.label}</span>
                  {activeQuality === opt.id ? <CheckIcon /> : null}
                </button>
              ))}
            </div>
          </div>
        )}

        {view === 'server' && (
          <div className="p1SubView">
            <button type="button" className="p1SubHead" onClick={() => onViewChange('main')}>
              <BackIcon /> <span>Server</span>
            </button>
            <div className="p1ScrollList">
              {(servers || []).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`p1Option${currentServer === s.id ? ' is-on' : ''}`}
                  onClick={() => { onSelectServer?.(s.id); onClose?.() }}
                >
                  <span>{s.name || s.label || s.id}</span>
                  {currentServer === s.id ? <CheckIcon /> : null}
                </button>
              ))}
            </div>
          </div>
        )}

        {view === 'audio' && (
          <div className="p1SubView">
            <button type="button" className="p1SubHead" onClick={() => onViewChange('main')}>
              <BackIcon /> <span>Audio</span>
            </button>
            <div className="p1ScrollList">
              {(audioTracks || []).map((t, idx) => {
                const isSel = currentTrack && (currentTrack.id === t.id || currentTrack.url === t.url)
                return (
                  <button
                    key={t.id || idx}
                    type="button"
                    className={`p1Option${isSel ? ' is-on' : ''}`}
                    onClick={() => { onSelectAudio?.(t); onViewChange('main') }}
                  >
                    <span>{t.languageLabel || t.language || t.label || `Track ${idx + 1}`}</span>
                    {isSel ? <CheckIcon /> : null}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {view === 'subtitles' && (
          <div className="p1SubView">
            <button type="button" className="p1SubHead" onClick={() => onViewChange('main')}>
              <BackIcon /> <span>Subtitles</span>
            </button>
            {(subtitles?.length || 0) > 6 && (
              <input
                type="text"
                className="p1Search"
                placeholder="Search language…"
                value={subFilter}
                onChange={(e) => setSubFilter(e.target.value)}
              />
            )}
            <div className="p1ScrollList">
              <button
                type="button"
                className={`p1Option${!showSubtitles || !activeSubUrl ? ' is-on' : ''}`}
                onClick={() => { onSelectSubtitle?.(null); onViewChange('main') }}
              >
                <span>Off</span>
                {!showSubtitles || !activeSubUrl ? <CheckIcon /> : null}
              </button>
              {groupedSubs.map((g) => {
                const first = g.items[0]
                const isSel = showSubtitles && g.items.some((it) => it.url === activeSubUrl)
                return (
                  <button
                    key={g.lang}
                    type="button"
                    className={`p1Option${isSel ? ' is-on' : ''}`}
                    onClick={() => { onSelectSubtitle?.(first); onViewChange('main') }}
                  >
                    <span>{g.lang}</span>
                    <span className="p1OptMeta">
                      {g.items.length > 1 ? <span className="p1Count">{g.items.length}</span> : null}
                      {isSel ? <CheckIcon /> : null}
                    </span>
                  </button>
                )
              })}
            </div>
            <div className="p1SubFooter">
              <button type="button" className="p1FootBtn" onClick={() => onUploadSubtitle?.()}>
                + Upload .srt / .vtt
              </button>
              <button type="button" className="p1FootBtn" onClick={() => onViewChange('subStyle')}>
                Style &amp; Timing <ChevronIcon />
              </button>
            </div>
          </div>
        )}

        {view === 'sleep' && (
          <div className="p1SubView">
            <button type="button" className="p1SubHead" onClick={() => onViewChange('main')}>
              <BackIcon /> <span>Sleep timer</span>
            </button>
            <div className="p1ScrollList">
              {SLEEP_OPTIONS.map((opt) => {
                const isSel = sleepMinutes === opt.min
                return (
                  <button
                    key={opt.min}
                    type="button"
                    className={`p1Option${isSel ? ' is-on' : ''}`}
                    onClick={() => { onSleepChange?.(opt.min); onViewChange('main') }}
                  >
                    <span>{opt.label}</span>
                    {isSel ? <CheckIcon /> : null}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {view === 'subStyle' && (
          <div className="p1SubView">
            <button type="button" className="p1SubHead" onClick={() => onViewChange('main')}>
              <BackIcon /> <span>Subtitle style &amp; timing</span>
            </button>
            <div className="p1GrpLabel">Subtitle delay</div>
            <input
              type="range"
              className="p1Range"
              min={-10}
              max={10}
              step={0.5}
              value={subDelay}
              onChange={(e) => onSubDelayChange?.(Number(e.target.value))}
            />
            <div className="p1TimingRow">
              <button type="button" className="p1TimingBtn" onClick={() => onSubDelayChange?.(Math.max(-10, Number((subDelay - 0.5).toFixed(1))))}>
                ‹ Earlier
              </button>
              <span className="p1TimingVal">{subDelay.toFixed(1)} s</span>
              <button type="button" className="p1TimingBtn" onClick={() => onSubDelayChange?.(Math.min(10, Number((subDelay + 0.5).toFixed(1))))}>
                Later ›
              </button>
            </div>

            <div className="p1GrpLabel">Size</div>
            <div className="p1PillRow">
              {SUB_SIZES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`p1Pill${subSize === s.id ? ' is-on' : ''}`}
                  onClick={() => onSubSizeChange?.(s.id)}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="p1GrpLabel">Background</div>
            <div className="p1PillRow">
              {SUB_BGS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className={`p1Pill${subBg === b.id ? ' is-on' : ''}`}
                  onClick={() => onSubBgChange?.(b.id)}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  )
}
