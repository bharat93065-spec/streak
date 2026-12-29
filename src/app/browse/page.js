import { Suspense } from 'react'
import Explore from '@/views/Explore'

export const metadata = {
  title: 'Browse Movies & TV Shows',
  description: 'Explore trending movies, top rated TV series, genres, and anime with zero ads on 4movie.',
  alternates: { canonical: 'https://4movie.sbs/browse' },
  openGraph: {
    title: 'Browse Movies & TV Shows | 4movie',
    description: 'Explore trending movies, top rated TV series, genres, and anime with zero ads on 4movie.',
    url: 'https://4movie.sbs/browse',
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
