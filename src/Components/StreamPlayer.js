'use client'
import { useEffect, useRef } from 'react'
import Artplayer from 'artplayer'
import Hls from 'hls.js'

function HlsCtor() {
  if (typeof Hls?.isSupported === 'function') return Hls
  if (typeof Hls?.default?.isSupported === 'function') return Hls.default
  return null
}

function srtToVtt(raw) {
  let text = String(raw || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim()
  if (!text) return ''
  if (text.startsWith('WEBVTT')) return text
  text = text.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2')
  return `WEBVTT\n\n${text}\n`
}

async function fetchText(url) {
  try {
    const r = await fetch(url)
    if (r.ok) return r.text()
  } catch {
    /* cors */
  }
  for (const p of [
    'https://corsproxy.io/?' + encodeURIComponent(url),
    'https://api.allorigins.win/raw?url=' + encodeURIComponent(url),
  ]) {
    try {
      const r = await fetch(p)
      if (r.ok) return r.text()
    } catch {
      /* next */
    }
  }
  return null
}

async function loadSub(url) {
  if (!url || url.startsWith('blob:') || url.startsWith('data:')) return url
  const text = await fetchText(url)
  if (!text) return url
  const vtt = srtToVtt(text)
  return URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }))
}

const LANG_NAME = {
  en: 'English', es: 'Spanish', fr: 'French', de: 'German', it: 'Italian',
  pt: 'Portuguese', ar: 'Arabic', tr: 'Turkish', ru: 'Russian', ja: 'Japanese',
  ko: 'Korean', zh: 'Chinese', cs: 'Czech', nl: 'Dutch', pl: 'Polish',
  hu: 'Hungarian', ro: 'Romanian', el: 'Greek', hr: 'Croatian', sr: 'Serbian',
  sl: 'Slovenian', sv: 'Swedish', no: 'Norwegian', da: 'Danish', fi: 'Finnish',
  is: 'Icelandic', he: 'Hebrew', fa: 'Persian', hi: 'Hindi', ta: 'Tamil',
  th: 'Thai', vi: 'Vietnamese', id: 'Indonesian', ms: 'Malay', uk: 'Ukrainian',
  bg: 'Bulgarian', sq: 'Albanian', mk: 'Macedonian', ka: 'Georgian',
  hy: 'Armenian', eu: 'Basque', ca: 'Catalan', gl: 'Galician', sk: 'Slovak',
  lt: 'Lithuanian', lv: 'Latvian', et: 'Estonian',
}

function trackLabel(s, i) {
  const code = String(s.lang || '').toLowerCase()
  const named = LANG_NAME[code]
  if (named) return named
  if (s.label && s.label.length > 3) return s.label
  return s.label || s.lang || `Caption ${i + 1}`
}

function formatSecs(secs) {
  if (!secs) return '0:00'
  const m = Math.floor(secs / 60)
  const s = Math.floor(secs % 60)
  return `${m}:${s < 10 ? '0' : ''}${s}`
}

export default function StreamPlayer({
  url,
  title,
  subtitles = [],
  tracks = [],
  currentTrack,
  onSelectTrack,
  initialTime = 0,
  next,
  onNext,
  onEnded,
  onTime,
}) {
  const el = useRef(null)
  const lastTimeRef = useRef(0)
  const lastTitleRef = useRef(title)

  // If title changes (new movie/episode), reset playback position
  if (lastTitleRef.current !== title) {
    lastTitleRef.current = title
    lastTimeRef.current = initialTime || 0
  }

  useEffect(() => {
    if (!el.current || !url) return
    const Ctor = HlsCtor()
    let hls = null
    let art = null
    let dead = false
    const blobs = []

    async function boot() {
      const rawSubs = (subtitles || []).filter((s) => s?.url && !/\.zip(\?|$)/i.test(s.url))
      const englishSub = rawSubs.find((t) => /en/i.test(t.lang || t.label)) || rawSubs[0]
      let defaultSubUrl = null

      // Fast non-blocking subtitle load: only fetch default subtitle upfront
      if (englishSub?.url) {
        try {
          defaultSubUrl = await loadSub(englishSub.url)
          if (defaultSubUrl && defaultSubUrl.startsWith('blob:')) blobs.push(defaultSubUrl)
        } catch {}
      }

      if (dead || !el.current) return
      const isHls = /\.m3u8(\?|$)/i.test(url) || url.includes('m3u8') || url.includes('/api/hls-proxy')

      const settingsList = []

      // In-Player Audio Language Selector
      if (tracks.length > 1) {
        settingsList.push({
          width: 250,
          html: 'Audio Language',
          tooltip: currentTrack?.languageName || 'Original',
          selector: tracks.map((t) => ({
            html: t.languageName || t.name,
            url: t.url,
            default: currentTrack ? t.url === currentTrack.url : t.url === url,
          })),
          onSelect(item) {
            const found = tracks.find((t) => t.url === item.url)
            if (found) onSelectTrack?.(found)
            return item.html
          },
        })
      }

      // In-Player Subtitles Selector
      if (rawSubs.length) {
        settingsList.push({
          width: 280,
          html: 'Subtitles',
          tooltip: defaultSubUrl ? (englishSub.label || 'English') : 'Off',
          selector: [
            { html: 'Off', url: '' },
            ...rawSubs.map((t, idx) => ({
              html: trackLabel(t, idx),
              rawUrl: t.url,
              url: t === englishSub ? defaultSubUrl : t.url,
              default: t === englishSub && !!defaultSubUrl,
            })),
          ],
          async onSelect(item) {
            if (!item.url && !item.rawUrl) {
              art.subtitle.show = false
              return 'Off'
            }
            art.subtitle.show = true
            let subUrl = item.url
            if (!subUrl || (!subUrl.startsWith('blob:') && !subUrl.startsWith('data:'))) {
              art.notice.show = 'Loading subtitle…'
              subUrl = await loadSub(item.rawUrl || item.url)
              if (subUrl && subUrl.startsWith('blob:')) blobs.push(subUrl)
              item.url = subUrl
            }
            art.subtitle.switch(subUrl, { name: item.html, type: 'vtt' })
            return item.html
          },
        })
      }

      art = new Artplayer({
        container: el.current,
        url,
        type: isHls ? 'm3u8' : undefined,
        title: title || '',
        autoplay: true,
        autoSize: false,
        autoMini: false,
        screenshot: false,
        setting: true,
        playbackRate: true,
        aspectRatio: true,
        fullscreen: true,
        fullscreenWeb: false,
        pip: true,
        miniProgressBar: true,
        mutex: true,
        backdrop: true,
        playsInline: true,
        airplay: true,
        theme: '#e50914',
        lang: 'en',
        volume: 1,
        hotkey: true,
        moreVideoAttr: { playsInline: true },
        subtitle: defaultSubUrl
          ? {
              url: defaultSubUrl,
              type: 'vtt',
              encoding: 'utf-8',
              escape: false,
              style: {
                color: '#fff',
                'font-size': '20px',
                'text-shadow': '0 2px 8px #000',
              },
            }
          : {},
        subtitleOffset: true,
        settings: settingsList,
        customType: {
          m3u8(video, src) {
            if (Ctor?.isSupported()) {
              hls = new Ctor({
                enableWorker: true,
                lowLatencyMode: false,
                backBufferLength: 30,
                maxBufferLength: 30,
                maxMaxBufferLength: 60,
                maxBufferSize: 30 * 1000 * 1000,
                maxBufferHole: 0.5,
                maxBufferHoleWalkRatio: 0.5,
                highBufferWatchdogPeriod: 3,
                nudgeOffset: 0.1,
                nudgeMaxRetry: 5,
                startFragPrefetch: true,
                fragLoadingTimeOut: 15000,
                manifestLoadingTimeOut: 10000,
                fragLoadingMaxRetry: 4,
                manifestLoadingMaxRetry: 3,
              })
              hls.loadSource(src)
              hls.attachMedia(video)
              hls.on(Ctor.Events.MANIFEST_PARSED, () => {
                if (dead) return
                const levels = (hls.levels || [])
                  .map((l, i) => ({
                    html: l.height ? `${l.height}p` : l.bitrate ? `${Math.round(l.bitrate / 1000)}kbps` : `Q${i + 1}`,
                    level: i,
                  }))
                  .reverse()
                if (levels.length) {
                  const settingObj = {
                    name: 'quality',
                    html: 'Quality',
                    tooltip: 'Auto',
                    width: 200,
                    selector: [{ html: 'Auto', level: -1, default: true }, ...levels],
                    onSelect(item) {
                      hls.currentLevel = item.level
                      return item.html
                    },
                  }
                  if (art.setting.find?.('quality')) {
                    art.setting.update(settingObj)
                  } else {
                    art.setting.add(settingObj)
                  }
                }

                // Restore playback time on audio language switch or continue watching
                const resumeTime = lastTimeRef.current || initialTime || 0
                if (resumeTime > 2) {
                  video.currentTime = resumeTime
                  art.notice.show = `Resumed from ${formatSecs(resumeTime)}`
                }

                // Resilient Autoplay with Browser Policy Catch
                const p = video.play()
                if (p !== undefined) {
                  p.catch(() => {
                    video.muted = true
                    video.play().then(() => {
                      art.notice.show = 'Muted by browser policy — tap anywhere to unmute'
                      const unmute = () => {
                        video.muted = false
                        window.removeEventListener('click', unmute)
                        window.removeEventListener('keydown', unmute)
                      }
                      window.addEventListener('click', unmute, { once: true })
                      window.addEventListener('keydown', unmute, { once: true })
                    }).catch(() => {})
                  })
                }
              })
              hls.on(Ctor.Events.ERROR, (_e, data) => {
                if (dead || !data?.fatal) return
                if (data.type === Ctor.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError()
                else if (data.type === Ctor.ErrorTypes.NETWORK_ERROR) hls.startLoad()
              })
            } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
              video.src = src
            } else {
              art.notice.show = 'HLS is not supported'
            }
          },
        },
      })

      art.on('ready', () => {
        if (defaultSubUrl) art.subtitle.show = true
      })
      let lastReportedSec = -1
      art.on('video:timeupdate', () => {
        if (!art.duration) return
        lastTimeRef.current = art.currentTime
        const sec = Math.floor(art.currentTime)
        if (sec !== lastReportedSec) {
          lastReportedSec = sec
          onTime?.({ current: art.currentTime, duration: art.duration })
        }
      })
      art.on('video:ended', () => onEnded?.())
    }

    boot()

    return () => {
      dead = true
      try {
        if (document.pictureInPictureElement) {
          document.exitPictureInPicture().catch(() => {})
        }
        const video = art?.video
        if (video) {
          video.pause()
          video.removeAttribute('src')
          video.load()
        }
        hls?.stopLoad?.()
        hls?.detachMedia?.()
        hls?.destroy()
        hls = null
        art?.destroy(true)
      } catch {
        try {
          art?.destroy(true)
        } catch {
          /* already gone */
        }
      }
      blobs.forEach((b) => URL.revokeObjectURL(b))
    }
  }, [url])

  return <div ref={el} className="streamPlayer" />
}
