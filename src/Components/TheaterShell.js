'use client'
import React, { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import Icon from './Icon'
import { AmbientCanvas, toAmbientUrl } from './AmbientBackdrop'

const STILL = 'https://image.tmdb.org/t/p/w300'

/**
 * Pure Obsidian Theater wrapper (M1 + V1 server pill) around WatchPlayer.
 * Toggling fullWindow only switches container classes so video playback never reloads.
 */
export default function TheaterShell({
  fullWindow,
  onToggleFullWindow,
  onClose,
  controls,
  title,
  kind,
  season,
  selectedSeason,
  episode,
  seasonsCount = 0,
  episodes = [],
  onSelectSeason,
  onSelectEpisode,
  nextTarget,
  onNext,
  year,
  runtime,
  vote,
  overview,
  backdrop,
  saved,
  onToggleSaved,
  onShare,
  related = [],
  children,
}) {
  const [openMenu, setOpenMenu] = useState(null) // 'direct' | 'embed' | 'audio' | null
  const menuWrapRef = useRef(null)

  useEffect(() => {
    if (!openMenu) return
    const handleOutside = (e) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target)) {
        setOpenMenu(null)
      }
    }
    document.addEventListener('pointerdown', handleOutside)
    return () => document.removeEventListener('pointerdown', handleOutside)
  }, [openMenu])

  const isTv = kind === 'tv'
  const viewSeason = selectedSeason || season
  const isViewingPlayingSeason = !isTv || viewSeason === season
  const activeEp = isTv && isViewingPlayingSeason ? episodes.find((ep) => ep.n === episode) : null
  const subtitle = isTv
    ? `S${season} · E${episode}${activeEp?.title ? ` — ${activeEp.title}` : ''}`
    : [year, runtime ? `${runtime}m` : ''].filter(Boolean).join(' · ')

  const metaLine = [year, runtime ? `${runtime}m` : '', vote ? `★ ${vote}` : '']
    .filter(Boolean)
    .join(' · ')

  const synopsis = activeEp?.overview || overview
  const ambientUrl = !fullWindow ? toAmbientUrl(backdrop) : ''

  return (
    <div className={`Player is-open ${fullWindow ? 'is-full-window' : 'is-theater'}`}>
      {!fullWindow && ambientUrl && (
        <div className="ambientBackdrop theaterAmbient" aria-hidden="true">
          <AmbientCanvas key={`th-${ambientUrl}`} src={ambientUrl} className="is-current" />
          <div className="ambientBackdropScrim" />
        </div>
      )}
      <div className="theaterContainer">
        {/* Top Bar */}
        <header className="theaterTopBar">
          <div className="theaterTopLeft">
            <button
              type="button"
              className="theaterBackBtn"
              onClick={onClose}
              aria-label="Back to details"
              title="Back to details"
            >
              <Icon name="chevron-left" size={18} />
            </button>
            <div className="theaterTopTitles">
              <h1 className="theaterTitle">{title}</h1>
              {subtitle && <div className="theaterSubtitle">{subtitle}</div>}
            </div>
          </div>
          <span className="theaterNoirBrand">4MOVIE THEATER</span>
        </header>

        {/* Main 2-Column Theater Grid */}
        <div className="theaterGrid">
          <div className="theaterMain">
            <div className="theaterStage">{children}</div>
            <div id="theater-mobile-settings-slot" className="theaterMobileSettingsSlot" />

            {/* Mobile Title Row directly below player */}
            <div className="theaterMobileHead">
              <button
                type="button"
                className="theaterBackBtn"
                onClick={onClose}
                aria-label="Back to details"
              >
                <Icon name="chevron-left" size={18} />
              </button>
              <div className="theaterTopTitles">
                <h2 className="theaterTitle">{title}</h2>
                {subtitle && <div className="theaterSubtitle">{subtitle}</div>}
              </div>
            </div>

            <div className="theaterActions" ref={menuWrapRef}>
              <div className="theaterActionGroup">
                {controls && (
                  <div className="theaterDropdownWrap">
                    <div className="theaterTwinPill">
                      <button
                        type="button"
                        className={`theaterTwinSeg ${controls.isDirectMode ? 'is-active' : ''}`}
                        onClick={() => setOpenMenu((m) => (m === 'direct' ? null : 'direct'))}
                        aria-expanded={openMenu === 'direct'}
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                        </svg>
                        <span>{controls.isDirectMode ? `Direct · ${controls.directLabel}` : 'Direct'}</span>
                        <Icon name="chevron-down" size={12} />
                      </button>
                      <button
                        type="button"
                        className={`theaterTwinSeg ${!controls.isDirectMode ? 'is-active' : ''}`}
                        onClick={() => setOpenMenu((m) => (m === 'embed' ? null : 'embed'))}
                        aria-expanded={openMenu === 'embed'}
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <rect x="3" y="3" width="7" height="7" />
                          <rect x="14" y="3" width="7" height="7" />
                          <rect x="14" y="14" width="7" height="7" />
                          <rect x="3" y="14" width="7" height="7" />
                        </svg>
                        <span>{!controls.isDirectMode ? `Embeds · ${controls.embedLabel}` : 'Embeds'}</span>
                        <Icon name="chevron-down" size={12} />
                      </button>
                    </div>

                    {(openMenu === 'direct' || openMenu === 'embed') && (
                      <div className={`theaterDropdownMenu${openMenu === 'embed' ? ' is-embed' : ''}`}>
                        {(openMenu === 'direct' ? controls.directServers : controls.embedServers).map((s) => {
                          const isSelected = s.id === controls.server
                          const dotColor =
                            s.health === 'healthy'
                              ? '#10b981'
                              : s.health === 'degraded'
                              ? '#f59e0b'
                              : s.health === 'dying'
                              ? '#ef4444'
                              : '#94a3b8'
                          return (
                            <button
                              key={s.id}
                              type="button"
                              className={`theaterDropdownItem ${isSelected ? 'is-selected' : ''}`}
                              onClick={() => {
                                controls.onPickServer?.(s.id)
                                setOpenMenu(null)
                              }}
                            >
                              <span className="theaterDropdownItemLeft">
                                <span className="theaterHealthDot" style={{ background: dotColor }} />
                                <span>{s.name}</span>
                              </span>
                              {isSelected && <Icon name="check" size={13} />}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}

                {controls?.tracks?.length > 1 && (
                  <div className="theaterDropdownWrap">
                    <button
                      type="button"
                      className={`theaterActionBtn ${openMenu === 'audio' ? 'is-saved' : ''}`}
                      onClick={() => setOpenMenu((m) => (m === 'audio' ? null : 'audio'))}
                      aria-expanded={openMenu === 'audio'}
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
                        <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
                      </svg>
                      <span>{controls.selectedTrack?.languageName || 'Audio'}</span>
                      <Icon name="chevron-down" size={12} />
                    </button>
                    {openMenu === 'audio' && (
                      <div className="theaterDropdownMenu">
                        {controls.tracks.map((tr) => {
                          const isSelected = controls.selectedTrack
                            ? controls.selectedTrack.id && tr.id
                              ? controls.selectedTrack.id === tr.id
                              : controls.selectedTrack.languageName && tr.languageName
                              ? controls.selectedTrack.languageName === tr.languageName
                              : controls.selectedTrack.url === tr.url
                            : false
                          return (
                            <button
                              key={tr.id || tr.languageName || tr.language || tr.name}
                              type="button"
                              className={`theaterDropdownItem ${isSelected ? 'is-selected' : ''}`}
                              onClick={() => {
                                controls.onSelectTrack?.(tr)
                                setOpenMenu(null)
                              }}
                            >
                              <span>{tr.languageName || tr.name}</span>
                              {isSelected && <Icon name="check" size={13} />}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  className={`theaterActionBtn is-icon-mobile ${saved ? 'is-saved' : ''}`}
                  onClick={onToggleSaved}
                  aria-label={saved ? 'In My List' : 'My List'}
                  title={saved ? 'In My List' : 'My List'}
                >
                  <Icon name={saved ? 'check' : 'plus'} size={14} />
                  <span>{saved ? 'In My List' : 'My List'}</span>
                </button>
                <button
                  type="button"
                  className="theaterActionBtn is-icon-mobile"
                  onClick={onShare}
                  aria-label="Share"
                  title="Share"
                >
                  <Icon name="share" size={14} />
                  <span>Share</span>
                </button>
                {isTv && nextTarget && (
                  <button
                    type="button"
                    className="theaterActionBtn is-primary"
                    onClick={() => onNext?.(nextTarget)}
                  >
                    <Icon name="play" size={13} />
                    <span>Next S{nextTarget.s} E{nextTarget.e}</span>
                  </button>
                )}
              </div>
              <button
                type="button"
                className="theaterFullBtn"
                onClick={onToggleFullWindow}
                aria-label="Full window"
                title="Expand to full window"
              >
                <Icon name="maximize" size={14} />
                <span>Full window</span>
              </button>
            </div>

            <div className="theaterNoirInfo">
              <div className="theaterNoirChips">
                {vote ? <span className="theaterNoirChip is-star">★ {vote}</span> : null}
                {year ? <span className="theaterNoirChip">{year}</span> : null}
                {runtime ? <span className="theaterNoirChip">{runtime}m</span> : null}
                {controls?.isDirectMode && controls?.directLabel && (
                  <span className="theaterNoirChip is-accent">
                    {/MOON/i.test(controls.directLabel) ? '4K UHD · Direct' : /VENUS/i.test(controls.directLabel) ? '1080p · Direct' : controls.directLabel}
                  </span>
                )}
              </div>
              {metaLine && <div className="theaterMeta theaterMetaMobileOnly" style={{ marginTop: '12px' }}>{metaLine}</div>}
              {synopsis && <p className="theaterOverview">{synopsis}</p>}
            </div>
          </div>

          {/* Right Obsidian Sidebar */}
          <aside className="theaterSidebar" aria-label={isTv ? 'Episodes' : 'More like this'}>
            {isTv && seasonsCount > 0 && (
              <div className="theaterSeasonBar" role="tablist" aria-label="Seasons">
                {Array.from({ length: seasonsCount }, (_, i) => i + 1).map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="tab"
                    aria-selected={viewSeason === n}
                    className={`theaterSeasonChip ${viewSeason === n ? 'is-active' : ''}`}
                    onClick={(e) => {
                      e.currentTarget.blur()
                      onSelectSeason?.(n)
                    }}
                  >
                    S{n}
                  </button>
                ))}
              </div>
            )}

            {isTv ? (
              <div className="theaterSideList">
                {episodes.map((ep) => {
                  const active = isViewingPlayingSeason && ep.n === episode
                  const thumb = ep.still ? `${STILL}${ep.still}` : backdrop ? `${STILL}${backdrop}` : ''
                  return (
                    <button
                      type="button"
                      key={`${viewSeason}-${ep.n}`}
                      className={`theaterSideRow ${active ? 'is-selected' : ''}`}
                      onClick={() => onSelectEpisode?.(viewSeason, ep.n)}
                    >
                      <div className="theaterSideThumb">
                        {thumb && <img src={thumb} alt={ep.title || `Episode ${ep.n}`} loading="lazy" />}
                      </div>
                      <div className="theaterSideInfo">
                        <strong className="theaterSideName">
                          {ep.n}. {ep.title || `Episode ${ep.n}`}
                        </strong>
                        <span className="theaterSideMeta">
                          {active ? 'Now Playing' : ''}
                          {active && ep.runtime ? ' · ' : ''}
                          {ep.runtime ? `${ep.runtime} min` : !active ? `Episode ${ep.n}` : ''}
                        </span>
                      </div>
                    </button>
                  )
                })}
              </div>
            ) : (
              <>
                <div className="theaterSideHead">More Like This</div>
                <div className="theaterSideList">
                  {related.slice(0, 12).map((item) => {
                    const thumb = item.img ? `${STILL}${item.img}` : ''
                    const yr = item.releaseDate ? String(item.releaseDate).slice(0, 4) : ''
                    return (
                      <Link
                        key={item.id}
                        href={`/movie/${item.id}`}
                        className="theaterSideRow"
                      >
                        <div className="theaterSideThumb">
                          {thumb && <img src={thumb} alt={item.title} loading="lazy" />}
                        </div>
                        <div className="theaterSideInfo">
                          <strong className="theaterSideName">{item.title}</strong>
                          <span className="theaterSideMeta">{yr || 'Movie'}</span>
                        </div>
                      </Link>
                    )
                  })}
                </div>
              </>
            )}
          </aside>
        </div>
      </div>
      {fullWindow && (
        <button
          type="button"
          className="theaterExitFullBtn"
          onClick={onToggleFullWindow}
          title="Exit Full Window"
        >
          <Icon name="minimize" size={14} />
          <span>Theater</span>
        </button>
      )}
    </div>
  )
}
