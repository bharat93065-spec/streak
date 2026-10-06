'use client'
import { useState, useRef } from 'react'
import Link from 'next/link'
import Icon from './Icon'
import { FRANCHISES } from '../data/franchises'

export default function FranchiseHubRail() {
  const [activeId, setActiveId] = useState(FRANCHISES[0].id)
  const scrollRef = useRef(null)

  const activeFranchise = FRANCHISES.find((f) => f.id === activeId) || FRANCHISES[0]

  const nudge = (dir) => () => {
    if (scrollRef.current) {
      scrollRef.current.scrollBy({
        left: dir * Math.max(300, scrollRef.current.clientWidth * 0.75),
        behavior: 'smooth',
      })
    }
  }

  return (
    <section className="homeRail franchiseRail">
      <div className="homeRailHead">
        <div className="franchiseHeadLeft">
          <div className="franchiseHeadTitle">
            <span className="franchiseEyebrow">
              <Icon name="sparkles" />
              <span>Cinematic Universes</span>
            </span>
            <h2>{activeFranchise.name}</h2>
          </div>
          <p className="franchiseTagline">{activeFranchise.tagline}</p>
        </div>

        <div className="homeRailActs">
          <button
            type="button"
            className="railNudge"
            onClick={nudge(-1)}
            aria-label="Scroll Franchise left"
          >
            <Icon name="chevron-left" />
          </button>
          <button
            type="button"
            className="railNudge"
            onClick={nudge(1)}
            aria-label="Scroll Franchise right"
          >
            <span className="railNudgeFlip">
              <Icon name="chevron-left" />
            </span>
          </button>
        </div>
      </div>

      {/* Universe Selector Chips */}
      <div className="franchiseSelectorBar" role="tablist">
        {FRANCHISES.map((f) => {
          const isSelected = f.id === activeId
          return (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              className={`franchiseChip ${isSelected ? 'is-active' : ''}`}
              style={{
                '--brand-color': f.color,
              }}
              onClick={() => setActiveId(f.id)}
            >
              <span className="franchiseChipDot" />
              <span className="franchiseChipName">{f.shortName}</span>
            </button>
          )
        })}
      </div>

      {/* Franchise Items Scroll Rail */}
      <div className="trendingScroll franchiseScroll" ref={scrollRef}>
        {activeFranchise.items.map((item) => {
          const href = `/${item.kind}/${item.id}`
          const imgUrl = `https://image.tmdb.org/t/p/w342${item.img}`

          return (
            <article key={`${activeId}-${item.id}`} className="franchiseCard">
              <Link href={href} className="franchisePosterWrap">
                <img
                  src={imgUrl}
                  alt={item.title}
                  loading="lazy"
                  className="franchisePosterImg"
                />
                <div className="franchisePlayOverlay">
                  <div className="franchisePlayIcon">
                    <Icon name="play" size={16} />
                  </div>
                </div>
                <span className="franchiseTypeTag">
                  {item.kind === 'tv' ? 'Series' : 'Movie'}
                </span>
              </Link>
              <Link href={href} className="franchiseTitleLink">
                <h3 className="franchiseTitle">{item.title}</h3>
              </Link>
            </article>
          )
        })}
      </div>
    </section>
  )
}
