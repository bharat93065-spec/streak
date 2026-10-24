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
  showSkipIntro = false,
  onSkipIntro,
  showSkipRecap = false,
  onSkipRecap,
  showSkipPreview = false,
  onSkipPreview,
  showSkipCredits = false,
  onSkipCredits,
  introData,
}) {
  const el = useRef(null)
  const artRef = useRef(null)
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

    // In-Player TheIntroDB Auto-Skip Options
    const autoSkipIntro = (() => {
      try { return localStorage.getItem('4movie.auto_skip_intro') === 'true' } catch { return false }
    })()
    const autoSkipRecap = (() => {
      try { return localStorage.getItem('4movie.auto_skip_recap') === 'true' } catch { return false }
    })()
    const autoSkipPreview = (() => {
      try { return localStorage.getItem('4movie.auto_skip_preview') === 'true' } catch { return false }
    })()
    const autoPlayNext = (() => {
      try {
        const ap = localStorage.getItem('4movie.autoplay')
        if (ap !== null) return ap === 'true'
      } catch {}
      return true
    })()

    settingsList.push({
      width: 260,
      html: 'Auto-Skip Intro (TheIntroDB)',
      tooltip: autoSkipIntro ? 'ON' : 'OFF',
      switch: autoSkipIntro,
      onSwitch(item) {
        const nextVal = !item.switch
        item.tooltip = nextVal ? 'ON' : 'OFF'
        try { localStorage.setItem('4movie.auto_skip_intro', String(nextVal)) } catch {}
        return nextVal
      },
    })

    settingsList.push({
      width: 260,
      html: 'Auto-Skip Recap (TheIntroDB)',
      tooltip: autoSkipRecap ? 'ON' : 'OFF',
      switch: autoSkipRecap,
      onSwitch(item) {
        const nextVal = !item.switch
        item.tooltip = nextVal ? 'ON' : 'OFF'
        try { localStorage.setItem('4movie.auto_skip_recap', String(nextVal)) } catch {}
        return nextVal
      },
    })

    settingsList.push({
      width: 260,
      html: 'Auto-Skip Preview (TheIntroDB)',
      tooltip: autoSkipPreview ? 'ON' : 'OFF',
      switch: autoSkipPreview,
      onSwitch(item) {
        const nextVal = !item.switch
        item.tooltip = nextVal ? 'ON' : 'OFF'
        try { localStorage.setItem('4movie.auto_skip_preview', String(nextVal)) } catch {}
        return nextVal
      },
    })

    settingsList.push({
      width: 260,
      html: 'Auto-Play Next Episode',
      tooltip: autoPlayNext ? 'ON' : 'OFF',
      switch: autoPlayNext,
      onSwitch(item) {
        const nextVal = !item.switch
        item.tooltip = nextVal ? 'ON' : 'OFF'
        try { localStorage.setItem('4movie.autoplay', String(nextVal)) } catch {}
        return nextVal
      },
    })

    // TheIntroDB Chapter & Segment Timeline Markers
    const highlightList = []
    if (introData?.intro) {
      highlightList.push({
        time: introData.intro.start,
        text: `Intro (${formatSecs(introData.intro.start)})`,
      })
      highlightList.push({
        time: introData.intro.end,
        text: `Intro End (${formatSecs(introData.intro.end)})`,
      })
    }
    if (introData?.recap) {
      highlightList.push({
        time: introData.recap.start,
        text: `Recap (${formatSecs(introData.recap.start)})`,
      })
      highlightList.push({
        time: introData.recap.end,
        text: `Recap End (${formatSecs(introData.recap.end)})`,
      })
    }
    if (introData?.credits?.start) {
      highlightList.push({
        time: introData.credits.start,
        text: `Credits (${formatSecs(introData.credits.start)})`,
      })
    }
    if (introData?.preview?.start) {
      highlightList.push({
        time: introData.preview.start,
        text: `Preview (${formatSecs(introData.preview.start)})`,
      })
    }

    const controlsList = []
    if (next && onNext) {
      controlsList.push({
        name: 'next_ep_btn',
        position: 'left',
        index: 15,
        html: `<button type="button" class="art-control-next-ep" title="Next Episode (N)" style="display:inline-flex;align-items:center;gap:4px;background:none;border:none;color:#fff;cursor:pointer;padding:0 8px;height:100%;font-size:13px;font-weight:700;"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19" stroke="currentColor" stroke-width="2.5"/></svg><span>Next</span></button>`,
        click() {
          onNext?.()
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
      controls: controlsList,
      highlight: highlightList,
      customType: {
        m3u8(video, src) {
          if (hls) {
            try {
              hls.stopLoad()
              hls.detachMedia()
              hls.destroy()
            } catch {}
            hls = null
          }

          if (Ctor?.isSupported()) {
            const resumePos = lastTimeRef.current || initialTime || 0
            hls = new Ctor({
              enableWorker: true,
              lowLatencyMode: false,
              startPosition: resumePos > 2 ? resumePos : -1,
              backBufferLength: 30,
              maxBufferLength: 30,
              maxMaxBufferLength: 60,
              maxBufferSize: 30 * 1000 * 1000,
              fragLoadingTimeOut: 20000,
              manifestLoadingTimeOut: 15000,
              fragLoadingMaxRetry: 6,
              fragLoadingRetryDelay: 500,
              manifestLoadingMaxRetry: 5,
            })
            art.hls = hls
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

              // In-Player Audio Language Selector for multi-audio HLS streams
              if (hls.audioTracks && hls.audioTracks.length > 1 && (!tracks || tracks.length <= 1)) {
                const curTrackIdx = hls.audioTrack >= 0 ? hls.audioTrack : 0
                const audioObj = {
                  name: 'audio_lang',
                  html: 'Audio Language',
                  tooltip: hls.audioTracks[curTrackIdx]?.name || 'Original',
                  width: 230,
                  selector: hls.audioTracks.map((t, idx) => ({
                    html: t.name || t.lang || `Track ${idx + 1}`,
                    trackId: idx,
                    default: idx === curTrackIdx,
                  })),
                  onSelect(item) {
                    hls.audioTrack = item.trackId
                    art.notice.show = `Audio switched to: ${item.html}`
                    return item.html
                  },
                }
                if (art.setting.find?.('audio_lang')) {
                  art.setting.update(audioObj)
                } else {
                  art.setting.add(audioObj)
                }
              }

              // Restore playback position on track switch or continue watching
              const resumeTime = lastTimeRef.current || initialTime || 0
              if (resumeTime > 2 && Math.abs(video.currentTime - resumeTime) > 2) {
                video.currentTime = resumeTime
                art.notice.show = `Resumed from ${formatSecs(resumeTime)}`
              }
            })

            let mediaErrorCount = 0
            let networkErrorCount = 0
            hls.on(Ctor.Events.ERROR, (_e, data) => {
              if (dead) return
              if (!data?.fatal) {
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
            }
            video.addEventListener('loadedmetadata', onMeta, { once: true })
          } else {
            art.notice.show = 'HLS is not supported'
          }
        },
        mkv(video, src) {
          video.src = src
        },
        mp4(video, src) {
          video.src = src
        },
      },
    })

    artRef.current = art

    try {
      art.layers.add({
        name: 'skip_intro_btn',
        html: `<button type="button" class="art-layer-skip-intro" style="display:inline-flex;align-items:center;gap:8px;padding:10px 18px;border-radius:4px;border:1.5px solid rgba(255,255,255,0.7);background:rgba(14,16,22,0.88);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);color:#ffffff;font-size:14px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;cursor:pointer;pointer-events:auto;box-shadow:0 8px 24px rgba(0,0,0,0.8);transition:all 0.16s ease;"><svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><polygon points="13 19 22 12 13 5 13 19"/><polygon points="2 19 11 12 2 5 2 19"/></svg><span>Skip Intro</span></button>`,
        style: {
          position: 'absolute',
          bottom: '84px',
          right: '28px',
          zIndex: 99,
          display: showSkipIntro ? 'block' : 'none',
          pointerEvents: 'auto',
        },
        click() {
          onSkipIntro?.()
        },
      })

      art.layers.add({
        name: 'skip_recap_btn',
        html: `<button type="button" class="art-layer-skip-recap" style="display:inline-flex;align-items:center;gap:8px;padding:10px 18px;border-radius:4px;border:1.5px solid rgba(192,132,252,0.85);background:rgba(14,16,22,0.88);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);color:#ffffff;font-size:14px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;cursor:pointer;pointer-events:auto;box-shadow:0 8px 24px rgba(0,0,0,0.8), 0 0 14px rgba(168,85,247,0.35);transition:all 0.16s ease;"><svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><polygon points="13 19 22 12 13 5 13 19"/><polygon points="2 19 11 12 2 5 2 19"/></svg><span>Skip Recap</span></button>`,
        style: {
          position: 'absolute',
          bottom: '84px',
          right: '28px',
          zIndex: 99,
          display: showSkipRecap ? 'block' : 'none',
          pointerEvents: 'auto',
        },
        click() {
          onSkipRecap?.()
        },
      })

      art.layers.add({
        name: 'skip_preview_btn',
        html: `<button type="button" class="art-layer-skip-preview" style="display:inline-flex;align-items:center;gap:8px;padding:10px 18px;border-radius:4px;border:1.5px solid rgba(56,189,248,0.85);background:rgba(14,16,22,0.88);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);color:#ffffff;font-size:14px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;cursor:pointer;pointer-events:auto;box-shadow:0 8px 24px rgba(0,0,0,0.8), 0 0 14px rgba(56,189,248,0.35);transition:all 0.16s ease;"><svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><polygon points="13 19 22 12 13 5 13 19"/><polygon points="2 19 11 12 2 5 2 19"/></svg><span>Skip Preview</span></button>`,
        style: {
          position: 'absolute',
          bottom: '84px',
          right: '28px',
          zIndex: 99,
          display: showSkipPreview ? 'block' : 'none',
          pointerEvents: 'auto',
        },
        click() {
          onSkipPreview?.()
        },
      })

      art.layers.add({
        name: 'skip_credits_btn',
        html: `<button type="button" class="art-layer-skip-credits" style="display:inline-flex;align-items:center;gap:8px;padding:10px 18px;border-radius:4px;border:1.5px solid rgba(192,132,252,0.85);background:rgba(14,16,22,0.88);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);color:#ffffff;font-size:14px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;cursor:pointer;pointer-events:auto;box-shadow:0 8px 24px rgba(0,0,0,0.8), 0 0 14px rgba(168,85,247,0.35);transition:all 0.16s ease;"><svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><polygon points="13 19 22 12 13 5 13 19"/><polygon points="2 19 11 12 2 5 2 19"/></svg><span>Skip Credits</span></button>`,
        style: {
          position: 'absolute',
          bottom: '84px',
          right: '28px',
          zIndex: 99,
          display: showSkipCredits ? 'block' : 'none',
          pointerEvents: 'auto',
        },
        click() {
          onSkipCredits?.()
        },
      })
    } catch {}

    if (playerRef) {
      playerRef.current = {
        seek(time) {
          if (art && typeof time === 'number' && !isNaN(time)) {
            art.currentTime = time
            if (art.notice) {
              art.notice.show = 'Skipped'
            }
          }
        },
        getCurrentTime() {
          return art?.currentTime || 0
        },
        getDuration() {
          return art?.duration || 0
        },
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
      const cur = art.currentTime || 0
      const dur = art.duration && isFinite(art.duration) ? art.duration : 0
      lastTimeRef.current = cur
      const sec = Math.floor(cur)

      // TheIntroDB Auto-Skip execution
      if (cur > 0) {
        const canAutoIntro = (() => {
          try { return localStorage.getItem('4movie.auto_skip_intro') === 'true' } catch { return false }
        })()
        if (canAutoIntro && introData?.intro && cur >= introData.intro.start && cur < introData.intro.end - 1) {
          art.currentTime = introData.intro.end
          if (art.notice) art.notice.show = 'Auto-skipped Intro (TheIntroDB)'
          return
        }

        const canAutoRecap = (() => {
          try { return localStorage.getItem('4movie.auto_skip_recap') === 'true' } catch { return false }
        })()
        if (canAutoRecap && introData?.recap && cur >= introData.recap.start && cur < introData.recap.end - 1) {
          art.currentTime = introData.recap.end
          if (art.notice) art.notice.show = 'Auto-skipped Recap (TheIntroDB)'
          return
        }

        const canAutoPreview = (() => {
          try { return localStorage.getItem('4movie.auto_skip_preview') === 'true' } catch { return false }
        })()
        if (canAutoPreview && introData?.preview && cur >= introData.preview.start && (!introData.preview.end || cur < introData.preview.end - 1)) {
          art.currentTime = introData.preview.end || (dur > 60 ? dur - 1 : cur + 30)
          if (art.notice) art.notice.show = 'Auto-skipped Preview (TheIntroDB)'
          return
        }
      }

      if (sec !== lastReportedSec) {
        lastReportedSec = sec
        onTime?.({ current: cur, duration: dur })
      }
      if (dur > 10 && cur >= dur - 0.4) {
        onEnded?.()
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
      if (playerRef) {
        playerRef.current = null
      }
      try {
        if (document.pictureInPictureElement) {
          document.exitPictureInPicture().catch(() => {})
        }
      } catch {}

      // 1. Immediately stop HLS loading, detach and destroy
      if (hls) {
        try {
          hls.stopLoad()
          hls.detachMedia()
          hls.destroy()
        } catch {}
        hls = null
      }

      // 2. Pause, mute and clear the video element
      const video = art?.video || el.current?.querySelector('video')
      if (video) {
        try {
          video.pause()
          video.muted = true
          video.removeAttribute('src')
          video.srcObject = null
          video.load()
        } catch {}
      }

      // 3. Destroy Artplayer instance
      if (art) {
        try {
          art.destroy(true)
        } catch {}
        art = null
      }

      // 4. Wipe container element completely
      if (el.current) {
        el.current.innerHTML = ''
      }

      artRef.current = null
      blobs.forEach((b) => URL.revokeObjectURL(b))
    }
  }, [url])

  useEffect(() => {
    if (artRef.current) {
      try {
        const introLayer = artRef.current.layers?.['skip_intro_btn']
        if (introLayer) introLayer.style.display = showSkipIntro ? 'block' : 'none'
        const recapLayer = artRef.current.layers?.['skip_recap_btn']
        if (recapLayer) recapLayer.style.display = showSkipRecap ? 'block' : 'none'
        const previewLayer = artRef.current.layers?.['skip_preview_btn']
        if (previewLayer) previewLayer.style.display = showSkipPreview ? 'block' : 'none'
        const creditsLayer = artRef.current.layers?.['skip_credits_btn']
        if (creditsLayer) creditsLayer.style.display = showSkipCredits ? 'block' : 'none'
      } catch {}
    }
  }, [showSkipIntro, showSkipRecap, showSkipPreview, showSkipCredits])

  // Dynamically update timeline highlight markers on Artplayer scrubber when TheIntroDB data arrives
  useEffect(() => {
    if (!artRef.current) return
    const art = artRef.current
    const list = []
    if (introData?.intro) {
      list.push({ time: introData.intro.start, text: `Intro (${formatSecs(introData.intro.start)})`, color: '#f59e0b' })
      list.push({ time: introData.intro.end, text: `Intro End (${formatSecs(introData.intro.end)})`, color: '#f59e0b' })
    }
    if (introData?.recap) {
      list.push({ time: introData.recap.start, text: `Recap (${formatSecs(introData.recap.start)})`, color: '#38bdf8' })
      list.push({ time: introData.recap.end, text: `Recap End (${formatSecs(introData.recap.end)})`, color: '#38bdf8' })
    }
    if (introData?.credits?.start) {
      list.push({ time: introData.credits.start, text: `Credits (${formatSecs(introData.credits.start)})`, color: '#c084fc' })
    }
    if (introData?.preview?.start) {
      list.push({ time: introData.preview.start, text: `Preview (${formatSecs(introData.preview.start)})`, color: '#fb7185' })
    }
    art.option.highlight = list

    const dur = art.duration || 0
    const m = art.template?.$progress?.querySelector('.art-progress-highlight')
    if (m && dur > 0) {
      m.innerHTML = ''
      list.forEach((item) => {
        const left = Math.min(Math.max((item.time / dur) * 100, 0), 100)
        const span = document.createElement('span')
        span.dataset.text = item.text
        span.dataset.time = String(item.time)
        span.style.left = `${left}%`
        span.style.backgroundColor = item.color || '#fff'
        m.appendChild(span)
      })
    }
  }, [introData])

  return <div ref={el} className="streamPlayer" />
}
