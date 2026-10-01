'use client'
import Link from 'next/link'
import Icon from './Icon'

export default function Card({ img, id, show, rank, title }) {
  if (!img || /null/.test(String(img))) return null
  const label = title ? `Watch ${title}` : 'Open title'
  return (
    <Link href={`/${show === 'true' || show === true ? 'tv' : 'movie'}/${id}`} className="movieCard" aria-label={label}>
      <img
        src={`https://image.tmdb.org/t/p/w342${img}`}
        srcSet={`https://image.tmdb.org/t/p/w185${img} 185w, https://image.tmdb.org/t/p/w342${img} 342w`}
        sizes="(max-width: 640px) 40vw, 214px"
        alt={title || ''}
        loading="lazy"
        decoding="async"
      />
      <span className="cardPlay" aria-hidden="true">
        <Icon name="play" />
      </span>
      {rank != null ? <span className="rankedNum">{rank}</span> : null}
    </Link>
  )
}
