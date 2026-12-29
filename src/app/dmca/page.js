import { Suspense } from 'react'
import DMCA from '@/views/DMCA'

export const metadata = {
  title: 'DMCA & Copyright Compliance',
  description: 'Digital Millennium Copyright Act (DMCA) compliance notice, copyright agent details, and takedown policy for 4movie.sbs.',
  alternates: { canonical: 'https://4movie.sbs/dmca' },
  openGraph: {
    title: 'DMCA & Copyright Notice | 4movie',
    description: 'Digital Millennium Copyright Act (DMCA) compliance notice, copyright agent details, and takedown policy for 4movie.sbs.',
    url: 'https://4movie.sbs/dmca',
    siteName: '4movie',
    images: [{ url: 'https://4movie.sbs/icon-512.png', width: 512, height: 512 }],
  },
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <DMCA />
    </Suspense>
  )
}
