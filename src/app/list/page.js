import { Suspense } from 'react'
import List from '@/views/List'

export const metadata = {
  title: 'My List',
  description: 'Access your saved movies and TV shows watchlist on 4movie.',
  alternates: { canonical: 'https://4movie.in/list' },
  openGraph: {
    title: 'My List | 4movie',
    description: 'Access your saved movies and TV shows watchlist on 4movie.',
    url: 'https://4movie.in/list',
    siteName: '4movie',
    images: [{ url: 'https://4movie.in/icon-512.png', width: 512, height: 512 }],
  },
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <List />
    </Suspense>
  )
}
