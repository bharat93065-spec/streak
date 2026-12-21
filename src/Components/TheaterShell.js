'use client'
import React from 'react'
import Link from 'next/link'
import Icon from './Icon'

const STILL = 'https://image.tmdb.org/t/p/w300'

/**
 * Pure Obsidian Theater wrapper (M1) around WatchPlayer.
 * Toggling fullWindow only switches container classes so video playback never reloads.
 */
export default function TheaterShell({
  fullWindow,
  onToggleFullWindow,
  onClose,
  title,
  kind,
  season,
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
  const isTv = kind === 'tv'
  const activeEp = isTv ? episodes.find((ep) => ep.n === episode) : null
  const subtitle = isTv
    ? `S${season} · E${episode}${activeEp?.title ? ` — ${activeEp.title}` : ''}`
    : [year, runtime ? `${runtime}m` : ''].filter(Boolean).join(' · ')

  const metaLine = [year, runtime ? `${runtime}m` : '', vote ? `★ ${vote}` : '']
    .filter(Boolean)
    .join(' · ')

  const synopsis = activeEp?.overview || overview

  if (fullWindow) {
    return (
      <div className="Player is-open is-full-window">
        {children}
        <button
          type="button"
          className="theaterExitFullBtn"
          onClick={onToggleFullWindow}
          title="Exit Full Window"
        >
          <Icon name="minimize" size={14} />
          <span>Theater</span>
        </button>
      </div>
    )
  }

  return (
    <div className="Player is-open is-theater">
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
        </header>

        {/* Main 2-Column Theater Grid */}
        <div className="theaterGrid">
          <div className="theaterMain">
            <div className="theaterStage">{children}</div>

            <div className="theaterActions">
              <div className="theaterActionGroup">
                <button
                  type="button"
                  className={`theaterActionBtn ${saved ? 'is-saved' : ''}`}
                  onClick={onToggleSaved}
                >
                  <Icon name={saved ? 'check' : 'plus'} size={14} />
                  <span>{saved ? 'In My List' : 'My List'}</span>
                </button>
                <button
                  type="button"
                  className="theaterActionBtn"
                  onClick={onShare}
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
                title="Expand to full window"
              >
                <Icon name="maximize" size={14} />
                <span>Full window</span>
              </button>
            </div>

            {metaLine && <div className="theaterMeta" style={{ marginTop: '12px' }}>{metaLine}</div>}
            {synopsis && <p className="theaterOverview">{synopsis}</p>}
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
                    aria-selected={season === n}
                    className={`theaterSeasonChip ${season === n ? 'is-active' : ''}`}
                    onClick={() => onSelectSeason?.(n)}
                  >
                    S{n}
                  </button>
                ))}
              </div>
            )}

            {isTv ? (
              <div className="theaterSideList">
                {episodes.map((ep) => {
                  const active = ep.n === episode
                  const thumb = ep.still ? `${STILL}${ep.still}` : backdrop ? `${STILL}${backdrop}` : ''
                  return (
                    <button
                      type="button"
                      key={ep.n}
                      className={`theaterSideRow ${active ? 'is-selected' : ''}`}
                      onClick={() => onSelectEpisode?.(season, ep.n)}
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
    </div>
  )
}
