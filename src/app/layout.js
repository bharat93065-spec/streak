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
  other: {
    'profiton-domain-verification': '9396ea7ae96fc68f1dd0633a3b4a6435c2f6b657ff806c5f007638ddb0783ed3',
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
        <meta name="profiton-domain-verification" content="9396ea7ae96fc68f1dd0633a3b4a6435c2f6b657ff806c5f007638ddb0783ed3" />
        <link rel="preconnect" href="https://tx.roxyfervid.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://tx.roxyfervid.com" />
        <script
          dangerouslySetInnerHTML={{
            __html: `try{
(function(){
  function isOff(){
    try{
      return localStorage.getItem('4movie_ads_off')==='1' ||
             sessionStorage.getItem('4movie_ads_off')==='1' ||
             (document.cookie && document.cookie.indexOf('4movie_ads_off=1')!==-1);
    }catch(e){ return false }
  }

  // 1. If ads are off, immediately unregister all ad network service workers
  if(isOff() && typeof navigator !== 'undefined' && navigator.serviceWorker){
    navigator.serviceWorker.getRegistrations().then(function(regs){
      for(var i=0; i<regs.length; i++) regs[i].unregister();
    }).catch(function(){});
  }

  // 2. Intercept window.open so ad popunders and blank traps are blocked whenever ads are off
  var origOpen = window.open;
  try {
    Object.defineProperty(window, 'open', {
      configurable: true,
      get: function() {
        return function(url, target, features){
          if(isOff()){
            if(!url || (typeof url==='string' && (url.includes('about:blank') || (!url.startsWith('/') && !url.startsWith(window.location.origin) && !url.includes('google.com') && !url.includes('youtube.com'))))){
              console.warn('[AdBlock] Blocked window.open popunder:', url);
              return null;
            }
          }
          return origOpen.apply(this, arguments);
        };
      },
      set: function(fn) {
        origOpen = fn;
      }
    });
  } catch(e) {
    window.open = function(url, target, features){
      if(isOff()){
        if(!url || (typeof url==='string' && (url.includes('about:blank') || (!url.startsWith('/') && !url.startsWith(window.location.origin) && !url.includes('google.com') && !url.includes('youtube.com'))))){
          console.warn('[AdBlock] Blocked window.open popunder:', url);
          return null;
        }
      }
      return origOpen.apply(this, arguments);
    };
  }

  // 3. Intercept synthetic link clicks targeting external ad pages
  var origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function(){
    if(isOff()){
      var href = this.getAttribute('href') || this.href || '';
      if(href && !href.startsWith('/') && !href.startsWith('#') && !href.startsWith(window.location.origin) && !href.includes('google.com') && !href.includes('youtube.com')){
        console.warn('[AdBlock] Blocked synthetic link click:', href);
        return;
      }
    }
    return origClick.apply(this, arguments);
  };

  // 4. Global capture click blocker against ad traps, overlays, and redirects
  function neutralizeAdElement(el) {
    if (!el || el === document.body || el === document.documentElement) return false;
    try {
      var style = window.getComputedStyle ? window.getComputedStyle(el) : null;
      if (style && style.position === 'fixed' && (parseInt(style.zIndex, 10) >= 9999 || style.zIndex === '2147483647')) {
        if (el.offsetWidth >= window.innerWidth * 0.7 && el.offsetHeight >= window.innerHeight * 0.7) {
          el.remove();
          return true;
        }
      }
    } catch(err){}
    return false;
  }

  window.addEventListener('click', function(e){
    if(!isOff()) return;
    if (neutralizeAdElement(e.target)) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      return false;
    }
    var el = e.target;
    while(el && el !== document.body && el !== document.documentElement){
      if(el.tagName === 'A'){
        var h = el.getAttribute('href') || el.href || '';
        if(h && !h.startsWith('/') && !h.startsWith('#') && !h.startsWith(window.location.origin) && !h.startsWith('mailto:') && !h.includes('youtube.com') && !h.includes('google.com')){
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          try { el.remove(); } catch(err){}
          return false;
        }
      }
      el = el.parentElement;
    }
  }, true);

  // Direct Play Action Protection & Ad Overlay Bypass
  function handleDirectActionBypass(e) {
    try {
      // 1. If player modal is open, or user is clicking inside player/controls, NEVER touch or trigger page buttons!
      if (
        document.querySelector('.Player.is-open') ||
        document.querySelector('.watchPlayer') ||
        document.body.classList.contains('player-active')
      ) {
        return;
      }
      var target = e.target;
      if (target && target.closest && target.closest('.Player, .watchPlayer, .art-video-player, .art-bottom, .art-controls, .art-progress')) {
        return;
      }

      // 2. Only bypass if an ad overlay is actually sitting in front of the Play button
      var btn = target && target.closest ? target.closest('.titlePlay, .titleEp, .homePlayBtn, .heroPlay') : null;
      if (!btn && document.elementsFromPoint && typeof e.clientX === 'number') {
        var s = target && window.getComputedStyle ? window.getComputedStyle(target) : null;
        var isOverlay = s && s.position === 'fixed' && (parseInt(s.zIndex, 10) >= 9999 || s.zIndex === '2147483647');
        if (isOverlay) {
          var under = document.elementsFromPoint(e.clientX, e.clientY);
          for (var i = 0; i < under.length; i++) {
            if (under[i] && under[i].closest && (btn = under[i].closest('.titlePlay, .titleEp, .homePlayBtn, .heroPlay'))) {
              break;
            }
          }
          if (btn) {
            try { target.remove(); } catch(err){}
            try {
              if (typeof btn.click === 'function') {
                btn.click();
              }
            } catch(err){}
          }
        }
      }
    } catch(err){}
  }

  window.addEventListener('pointerdown', handleDirectActionBypass, true);
  window.addEventListener('touchstart', handleDirectActionBypass, { capture: true, passive: true });

  window.addEventListener('pointerdown', function(e){
    if(!isOff()) return;
    if (neutralizeAdElement(e.target)) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    }
  }, true);

  // 5. Load ad script ONLY if ads are NOT blocked
  if(!isOff()){
    // Profiton Tag
    try {
      var pftn = document.createElement('script');
      pftn.setAttribute('data-cfasync', 'false');
      pftn.async = true;
      pftn.type = 'text/javascript';
      pftn.src = '//tx.roxyfervid.com/rC3LN8XwbN3w/160658';
      document.head.appendChild(pftn);
    } catch(err){}

    // Monetag Tag
    try {
      (function(s){s.dataset.zone='11985616',s.src='https://al5sm.com/tag.min.js'})([document.documentElement, document.body].filter(Boolean).pop().appendChild(document.createElement('script')));
    } catch(err){}
  } else {
    // Purge any lingering ad tags
    try {
      var bad = document.querySelectorAll('script[src*="al5sm.com"], script[src*="roxyfervid"], script[data-zone="11985616"], [data-zone="11985616"]');
      for(var b = 0; b < bad.length; b++) bad[b].remove();
    }catch(err){}
  }

  // 6. Zero-downtime Cloudflare Worker limit resilience & automatic direct TMDB API routing
  try {
    var origFetch = window.fetch;
    var PROXIES = [
      'https://stream-proxy-4.4movie567890.workers.dev',
      'https://stream-proxy-2.bharatbansal583.workers.dev',
      'https://steep-hill-8c96.bharatbansal584.workers.dev',
      'https://streak-stream-proxy.bharat93065.workers.dev'
    ];

    function fetchWithFailover(subpath, isHls, init, routeOverride) {
      var shuffled = PROXIES.slice();
      function tryIdx(idx) {
        if (idx >= shuffled.length) {
          return Promise.resolve(new Response(JSON.stringify({ ok: false, error: 'All proxies exhausted' }), { status: 503 }));
        }
        var route = routeOverride || (isHls ? '/hls-proxy' : '/castle');
        var pUrl = shuffled[idx] + route + subpath;
        if (pUrl.indexOf('key=') === -1) {
          pUrl += (pUrl.indexOf('?') === -1 ? '?' : '&') + 'key=streak_stream_secret_2026';
        }
        return origFetch.call(window, pUrl, init).then(function(res){
          if (res && (res.ok || (isHls && res.status === 206))) {
            return res;
          }
          if (res && (res.status === 404 || res.status === 429 || res.status >= 500)) {
            return tryIdx(idx + 1);
          }
          return res;
        }).catch(function(){
          return tryIdx(idx + 1);
        });
      }
      return tryIdx(0);
    }

    window.fetch = function(input, init){
      try {
        var url = typeof input === 'string' ? input : (input && input.url) ? input.url : '';
        var tmdbIdx = url.indexOf('/api/tmdb');
        if(tmdbIdx !== -1){
          var rest = url.slice(tmdbIdx + 9);
          if(rest.length > 0 && !rest.startsWith('/') && !rest.startsWith('?')){
            rest = '/' + rest;
          }
          var fallbackKey = '84120436235fe71398e95a662f44db8b';
          var directTmdb = 'https://api.themoviedb.org/3' + rest;
          var sep = directTmdb.indexOf('?') === -1 ? '?' : '&';
          if(directTmdb.indexOf('api_key=') === -1){
            directTmdb += sep + 'api_key=' + fallbackKey;
          }
          return origFetch.call(this, input, init).then(function(res){
            if(res && res.ok){
              return res;
            }
            if(res && (res.status === 404 || res.status === 429 || res.status >= 500)){
              return origFetch.call(window, directTmdb, init);
            }
            return res;
          }).catch(function(){
            return origFetch.call(window, directTmdb, init);
          });
        }
        var hlsIdx = url.indexOf('/api/hls-proxy');
        if(hlsIdx !== -1){
          var restHls = url.slice(hlsIdx + 14);
          return origFetch.call(this, input, init).then(function(res){
            if(res && (res.ok || res.status === 206)){
              return res;
            }
            if(res && (res.status === 404 || res.status === 429 || res.status >= 500)){
              return fetchWithFailover(restHls, true, init);
            }
            return res;
          }).catch(function(){
            return fetchWithFailover(restHls, true, init);
          });
        }
        var castleIdx = url.indexOf('/api/castle');
        if(castleIdx !== -1){
          var restCastle = url.slice(castleIdx + 11);
          return origFetch.call(this, input, init).then(function(res){
            if(res && res.ok){
              return res;
            }
            if(res && (res.status === 404 || res.status === 429 || res.status >= 500)){
              return fetchWithFailover(restCastle, false, init);
            }
            return res;
          }).catch(function(){
            return fetchWithFailover(restCastle, false, init);
          });
        }
        var hubcloudIdx = url.indexOf('/api/hubcloud');
        if(hubcloudIdx !== -1){
          var restHub = url.slice(hubcloudIdx + 13);
          return origFetch.call(this, input, init).then(function(res){
            if(res && res.ok){
              return res;
            }
            if(res && (res.status === 404 || res.status === 429 || res.status >= 500)){
              return fetchWithFailover(restHub, false, init, '/hubcloud');
            }
            return res;
          }).catch(function(){
            return fetchWithFailover(restHub, false, init, '/hubcloud');
          });
        }
        // Intercept any worker proxy URL that returns 429 or 5xx and automatically failover
        var isDirectWorker = url.indexOf('.workers.dev/hls-proxy') !== -1;
        if(isDirectWorker){
          var qIdx = url.indexOf('/hls-proxy');
          var sub = url.slice(qIdx + 10);
          return origFetch.call(this, input, init).then(function(res){
            if(res && (res.ok || res.status === 206)){
              return res;
            }
            if(res && (res.status === 429 || res.status >= 500)){
              return fetchWithFailover(sub, true, init);
            }
            return res;
          }).catch(function(){
            return fetchWithFailover(sub, true, init);
          });
        }
      } catch(e){}
      return origFetch.apply(this, arguments);
    };
  } catch(e){}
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
        <link rel="preconnect" href="https://vidspark.to" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://vidspark.to" />
        <link rel="preconnect" href="https://vidsrc.to" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://vidsrc.to" />
        <link rel="preconnect" href="https://yapgrid.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://yapgrid.com" />
        <link rel="preconnect" href="https://image.tmdb.org" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://image.tmdb.org" />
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
            __html: `try{if('serviceWorker' in navigator){navigator.serviceWorker.getRegistrations().then(function(regs){regs.forEach(function(r){r.unregister()})});if(window.caches){caches.keys().then(function(keys){keys.forEach(function(k){caches.delete(k)})})}}var valid=['castle','hubcloud','mars','auto','vidspark','vidlink','cinesrc','vidsrc_pm','vidsrc_to','vidsrc_su'];var s=localStorage.getItem('streak.server');if(!s||!valid.includes(s))localStorage.setItem('streak.server','castle');var m=localStorage.getItem('streak.modules.engine');if(m&&(m.includes('vidsrcme')||m.includes('3.2.0')||m.includes('3.3.0')))localStorage.removeItem('streak.modules.engine');}catch(e){}`,
          }}
        />
      </body>
    </html>
  )
}
