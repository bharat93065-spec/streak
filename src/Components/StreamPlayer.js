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

async function loadSub(url) {
  if (!url || url.startsWith('blob:') || url.startsWith('data:')) return url
  try {
    const directUrl = url.startsWith('/api/hls-proxy') || url.startsWith('http://localhost')
      ? url
      : `/api/hls-proxy?url=${encodeURIComponent(url)}`
    const r = await fetch(directUrl, { signal: AbortSignal.timeout(6000) })
    if (r.ok) {
      const text = await r.text()
      const vtt = srtToVtt(text)
      return URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }))
    }
  } catch {
    /* fallback to original url */
  }
  return url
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
  servers = [],
  currentServer,
  onSelectServer,
  initialTime = 0,
  next,
  onNext,
  onEnded,
  onTime,
  onError,
  onActivity,
  playerRef,
  isTv = false,
  autoNext = true,
  onToggleAutoNext,
  autoSkipIntro = false,
  onToggleAutoSkipIntro,
  onSkipIntro,
}) {
  const el = useRef(null)
  const lastTimeRef = useRef(initialTime || 0)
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

    const isHls = /\.m3u8(\?|$)/i.test(url) || url.includes('m3u8') || url.includes('/api/hls-proxy')
    const rawSubs = (subtitles || []).filter((s) => s?.url && !/\.zip(\?|$)/i.test(s.url))
    const englishSub = rawSubs.find((t) => /en/i.test(t.lang || t.label)) || rawSubs[0]

    const settingsList = []

    // In-Player Server Selector
    if (servers.length > 1) {
      const curServerObj = servers.find((s) => s.id === currentServer) || servers[0]
      settingsList.push({
        width: 260,
        html: 'Server',
        tooltip: curServerObj?.name || 'Server',
        selector: servers.map((s) => ({
          html: s.name,
          id: s.id,
          default: s.id === currentServer,
        })),
        onSelect(item) {
          onSelectServer?.(item.id)
          return item.html
        },
      })
    }

    // In-Player Audio Language Selector
    if (tracks.length > 1) {
      settingsList.push({
        width: 250,
        html: 'Audio Language',
        tooltip: currentTrack?.languageName || currentTrack?.name || 'Original',
        selector: tracks.map((t, idx) => ({
          html: t.languageName || t.name,
          trackId: t.id || t.language || idx,
          url: t.url,
          default: currentTrack
            ? (currentTrack.language && t.language ? currentTrack.language === t.language : currentTrack.url === t.url)
            : t.url === url,
        })),
        onSelect(item) {
          const found = tracks.find((t, idx) => (t.id || t.language || idx) === item.trackId) || tracks.find((t) => t.url === item.url)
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
        tooltip: englishSub ? (englishSub.label || 'English') : 'Off',
        selector: [
          { html: 'Off', url: '' },
          ...rawSubs.map((t, idx) => ({
            html: trackLabel(t, idx),
            rawUrl: t.url,
            url: t.url,
            default: t === englishSub,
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

    // TV Series Settings: Auto Next & Auto Skip Intro
    if (isTv) {
      settingsList.push({
        width: 250,
        html: 'Auto Next Episode',
        tooltip: autoNext ? 'On' : 'Off',
        switch: Boolean(autoNext),
        onSwitch(item) {
          const nextVal = !item.switch
          onToggleAutoNext?.(nextVal)
          item.tooltip = nextVal ? 'On' : 'Off'
          return nextVal
        },
      })
      settingsList.push({
        width: 250,
        html: 'Auto Skip Intro',
        tooltip: autoSkipIntro ? 'On' : 'Off',
        switch: Boolean(autoSkipIntro),
        onSwitch(item) {
          const nextVal = !item.switch
          onToggleAutoSkipIntro?.(nextVal)
          item.tooltip = nextVal ? 'On' : 'Off'
          return nextVal
        },
      })
      settingsList.push({
        width: 250,
        html: 'Skip Intro (+85s)',
        tooltip: 'Skip now',
        selector: [{ html: 'Skip Intro (+85s)', value: 85 }],
        onSelect() {
          onSkipIntro?.()
          return 'Skipped'
        },
      })
    }

    // Mount Artplayer IMMEDIATELY (Zero delay, non-blocking)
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
      subtitleOffset: true,
      settings: settingsList,
      customType: {
        m3u8(video, src) {
          if (Ctor?.isSupported()) {
            const resumePos = lastTimeRef.current || initialTime || 0
            hls = new Ctor({
              enableWorker: true,
              lowLatencyMode: false,
              startPosition: resumePos > 2 ? resumePos : -1,
              stretchShortVideoTrack: true,
              maxAudioFramesDrift: 4,
              maxBufferHole: 0.5,
              maxSeekHole: 2,
              highBufferWatchdogPeriod: 2,
              nudgeOnVideoHole: true,
              nudgeOffset: 0.05,
              nudgeMaxRetry: 5,
              maxFragLookUpTolerance: 0.25,
              startFragPrefetch: true,
              backBufferLength: 45,
              maxBufferLength: 60,
              maxMaxBufferLength: 120,
              maxBufferSize: 60 * 1000 * 1000,
              fragLoadingTimeOut: 15000,
              manifestLoadingTimeOut: 10000,
              fragLoadingMaxRetry: 5,
              fragLoadingRetryDelay: 300,
              manifestLoadingMaxRetry: 4,
              appendErrorMaxRetry: 5,
              forceKeyFrameOnDiscontinuity: true,
            })
            hls.loadSource(src)
            hls.attachMedia(video)

            // Smooth bridge for initial PTS offset gap (Castle MPEG-TS segments start around ~0.1s)
            hls.on(Ctor.Events.BUFFER_APPENDED, () => {
              if (dead || !video) return
              if (video.currentTime === 0 && video.buffered.length > 0) {
                const start = video.buffered.start(0)
                if (start > 0.02 && start < 1.0) {
                  video.currentTime = start
                }
              }
            })

            // Fast smooth stall / hole recovery without freezing
            const onWaitingOrStalled = () => {
              if (dead || !video || video.paused) return
              for (let i = 0; i < video.buffered.length; i++) {
                const start = video.buffered.start(i)
                if (video.currentTime < start && start - video.currentTime < 0.6) {
                  video.currentTime = start + 0.02
                  break
                }
              }
            }
            video.addEventListener('waiting', onWaitingOrStalled)
            video.addEventListener('stalled', onWaitingOrStalled)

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

              // Restore playback position on track switch or continue watching
              const resumeTime = lastTimeRef.current || initialTime || 0
              if (resumeTime > 2 && Math.abs(video.currentTime - resumeTime) > 2) {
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

            let mediaErrorCount = 0
            let networkErrorCount = 0
            hls.on(Ctor.Events.ERROR, (_e, data) => {
              if (dead) return
              if (!data?.fatal) {
                if (data.details === Ctor.ErrorDetails.BUFFER_STALLED_ERROR) {
                  if (video && video.paused && !art.isPause) {
                    video.play().catch(() => {})
                  }
                }
                return
              }
              if (data.type === Ctor.ErrorTypes.MEDIA_ERROR) {
                mediaErrorCount++
                if (mediaErrorCount === 1) {
                  hls.recoverMediaError()
                } else if (mediaErrorCount === 2) {
                  try {
                    hls.swapAudioCodec()
                  } catch {}
                  hls.recoverMediaError()
                } else {
                  hls.destroy()
                  onError?.(data)
                }
              } else if (data.type === Ctor.ErrorTypes.NETWORK_ERROR) {
                networkErrorCount++
                if (networkErrorCount <= 4) {
                  setTimeout(() => { if (!dead && hls) hls.startLoad() }, 800)
                } else {
                  hls.destroy()
                  onError?.(data)
                }
              } else {
                hls.destroy()
                onError?.(data)
              }
            })
          } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
            video.src = src
            const onMeta = () => {
              if (dead) return
              const resumeTime = lastTimeRef.current || initialTime || 0
              if (resumeTime > 2) {
                video.currentTime = resumeTime
                art.notice.show = `Resumed from ${formatSecs(resumeTime)}`
              }
              const p = video.play()
              if (p !== undefined) {
                p.catch(() => {
                  video.muted = true
                  video.play().catch(() => {})
                })
              }
            }
            video.addEventListener('loadedmetadata', onMeta, { once: true })
          } else {
            art.notice.show = 'HLS is not supported'
          }
        },
      },
    })

    if (playerRef) {
      playerRef.current = {
        seek: (time) => {
          if (art && typeof art.seek === 'number') {
            art.seek = Math.max(0, time)
          } else if (art) {
            art.currentTime = Math.max(0, time)
          }
        },
        getCurrentTime: () => (art ? art.currentTime : 0),
        getDuration: () => (art ? art.duration : 0),
        getArt: () => art,
      }
    }

    // Load default subtitle asynchronously in background without delaying video
    if (englishSub?.url) {
      loadSub(englishSub.url).then((subUrl) => {
        if (!dead && art && subUrl) {
          art.subtitle.switch(subUrl, { name: englishSub.label || 'English', type: 'vtt' })
          art.subtitle.show = true
          if (subUrl.startsWith('blob:')) blobs.push(subUrl)
        }
      }).catch(() => {})
    }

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

    // Forward player interactions (tap, click, controls toggle) to parent
    art.on('control', (visible) => {
      onActivity?.(visible)
    })
    art.on('click', () => onActivity?.(true))
    art.on('hover', (state) => {
      if (state) onActivity?.(true)
    })
    art.on('video:click', () => onActivity?.(true))
    art.on('mask:click', () => onActivity?.(true))

    return () => {
      dead = true
      if (playerRef) playerRef.current = null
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
        } catch {}
      }
      blobs.forEach((b) => URL.revokeObjectURL(b))
    }
  }, [url])

  return <div ref={el} className="streamPlayer" />
}
