import './globals.css'
import ScrollReveal from '../Components/ScrollReveal'
import AmbientBackdrop from '../Components/AmbientBackdrop'

export const metadata = {
  metadataBase: new URL('https://4movie.sbs'),
  title: {
    default: '4movie – Watch Movies & Shows Free',
    template: '%s | 4movie',
  },
  description:
    'Watch the latest movies and TV shows free on 4movie. No sign up, unlimited streaming.',
  keywords: '4movie, 4movie.sbs, watch movies free, movies, tv shows, streaming',
  manifest: '/manifest.json',
  openGraph: {
    title: '4movie – Watch Movies & Shows Free',
    description:
      'Watch the latest movies and TV shows free on 4movie. No sign up, unlimited streaming.',
    siteName: '4movie',
    url: 'https://4movie.sbs',
    type: 'website',
    locale: 'en_US',
    images: [
      {
        url: 'https://4movie.sbs/icon-512.png',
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
    images: ['https://4movie.sbs/icon-512.png'],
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
  try{
    if(!sessionStorage.getItem('4movie_ads_off')){
      localStorage.removeItem('4movie_ads_off');
      if(!sessionStorage.getItem('4movie_session_init')){
        var d = window.location.hostname;
        document.cookie = '4movie_ads_off=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax';
        document.cookie = '4movie_ads_off=; path=/; domain=' + d + '; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax';
        document.cookie = '4movie_ads_off=; path=/; domain=.' + d + '; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax';
        sessionStorage.setItem('4movie_session_init', '1');
      }
    } else {
      localStorage.removeItem('4movie_ads_off');
    }
  }catch(e){}

  function isOff(){
    try{
      return sessionStorage.getItem('4movie_ads_off')==='1' ||
             (document.cookie && document.cookie.indexOf('4movie_ads_off=1')!==-1);
    }catch(e){ return false }
  }

  // 1. If ads are off, immediately unregister all ad network service workers
  if(isOff() && typeof navigator !== 'undefined' && navigator.serviceWorker){
    navigator.serviceWorker.getRegistrations().then(function(regs){
      for(var i=0; i<regs.length; i++) regs[i].unregister();
    }).catch(function(){});
  }

  // Helper to identify allowed / legitimate navigation destinations
  function isAllowedUrl(url) {
    if (!url || typeof url !== 'string') return false;
    if (url.startsWith('/') || url.startsWith('#') || url.startsWith('mailto:') || url.startsWith('tel:')) return true;
    try {
      if (url.startsWith(window.location.origin)) return true;
    } catch(e) {}
    var lower = url.toLowerCase();
    if (
      lower.includes('discord.gg') ||
      lower.includes('discord.com') ||
      lower.includes('youtube.com') ||
      lower.includes('youtu.be') ||
      lower.includes('google.com') ||
      lower.includes('t.me') ||
      lower.includes('telegram.org') ||
      lower.includes('4movie.in') ||
      lower.includes('4movie.sbs') ||
      lower.includes('streak-app.pages.dev')
    ) {
      return true;
    }
    return false;
  }

  // 2. Intercept window.open so ad popunders and blank traps are blocked whenever ads are off
  var origOpen = window.open;
  try {
    Object.defineProperty(window, 'open', {
      configurable: true,
      get: function() {
        return function(url, target, features){
          if(isOff()){
            if(!url || (typeof url==='string' && (url.includes('about:blank') || !isAllowedUrl(url)))){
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
        if(!url || (typeof url==='string' && (url.includes('about:blank') || !isAllowedUrl(url)))){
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
      if(href && !isAllowedUrl(href)){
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
      // NEVER touch genuine application UI, players, or modals!
      if (
        el.closest &&
        el.closest(
          '.Player, .watchPlayer, .streamPlayerContainer, .art-video-player, .shortcutsHudOverlay, .footerModalOverlay, .footerModal, .Header, .HeaderNav, .SiteFooter, .surpriseModal, .personModal, .shareModal, .cmdOverlay, .subSettingsOverlay'
        )
      ) {
        return false;
      }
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
        // Whitelist genuine UI links (Header, Footer, modals, or explicitly tagged)
        if (
          (el.closest && (el.closest('.Header') || el.closest('.HeaderNav') || el.closest('.SiteFooter') || el.closest('.footerModalOverlay') || el.closest('.footerModal'))) ||
          el.hasAttribute('data-allow-external') ||
          (el.className && typeof el.className === 'string' && el.className.indexOf('navDiscordIconBtn') !== -1)
        ) {
          return;
        }
        var h = el.getAttribute('href') || el.href || '';
        if(h && !isAllowedUrl(h)){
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
  } else {
    // Purge any lingering ad tags
    try {
      var bad = document.querySelectorAll('script[src*="roxyfervid"], [id*="profiton"]');
      for(var b = 0; b < bad.length; b++) bad[b].remove();
    }catch(err){}
  }

  // 6. Zero-downtime Cloudflare Worker limit resilience for HLS & direct stream proxies
  try {
    var origFetch = window.fetch;
    var PROXIES = [
      'https://steep-hill-8c96.bharatbansal584.workers.dev',
      'https://streak-stream-proxy.bharat93065.workers.dev',
      'https://fourmovie-proxy-2.bharat93065.workers.dev'
    ];
    var deadProxies = {};
    var DEAD_TTL = 5 * 60 * 1000;

    function markProxyDead(origin) {
      if (origin) deadProxies[origin] = Date.now() + DEAD_TTL;
    }

    function getHealthyProxies(excludeOrigin) {
      var now = Date.now();
      var alive = [];
      for (var i = 0; i < PROXIES.length; i++) {
        var p = PROXIES[i];
        if (p === excludeOrigin) continue;
        if (!deadProxies[p] || deadProxies[p] <= now) {
          alive.push(p);
        }
      }
      return alive;
    }

    function rewriteProxyUrl(url, nextOrigin) {
      try {
        var parsed = new URL(url, window.location.origin);
        var isOriginTarget = !nextOrigin || nextOrigin === window.location.origin || nextOrigin.indexOf('.workers.dev') === -1;
        var path = parsed.pathname;
        if (isOriginTarget) {
          if (path.indexOf('/hls-proxy') === 0) {
            path = '/api/hls-proxy' + path.slice(10);
          } else if (path.indexOf('/castle') === 0) {
            path = '/api/castle' + path.slice(7);
          }
        } else {
          if (path.indexOf('/api/hls-proxy') === 0) {
            path = '/hls-proxy' + path.slice(14);
          } else if (path.indexOf('/api/castle') === 0) {
            path = '/castle' + path.slice(11);
          }
        }
        var next = new URL(path + parsed.search, nextOrigin || window.location.origin);
        if (isOriginTarget) {
          next.searchParams.delete('key');
        } else if (!next.searchParams.has('key')) {
          next.searchParams.set('key', 'streak_stream_secret_2026');
        }
        return next.toString();
      } catch (e) {
        return url;
      }
    }

    var API_ORIGIN = 'https://api.4movie.sbs';
    window.__4movieProxyPool = {
      proxies: PROXIES,
      apiOrigin: API_ORIGIN,
      markDead: markProxyDead,
      getHealthy: getHealthyProxies,
      rewriteUrl: rewriteProxyUrl,
      isDead: function(origin) {
        return Boolean(deadProxies[origin] && deadProxies[origin] > Date.now());
      }
    };

    function fetchWithFailover(subpath, isHls, init, routeOverride, excludeOrigin) {
      var list = getHealthyProxies(excludeOrigin);
      function tryIdx(idx) {
        if (idx >= list.length) {
          var routeBase = routeOverride || (isHls ? '/api/hls-proxy' : '/api/castle');
          if (typeof window !== 'undefined' && window.location.origin !== API_ORIGIN && excludeOrigin !== API_ORIGIN) {
            return origFetch.call(window, API_ORIGIN + routeBase + subpath, init).catch(function(){
              return origFetch.call(window, routeBase + subpath, init);
            });
          }
          return origFetch.call(window, routeBase + subpath, init);
        }
        var origin = list[idx];
        var route = routeOverride || (isHls ? '/hls-proxy' : '/castle');
        var pUrl = origin + route + subpath;
        if (pUrl.indexOf('key=') === -1) {
          pUrl += (pUrl.indexOf('?') === -1 ? '?' : '&') + 'key=streak_stream_secret_2026';
        }
        return origFetch.call(window, pUrl, init).then(function(res){
          if (res && (res.ok || (isHls && res.status === 206))) {
            return res;
          }
          if (res && (res.status === 403 || res.status === 404 || res.status === 429 || res.status >= 500)) {
            if (res.status === 429 || res.status >= 500) markProxyDead(origin);
            return tryIdx(idx + 1);
          }
          return res;
        }).catch(function(){
          markProxyDead(origin);
          return tryIdx(idx + 1);
        });
      }
      return tryIdx(0);
    }

    window.fetch = function(input, init){
      try {
        var url = typeof input === 'string' ? input : (input && input.url) ? input.url : '';
        var hlsIdx = url.indexOf('/api/hls-proxy');
        if(hlsIdx !== -1){
          if (/bakayaro|nexabloom|crystaldrift|mysubsplay/i.test(url)) {
            return origFetch.apply(this, arguments);
          }
          if (/hitv|devcorp|onetouch|akm-cdn|hakunaymatata|netmirror|bcdnxw|stellarconductornexus|hscow\.com|fcxmb\.com|planetaryodyssey|flixcloud|aoneroom|xin-cdn|vidrock|imgcdn|workers\.dev|r2\.dev/i.test(url)) {
            if (url.indexOf(API_ORIGIN) === -1 && typeof window !== 'undefined' && window.location.origin !== API_ORIGIN) {
              return origFetch.call(window, API_ORIGIN + url.slice(hlsIdx), init).then(function(res){
                if (res && res.status >= 500) return origFetch.call(window, input, init);
                return res;
              }).catch(function(){
                return origFetch.call(window, input, init);
              });
            }
            return origFetch.apply(this, arguments);
          }
          var restHls = url.slice(hlsIdx + 14);
          return fetchWithFailover(restHls, true, init);
        }

        // Route frontend API calls (/api/tmdb, /api/hubcloud, /api/castle, etc.) through bharatbansal584 4movie-api backend first
        if (typeof window !== 'undefined' && window.location.origin !== API_ORIGIN && url.indexOf(API_ORIGIN) === -1 && url.indexOf('.workers.dev') === -1) {
          var apiPath = '';
          if (url.indexOf('/api/') === 0) {
            apiPath = url;
          } else if (url.indexOf(window.location.origin + '/api/') === 0) {
            apiPath = url.slice(window.location.origin.length);
          }
          if (apiPath) {
            var segs = apiPath.split('?')[0].split('/');
            var apiName = segs[2];
            var isRoutedApi = (apiName === 'embed' && segs[3] === 'probe') ||
              apiName === 'tmdb' || apiName === 'hubcloud' || apiName === 'castle' ||
              apiName === 'cb' || apiName === 'mars' || apiName === 'jupiter' ||
              apiName === 'intro' || apiName === 'subtitles' || apiName === 'analytics';
            if (isRoutedApi) {
              var selfArgs = arguments;
              var selfCtx = this;
              return origFetch.call(window, API_ORIGIN + apiPath, init).then(function(res){
                if (res && (res.status >= 500 || res.status === 404)) {
                  return origFetch.apply(selfCtx, selfArgs);
                }
                return res;
              }).catch(function(){
                return origFetch.apply(selfCtx, selfArgs);
              });
            }
          }
        }

        // Intercept any worker proxy URL; skip known-dead 429 workers immediately & failover on 429/5xx
        var isDirectWorker = url.indexOf('.workers.dev/hls-proxy') !== -1;
        if(isDirectWorker){
          var qIdx = url.indexOf('/hls-proxy');
          var workerOrigin = url.slice(0, qIdx);
          var sub = url.slice(qIdx + 10);
          if (deadProxies[workerOrigin] && deadProxies[workerOrigin] > Date.now()) {
            return fetchWithFailover(sub, true, init, '/hls-proxy', workerOrigin);
          }
          return origFetch.call(this, input, init).then(function(res){
            if(res && (res.ok || res.status === 206)){
              return res;
            }
            if(res && (res.status === 404 || res.status === 429 || res.status >= 500)){
              if (res.status === 429 || res.status >= 500) markProxyDead(workerOrigin);
              return fetchWithFailover(sub, true, init, '/hls-proxy', workerOrigin);
            }
            return res;
          }).catch(function(){
            markProxyDead(workerOrigin);
            return fetchWithFailover(sub, true, init, '/hls-proxy', workerOrigin);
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
        <link rel="preconnect" href="https://image.tmdb.org" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://image.tmdb.org" />
        <link rel="preconnect" href="https://steep-hill-8c96.bharatbansal584.workers.dev" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://streak-stream-proxy.bharat93065.workers.dev" />
        <link rel="dns-prefetch" href="https://fourmovie-proxy-2.bharat93065.workers.dev" />
        <link rel="dns-prefetch" href="https://api.4movie.sbs" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400;1,600&display=swap"
        />
      </head>
      <body>
        <AmbientBackdrop />
        <ScrollReveal />
        {children}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('/sw.js').catch(function(){});});}var sv=localStorage.getItem('streak.server');if(sv==='pluto'||sv==='earth'||sv==='vidsrc')localStorage.setItem('streak.server','castle');var q=localStorage.getItem('streak_preferred_quality');if(q&&(q.includes('4K')||q.includes('2160')))localStorage.removeItem('streak_preferred_quality');var m=localStorage.getItem('streak.modules.engine');if(m&&(m.includes('vidsrcme')||m.includes('3.2.0')||m.includes('3.3.0')))localStorage.removeItem('streak.modules.engine');window.addEventListener('error',function(e){if(e&&e.message&&/loading chunk|chunkloaderror/i.test(e.message)){try{if(!sessionStorage.getItem('streak_chunk_reload')){sessionStorage.setItem('streak_chunk_reload','1');window.location.reload();}}catch(err){window.location.reload();}}});}catch(e){}`,
          }}
        />
      </body>
    </html>
  )
}
