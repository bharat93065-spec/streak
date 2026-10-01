import './globals.css'
import ScrollReveal from '../Components/ScrollReveal'

export const metadata = {
  metadataBase: new URL('https://4movie.in'),
  title: {
    default: '4movie – Watch Movies & Shows Free',
    template: '%s | 4movie',
  },
  description:
    'Watch the latest movies and TV shows free on 4movie. No sign up, unlimited streaming.',
  keywords: '4movie, 4movie.in, watch movies free, movies, tv shows, streaming',
  openGraph: {
    title: '4movie – Watch Movies & Shows Free',
    description:
      'Watch the latest movies and TV shows free on 4movie. No sign up, unlimited streaming.',
    siteName: '4movie',
    url: 'https://4movie.in',
  },
  appleWebApp: {
    capable: true,
    title: '4movie',
    statusBarStyle: 'black-translucent',
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/icon.png', sizes: '64x64', type: 'image/png' },
    ],
    apple: '/apple-touch-icon.png',
    shortcut: '/icon.png',
  },
}

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#000000',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://image.tmdb.org" />
        <link rel="dns-prefetch" href="https://image.tmdb.org" />
      </head>
      <body>
        <ScrollReveal />
        {children}
        <script
          dangerouslySetInnerHTML={{
            __html: `if('serviceWorker' in navigator){navigator.serviceWorker.getRegistrations().then(function(regs){regs.forEach(function(r){r.unregister()})});if(window.caches){caches.keys().then(function(keys){keys.forEach(function(k){caches.delete(k)})})}}`,
          }}
        />
      </body>
    </html>
  )
}
