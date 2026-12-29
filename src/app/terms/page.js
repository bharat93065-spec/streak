import { Suspense } from 'react'
import Terms from '@/views/Terms'

export const metadata = {
  title: 'Terms of Service',
  description: 'Terms of service, usage guidelines, and non-hosting legal disclaimer for 4movie.sbs.',
  alternates: { canonical: 'https://4movie.sbs/terms' },
  openGraph: {
    title: 'Terms of Service | 4movie',
    description: 'Terms of service, usage guidelines, and non-hosting legal disclaimer for 4movie.sbs.',
    url: 'https://4movie.sbs/terms',
    siteName: '4movie',
    images: [{ url: 'https://4movie.sbs/icon-512.png', width: 512, height: 512 }],
  },
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Terms />
    </Suspense>
  )
}
