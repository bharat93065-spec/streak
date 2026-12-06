'use client'
import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import Icon from './Icon'
import { getContinueWatching, removeContinueWatching } from '../lib/continueWatching'

export default function ContinueWatchingRail({ onPlay }) {
  const [items, setItems] = useState([])
  const scrollRef = useRef(null)

  const reload = () => {
    setItems(getContinueWatching())
  }

  useEffect(() => {
    reload()
    const handleUpdate = (e) => {
      if (e.detail) setItems(e.detail)
      else reload()
    }
    window.addEventListener('streak:continue-watching-updated', handleUpdate)
    window.addEventListener('storage', handleUpdate)
    return () => {
      window.removeEventListener('streak:continue-watching-updated', handleUpdate)
      window.removeEventListener('storage', handleUpdate)
    }
  }, [])

  if (!items || items.length === 0) return null

  const nudge = (dir) => () => {
    if (scrollRef.current) {
      scrollRef.current.scrollBy({
        left: dir * Math.max(300, scrollRef.current.clientWidth * 0.75),
        behavior: 'smooth',
      })
    }
  }

  const handleRemove = (e, item) => {
    e.preventDefault()
    e.stopPropagation()
    removeContinueWatching(item.kind, item.id)
  }

  return (
    <section className="homeRail continueWatchingRail">
      <div className="homeRailHead">
        <div className="continueRailTitleGroup">
          <span className="continueRailBadge">
            <Icon name="play" />
            <span>Jump Back In</span>
          </span>
          <h2>Continue Watching</h2>
        </div>
        <div className="homeRailActs">
          <button
            type="button"
            className="railNudge"
            onClick={nudge(-1)}
            aria-label="Scroll Continue Watching left"
          >
            <Icon name="chevron-left" />
          </button>
          <button
            type="button"
            className="railNudge"
            onClick={nudge(1)}
            aria-label="Scroll Continue Watching right"
          >
            <span className="railNudgeFlip">
              <Icon name="chevron-left" />
            </span>
          </button>
        </div>
      </div>

      <div className="trendingScroll continueScroll" ref={scrollRef}>
        {items.map((item, idx) => {
          const href = `/${item.kind}/${item.id}?s=${item.season || 1}&e=${item.episode || 1}&play=1`
          const imgUrl = item.backdrop
            ? item.backdrop.startsWith('http')
              ? item.backdrop
              : `https://image.tmdb.org/t/p/w500${item.backdrop}`
            : null

          const remainSec = item.duration > item.current ? item.duration - item.current : 0
          const remainMin = Math.round(remainSec / 60)
          const timeLabel = remainMin > 0 ? `${remainMin}m left` : item.pct ? `${item.pct}% watched` : 'In progress'

          return (
            <article key={`${item.kind}-${item.id}`} className="continueCard">
              <Link href={href} prefetch={false} className="continueThumbWrap">
                {imgUrl ? (
                  <img
                    src={imgUrl}
                    alt={item.title}
                    loading={idx < 3 ? 'eager' : 'lazy'}
                    fetchPriority={idx < 3 ? 'high' : 'auto'}
                    decoding="async"
                    className="continueThumbImg"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none'
                      const fb = e.currentTarget.parentElement?.querySelector('.continueThumbFallback')
                      if (fb) fb.style.display = 'flex'
                    }}
                  />
                ) : null}
                <div
                  className="continueThumbFallback"
                  style={{ display: imgUrl ? 'none' : 'flex' }}
                >
                  <Icon name={item.kind === 'tv' ? 'tv' : 'film'} size={28} />
                </div>

                {/* Hover Play Glow */}
                <div className="continuePlayOverlay">
                  <div className="continuePlayCircle">
                    <Icon name="play" size={16} />
                  </div>
                </div>

                {/* Micro Badges */}
                <div className="continueTopBadges">
                  {item.kind === 'tv' ? (
                    <span className="continueEpBadge">
                      S{item.season}:E{item.episode}
                    </span>
                  ) : (
                    <span className="continueMovieBadge">Movie</span>
                  )}
                  <button
                    type="button"
                    className="continueRemoveBtn"
                    onClick={(e) => handleRemove(e, item)}
                    title="Remove from Continue Watching"
                    aria-label="Remove"
                  >
                    <Icon name="x" size={13} />
                  </button>
                </div>

                {/* Red Netflix-style Progress Bar */}
                <div className="continueProgressTrack">
                  <div
                    className="continueProgressBar"
                    style={{ width: `${item.pct || 15}%` }}
                  />
                </div>
              </Link>

              <div className="continueMeta">
                <Link href={href} prefetch={false} className="continueTitleLink" title={item.title}>
                  <h3 className="continueTitle">{item.title}</h3>
                </Link>
                <span className="continueTimeLabel">{timeLabel}</span>
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
