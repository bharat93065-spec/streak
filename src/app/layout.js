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
  manifest: '/manifest.json',
  openGraph: {
    title: '4movie – Watch Movies & Shows Free',
    description:
      'Watch the latest movies and TV shows free on 4movie. No sign up, unlimited streaming.',
    siteName: '4movie',
    url: 'https://4movie.in',
    type: 'website',
    locale: 'en_US',
    images: [
      {
        url: 'https://4movie.in/icon-512.png',
        width: 512,
        height: 512,
        alt: '4movie – Free Movies and TV Shows',
      },
    ],
  },
  twitter: {
    card: 'summary',
    title: '4movie – Watch Movies & Shows Free',
    description:
      'Watch the latest movies and TV shows free on 4movie. No sign up, unlimited streaming.',
    images: ['https://4movie.in/icon-512.png'],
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
        <script
          dangerouslySetInnerHTML={{
            __html: `try{
(function(){
  function isOff(){ try{ return localStorage.getItem('4movie_ads_off')==='1' || sessionStorage.getItem('4movie_ads_off')==='1' }catch(e){ return false } }

  // 1. Always intercept window.open so ad popunders are blocked whenever ads are off
  var origOpen = window.open;
  window.open = function(url, target, features){
    if(isOff()){
      if(!url || (typeof url==='string' && !url.startsWith('/') && !url.startsWith(window.location.origin) && !url.includes('google.com') && !url.includes('youtube.com'))){
        console.warn('[AdBlock] Blocked window.open popunder:', url);
        return null;
      }
    }
    return origOpen.apply(this, arguments);
  };

  // 3. Always intercept synthetic anchor click traps
  var origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function(){
    if(isOff()){
      var href = this.getAttribute('href') || this.href || '';
      var tgt = this.getAttribute('target') || this.target;
      if(tgt === '_blank' && href && !href.startsWith('/') && !href.startsWith(window.location.origin)){
        console.warn('[AdBlock] Blocked synthetic link click:', href);
        return;
      }
    }
    return origClick.apply(this, arguments);
  };

  // 4. Global capture click blocker against ad traps and popunders
  window.addEventListener('click', function(e){
    if(!isOff()) return;
    var el = e.target;
    while(el && el !== document.body && el !== document.documentElement){
      if(el.tagName === 'A'){
        var h = el.getAttribute('href') || el.href || '';
        if(h && !h.startsWith('/') && !h.startsWith('#') && !h.startsWith(window.location.origin) && !h.startsWith('mailto:') && !h.includes('youtube.com')){
          if(el.hasAttribute('data-zone') || h.includes('al5sm') || h.includes('adsterra') || h.includes('monetag') || h.includes('255md')){
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            el.remove();
            return false;
          }
        }
      }
      el = el.parentElement;
    }
  }, true);

  // 5. Load ad script ONLY if ads are not blocked for this session
  if(!isOff()){
    (function(s){s.dataset.zone='11985616',s.src='https://al5sm.com/tag.min.js'})([document.documentElement, document.body].filter(Boolean).pop().appendChild(document.createElement('script')));
  }
})();
}catch(e){}`
          }}
        />
        <link rel="manifest" href="/manifest.json" />
        <link rel="preconnect" href="https://www.vidy.st" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://www.vidy.st" />
        <link rel="preconnect" href="https://embed.vidrift.in" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://embed.vidrift.in" />
        <link rel="preconnect" href="https://relay.vidrift.net" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://relay.vidrift.net" />
        <link rel="preconnect" href="https://vidsrc.pm" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://vidsrc.pm" />
        <link rel="preconnect" href="https://cinesrc.st" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://cinesrc.st" />
        <link rel="preconnect" href="https://embed.filmu.in" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://embed.filmu.in" />
        <link rel="preconnect" href="https://image.tmdb.org" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://image.tmdb.org" />
        <link rel="preconnect" href="https://api.themoviedb.org" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://api.themoviedb.org" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400;1,600&display=swap"
        />
      </head>
      <body>
        <ScrollReveal />
        {children}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if('serviceWorker' in navigator){navigator.serviceWorker.getRegistrations().then(function(regs){regs.forEach(function(r){r.unregister()})});if(window.caches){caches.keys().then(function(keys){keys.forEach(function(k){caches.delete(k)})})}}var valid=['castle','vidrift','vidsrc','vidy','cinesrc','filmu','auto'];var s=localStorage.getItem('streak.server');if(!s||!valid.includes(s))localStorage.setItem('streak.server','castle');var m=localStorage.getItem('streak.modules.engine');if(m&&(m.includes('vidsrcme')||m.includes('3.2.0')||m.includes('3.3.0')))localStorage.removeItem('streak.modules.engine');}catch(e){}`,
          }}
        />
      </body>
    </html>
  )
}
