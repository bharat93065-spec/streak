import { Suspense } from 'react'
import Explore from '@/views/Explore'

export const metadata = {
  title: 'Discover Movies & TV Shows',
  description: 'Discover trending movies, top rated TV series, genres, and anime on 4movie.',
  alternates: { canonical: 'https://4movie.sbs/discover' },
  openGraph: {
    title: 'Discover Movies & TV Shows | 4movie',
    description: 'Discover trending movies, top rated TV series, genres, and anime on 4movie.',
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
