'use client'
import React, { useMemo } from 'react'
import Link from 'next/link'
import Icon from './Icon'
import { computeMatchScore } from '../lib/matchScore'
import { isNewRelease } from '../lib/newRelease'

function Card({ img, id, show, rank, title, vote, releaseDate, landscape = false, priority = false }) {
  const isSeries = show === 'true' || show === true
  const label = title ? `Watch ${title}` : 'Open title'
  const matchPct = useMemo(() => computeMatchScore(vote || 7.5, [], id), [vote, id])
  const isNew = useMemo(() => isNewRelease(releaseDate), [releaseDate])
  const newStrip = isNew ? (
    <span className="cardNewStrip">{isSeries ? 'NEW SERIES' : 'NEW RELEASE'}</span>
  ) : null

  if (!img || /null/.test(String(img))) {
    if (!id) return null
    return (
      <Link
        href={`/${show === 'true' || show === true ? 'tv' : 'movie'}/${id}`}
        prefetch={false}
        className={`movieCard has-no-poster ${landscape ? 'is-landscape' : ''} ${isNew ? 'has-new-release' : ''}`}
        aria-label={label}
        draggable={false}
      >
        <div className="cardPlaceholderPoster">
          <Icon name="film" />
          <span className="cardPlaceholderTitle">{title || 'Watch'}</span>
        </div>
        {newStrip}
        <span className="cardMatchBadge">{matchPct}% Match</span>
        <span className="cardPlay" aria-hidden="true">
          <Icon name="play" />
        </span>
        {rank != null ? <span className="rankedNum">{rank}</span> : null}
      </Link>
    )
  }

  if (landscape) {
    return (
      <Link
        href={`/${show === 'true' || show === true ? 'tv' : 'movie'}/${id}`}
        prefetch={false}
        className={`movieCard is-landscape ${isNew ? 'has-new-release' : ''}`}
        aria-label={label}
        draggable={false}
      >
        <img
          src={`https://image.tmdb.org/t/p/w300${img}`}
          srcSet={`https://image.tmdb.org/t/p/w300${img} 300w, https://image.tmdb.org/t/p/w780${img} 780w, https://image.tmdb.org/t/p/w1280${img} 1280w`}
          sizes="(max-width: 640px) 220px, (max-width: 1024px) 280px, 360px"
          width={360}
          height={202}
          alt={title || ''}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          decoding="async"
          onError={(e) => {
            if (e.currentTarget.srcset) {
              e.currentTarget.removeAttribute('srcset')
              e.currentTarget.src = `https://image.tmdb.org/t/p/w780${img}`
            }
          }}
        />
        <div className="cardBackdropScrim" aria-hidden="true" />
        {title && <span className="cardBackdropTitle">{title}</span>}
        {newStrip}
        <span className="cardMatchBadge">{matchPct}% Match</span>
        <span className="cardPlay" aria-hidden="true">
          <Icon name="play" />
        </span>
        {rank != null ? <span className="rankedNum">{rank}</span> : null}
      </Link>
    )
  }

  return (
    <Link
      href={`/${show === 'true' || show === true ? 'tv' : 'movie'}/${id}`}
      prefetch={false}
      className={`movieCard ${isNew ? 'has-new-release' : ''}`}
      aria-label={label}
      draggable={false}
    >
      <img
        src={`https://image.tmdb.org/t/p/w185${img}`}
        srcSet={`https://image.tmdb.org/t/p/w185${img} 185w, https://image.tmdb.org/t/p/w342${img} 342w, https://image.tmdb.org/t/p/w500${img} 500w`}
        sizes="(max-width: 640px) 160px, (max-width: 1024px) 185px, 220px"
        width={200}
        height={300}
        alt={title || ''}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
        decoding="async"
        onError={(e) => {
          if (e.currentTarget.srcset) {
            e.currentTarget.removeAttribute('srcset')
            e.currentTarget.src = `https://image.tmdb.org/t/p/w342${img}`
          }
        }}
      />
      {newStrip}
      <span className="cardMatchBadge">{matchPct}% Match</span>
      <span className="cardPlay" aria-hidden="true">
        <Icon name="play" />
      </span>
      {rank != null ? <span className="rankedNum">{rank}</span> : null}
    </Link>
  )
}

export default React.memo(Card)
