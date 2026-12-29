import { Suspense } from 'react'
import Search from '@/views/Search'

export const metadata = {
  title: 'Search Movies & TV Shows',
  description: 'Search movies, TV shows, cast and crew with zero ads on 4movie.',
  alternates: { canonical: 'https://4movie.sbs/search' },
  openGraph: {
    title: 'Search Movies & TV Shows | 4movie',
    description: 'Search movies, TV shows, cast and crew with zero ads on 4movie.',
    url: 'https://4movie.sbs/search',
    siteName: '4movie',
    images: [{ url: 'https://4movie.sbs/icon-512.png', width: 512, height: 512 }],
  },
}

export default function SearchPage() {
  return (
    <Suspense fallback={null}>
      <Search />
    </Suspense>
  )
}
