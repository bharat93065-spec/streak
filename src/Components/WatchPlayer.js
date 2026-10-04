'use client'
import { useCallback, useEffect, useState } from 'react'
import { resolveStreaming, resolveSubtitles } from '../modules'
import Icon from './Icon'
import StreamPlayer from './StreamPlayer'
import IframeWithFallback from './IframeWithFallback'

const SERVER_KEY = 'streak.server'

const SERVERS = [
  {
    id: 'vidlink',
    name: 'VidLink (Netflix UI & Subtitles)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidlink.pro/tv/${id}/${s}/${e}?primaryColor=e50914&secondaryColor=ffffff&iconColor=ff3b47&autonext=true`
        : `https://vidlink.pro/movie/${id}?primaryColor=e50914&secondaryColor=ffffff&iconColor=ff3b47`,
  },
  {
    id: 'autoembed',
    name: 'AutoEmbed (Ultra Clean)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://player.autoembed.cc/embed/tv/${id}/${s}/${e}`
        : `https://player.autoembed.cc/embed/movie/${id}`,
  },
  {
    id: 'vidlove',
    name: 'VidLove (Fast)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://player.vidlove.cc/embed/tv/${id}/${s}/${e}`
        : `https://player.vidlove.cc/embed/movie/${id}`,
  },
  {
    id: 'smashy',
    name: 'SmashyStream',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://embed.smashystream.com/playere.php?tmdb=${id}&season=${s}&episode=${e}`
        : `https://embed.smashystream.com/playere.php?tmdb=${id}`,
  },
  {
    id: 'vidsrc',
    name: 'VidSrc (Backup)',
    url: (kind, id, s, e) =>
      kind === 'tv'
        ? `https://vidsrc.pm/embed/tv/${id}/${s}/${e}`
        : `https://vidsrc.pm/embed/movie/${id}`,
  },
  { id: 'auto', name: 'Auto (Fastest)' },
]

function readServer() {
  if (typeof window === 'undefined') return 'vidlink'
  try {
    const v = localStorage.getItem(SERVER_KEY)
    if (!v || v === 'vidsrc' || v === 'vidsrcme' || v === 'auto') return 'vidlink'
    return SERVERS.some((s) => s.id === v) ? v : 'vidlink'
  } catch {
    return 'vidlink'
  }
}

export default function WatchPlayer({
  kind,
  id,
  season,
  episode,
  title,
  next,
  runtime,
  onClose,
  onNext,
}) {
  const [progress, setProgress] = useState({ message: 'Starting…', pct: 8, module: '' })
  const [source, setSource] = useState(null)
  const [error, setError] = useState('')
  const [chrome, setChrome] = useState(true)
  const [offerNext, setOfferNext] = useState(false)
  const [server, setServer] = useState('auto')

  useEffect(() => {
    setServer(readServer())
  }, [])

  function pickServer(v) {
    setServer(v)
    try {
      localStorage.setItem(SERVER_KEY, v)
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    let cancelled = false
    async function run() {
      setSource(null)
      setError('')
      setOfferNext(false)
      setProgress({ message: 'Starting…', pct: 8, module: '' })
      const ctx = {
        kind,
        id,
        season,
        episode,
        onProgress: (p) => {
          if (!cancelled) setProgress((prev) => ({ ...prev, ...p }))
        },
      }
      const report = (info) => {
        try {
          ctx.onProgress?.(info);
        } catch {
          /* ignore */
        }
      };
      const withTimeout = (p, ms, label) =>
        Promise.race([
          p,
          new Promise((res) =>
            setTimeout(() => {
              report({ message: `${label} is slow — continuing…` });
              res(null);
            }, ms)
          ),
        ]);
      const picked = SERVERS.find((s) => s.id === server)
      // Probe a host with a no-cors request: DNS blocks/timeouts reject,
      // reachable hosts resolve (opaque). Finds a host this network can load.
      const probeHost = (s) => {
        let url = '';
        try {
          url = s.url(kind, id, season, episode);
        } catch {
          return Promise.resolve(null);
        }
        return Promise.race([
          fetch(url, { mode: 'no-cors', credentials: 'omit' })
            .then(() => s)
            .catch(() => null),
          new Promise((res) => setTimeout(() => res(null), 6000)),
        ]);
      };
      const firstReachable = async () => {
        const pool = SERVERS.filter((s) => s.id !== 'auto');
        const results = await Promise.all(pool.map(probeHost));
        for (const s of pool) {
          const hit = results.find((r) => r && r.id === s.id);
          if (hit) return hit;
        }
        return null;
      };
      if (picked && picked.id !== 'auto') {
        const url = picked.url(kind, id, season, episode)
        const extraSubs = await withTimeout(resolveSubtitles(ctx), 8000, 'Subtitles')
        if (cancelled) return
        setSource({
          type: 'iframe',
          url,
          subtitles: extraSubs || [],
          module: { name: picked.name },
        })
        setProgress({ message: `Playing via ${picked.name}`, pct: 100, module: picked.name })
        return
      }
      let stream = null;
      try {
        stream = await withTimeout(resolveStreaming(ctx), 10000, 'Server');
      } catch {
        stream = null;
      }
      if (cancelled) return
      if (!stream?.url || stream.url.includes('vidsrcme.ru')) {
        // Auto must never do worse than a manual pick: use the first
        // server reachable from this network instead of a fixed host.
        report({ message: 'Finding a reachable server…', pct: 85 });
        const fb = await firstReachable();
        if (cancelled) return
        if (!fb) {
          setError('No server is reachable — check your connection, then try again.');
          return;
        }
        report({ message: `Playing via ${fb.name}`, pct: 90 });
        stream = {
          type: 'iframe',
          url: fb.url(kind, id, season, episode),
          module: { name: fb.name },
          subtitles: [],
        };
      }
      const extraSubs = await withTimeout(resolveSubtitles(ctx), 8000, 'Subtitles')
      if (cancelled) return
      if (stream?.url) {
        const subtitles = [...(stream.subtitles || []), ...(extraSubs || [])]
        setSource({ ...stream, subtitles })
      }
      else setError('No enabled module returned a stream.')
    }
    run()
    return () => {
      cancelled = true
    }
  }, [kind, id, season, episode, server])

  useEffect(() => {
    if (!chrome) return
    const t = setTimeout(() => setChrome(false), 2800)
    return () => clearTimeout(t)
  }, [chrome, source])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
      if ((e.key === 'n' || e.key === 'N') && next && offerNext) onNext?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, onNext, next, offerNext])

  const onTime = useCallback(
    ({ current, duration }) => {
      if (!next || !duration || duration < 20) return
      const remain = duration - current
      const tail = Math.min(30, Math.max(15, duration * 0.045))
      const listed = runtime > 0 ? runtime * 60 : 0
      const inCredits =
        listed && duration > listed + 20 && current >= Math.max(0, listed - 10)
      setOfferNext(remain <= tail || inCredits)
    },
    [next, runtime]
  )

  const label =
    kind === 'tv' && season && episode ? `S${season} E${episode}` : title

  return (
    <div
      className={`watchPlayer ${chrome ? 'is-chrome' : ''}`}
      onMouseMove={() => setChrome(true)}
      onClick={() => setChrome(true)}
    >
      <div className="watchBar">
        <button
          type="button"
          className="watchClose"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            onClose?.()
          }}
          aria-label="Close"
        >
          <Icon name="chevron-left" />
        </button>
        <div className="watchTop">
          <p>{label}</p>
          <span>
            {kind === 'tv' && title ? `${title} · ` : ''}
            {source?.module?.name || ''}
          </span>
        </div>
        <label className="watchServer" onClick={(e) => e.stopPropagation()}>
          <span>Server</span>
          <select
            value={server}
            onChange={(e) => pickServer(e.target.value)}
            aria-label="Server"
          >
            {SERVERS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        {source?.url && (
          <a
            className="watchOpen"
            href={source.url}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            title="Open stream in a new tab"
          >
            <Icon name="external-link" />
          </a>
        )}
      </div>

      {!source && !error && (
        <div className="watchLoad">
          <div className="watchLoadBar">
            <span style={{ width: `${Math.min(100, progress.pct || 8)}%` }} />
          </div>
          <p>{progress.message || 'Loading…'}</p>
          {progress.module ? <span>{progress.module}</span> : null}
        </div>
      )}

      {error && (
        <div className="watchLoad">
          <p>{error}</p>
          <button type="button" className="watchNext" onClick={onClose}>
            Back
          </button>
        </div>
      )}

      {source &&
        (source.type === 'hls' ||
        /\.m3u8(\?|$)/i.test(source.url) ||
        source.url.includes('/api/hls-proxy') ? (
          <StreamPlayer
            url={source.url}
            title={label}
            subtitles={source.subtitles}
            next={next}
            onNext={onNext}
            onEnded={() => next && onNext?.()}
            onTime={onTime}
          />
        ) : (
          <IframeWithFallback
            key={source.url}
            src={source.url}
            kind={kind}
            id={id}
            season={season}
            episode={episode}
            onFallback={(serverName, _nextUrl, serverId) => {
              setProgress((p) => ({ ...p, module: serverName }))
              if (serverId) {
                setServer(serverId)
                try {
                  localStorage.setItem(SERVER_KEY, serverId)
                } catch {
                  /* ignore */
                }
              }
            }}
            onLoad={() => {}}
          />
        ))}

      {next && source && offerNext && (
        <button
          type="button"
          className="watchNext is-offer"
          onClick={onNext}
        >
          Next episode
          <small>
            S{next.s} E{next.e}
          </small>
        </button>
      )}
    </div>
  )
}
