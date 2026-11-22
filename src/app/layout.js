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
    // Dedicated stream workers first; Account 1 (shared with Pages) last to preserve Pages quota
    var PROXIES = [
      'https://stream-proxy-2.bharatbansal583.workers.dev',
      'https://steep-hill-8c96.bharatbansal584.workers.dev',
      'https://streak-stream-proxy.bharat93065.workers.dev'
    ];
    var deadProxies = {};
    var DEAD_TTL = 5 * 60 * 1000;

    function markProxyDead(origin) {
      if (origin) deadProxies[origin] = Date.now() + DEAD_TTL;
    }

    function getHealthyProxies(excludeOrigin) {
      var now = Date.now();
      var alive = [];
      var fallback = [];
      for (var i = 0; i < PROXIES.length; i++) {
        var p = PROXIES[i];
        if (p === excludeOrigin) continue;
        if (!deadProxies[p] || deadProxies[p] <= now) {
          alive.push(p);
        } else {
          fallback.push(p);
        }
      }
      return alive.length ? alive : fallback;
    }

    function rewriteProxyUrl(url, nextOrigin) {
      try {
        var parsed = new URL(url, window.location.origin);
        var path = parsed.pathname.indexOf('/api/hls-proxy') === 0
          ? '/hls-proxy' + parsed.pathname.slice(14)
          : parsed.pathname;
        var next = new URL(path + parsed.search, nextOrigin);
        if (!next.searchParams.has('key')) {
          next.searchParams.set('key', 'streak_stream_secret_2026');
        }
        return next.toString();
      } catch (e) {
        return url;
      }
    }

    window.__4movieProxyPool = {
      proxies: PROXIES,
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
          var originRoute = (routeOverride || (isHls ? '/api/hls-proxy' : '/api/castle')) + subpath;
          return origFetch.call(window, originRoute, init);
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
            if (res.status === 429 || res.status >= 500 || res.status === 403) markProxyDead(origin);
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
          var restHls = url.slice(hlsIdx + 14);
          return fetchWithFailover(restHls, true, init);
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
        <link rel="preconnect" href="https://player.vidqueen.st" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://player.vidqueen.st" />
        <link rel="preconnect" href="https://player.cinezo.live" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://player.cinezo.live" />
        <link rel="preconnect" href="https://www.vidy.st" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://www.vidy.st" />
        <link rel="preconnect" href="https://atlantic.st" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://atlantic.st" />
        <link rel="preconnect" href="https://vidbolt.xyz" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://vidbolt.xyz" />
        <link rel="preconnect" href="https://vidly.pro" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://vidly.pro" />
        <link rel="preconnect" href="https://embed.vidrift.in" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://embed.vidrift.in" />
        <link rel="preconnect" href="https://relay.vidrift.net" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://relay.vidrift.net" />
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
            __html: `try{if('serviceWorker' in navigator){navigator.serviceWorker.getRegistrations().then(function(regs){regs.forEach(function(r){r.unregister()})});if(window.caches){caches.keys().then(function(keys){keys.forEach(function(k){caches.delete(k)})})}}var valid=['castle','venus','mars','jupiter','auto','vidqueen','cinezo','vidy','atlantic','vidbolt','vidly','vidrift'];var s=localStorage.getItem('streak.server');if(!s||s==='hubcloud'||!valid.includes(s))localStorage.setItem('streak.server','castle');var q=localStorage.getItem('streak_preferred_quality');if(q&&(q.includes('4K')||q.includes('2160')))localStorage.removeItem('streak_preferred_quality');var m=localStorage.getItem('streak.modules.engine');if(m&&(m.includes('vidsrcme')||m.includes('3.2.0')||m.includes('3.3.0')))localStorage.removeItem('streak.modules.engine');window.addEventListener('error',function(e){if(e&&e.message&&/loading chunk|chunkloaderror/i.test(e.message)){try{if(!sessionStorage.getItem('streak_chunk_reload')){sessionStorage.setItem('streak_chunk_reload','1');window.location.reload();}}catch(err){window.location.reload();}}});}catch(e){}`,
          }}
        />
      </body>
    </html>
  )
}
