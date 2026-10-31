import { Suspense } from 'react'
import Terms from '@/views/Terms'

export const metadata = {
  title: 'Terms of Service',
  description: 'Terms of service, usage guidelines, and non-hosting legal disclaimer for 4movie.in.',
  alternates: { canonical: 'https://4movie.in/terms' },
  openGraph: {
    title: 'Terms of Service | 4movie',
    description: 'Terms of service, usage guidelines, and non-hosting legal disclaimer for 4movie.in.',
    url: 'https://4movie.in/terms',
    siteName: '4movie',
    images: [{ url: 'https://4movie.in/icon-512.png', width: 512, height: 512 }],
  },
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Terms />
    </Suspense>
  )
}
