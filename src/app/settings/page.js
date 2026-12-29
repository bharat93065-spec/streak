import { Suspense } from 'react'
import Settings from '@/views/Settings'

export const metadata = {
  title: 'Settings',
  description: 'Customize streaming servers, playback options, audio languages, and subtitles on 4movie.',
  alternates: { canonical: 'https://4movie.sbs/settings' },
  openGraph: {
    title: 'Settings | 4movie',
    description: 'Customize streaming servers, playback options, audio languages, and subtitles on 4movie.',
    url: 'https://4movie.sbs/settings',
    siteName: '4movie',
    images: [{ url: 'https://4movie.sbs/icon-512.png', width: 512, height: 512 }],
  },
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Settings />
    </Suspense>
  )
}
