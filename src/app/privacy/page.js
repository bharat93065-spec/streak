import { Suspense } from 'react'
import Privacy from '@/views/Privacy'

export const metadata = {
  title: 'Privacy Policy',
  description: 'Privacy policy for 4movie.in. Learn how 4movie protects your privacy with zero account registration and client-side storage.',
  alternates: { canonical: 'https://4movie.in/privacy' },
  openGraph: {
    title: 'Privacy Policy | 4movie',
    description: 'Privacy policy for 4movie.in. Learn how 4movie protects your privacy with zero account registration and client-side storage.',
    url: 'https://4movie.in/privacy',
    siteName: '4movie',
    images: [{ url: 'https://4movie.in/icon-512.png', width: 512, height: 512 }],
  },
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Privacy />
    </Suspense>
  )
}
