import { Suspense } from 'react'
import Explore from '@/views/Explore'

export const metadata = {
  title: 'Discover Movies, TV Series & Anime',
  description:
    'Discover trending movies, top-rated TV series, anime, K-dramas, and 4K releases by genre, year, and rating on 4movie (4movie.sbs). No sign up required.',
  alternates: { canonical: 'https://4movie.sbs/discover' },
  openGraph: {
    title: 'Discover Movies, TV Series & Anime | 4movie',
    description:
      'Discover trending movies, top-rated TV series, anime, K-dramas, and 4K releases by genre, year, and rating on 4movie (4movie.sbs). No sign up required.',
    url: 'https://4movie.sbs/discover',
    siteName: '4movie',
    images: [{ url: 'https://4movie.sbs/icon-512.png', width: 512, height: 512 }],
  },
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Explore />
    </Suspense>
  )
}
