#!/usr/bin/env node
import fs from 'fs'
import path from 'path'
import { spawnSync } from 'child_process'
import { fileURLToPath } from 'url'
import { chromium } from 'playwright'
import { generateShortsPack } from '../src/lib/shortsGenerator.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

function loadEnvLocal() {
  const envPath = path.join(ROOT, '.env.local')
  if (!fs.existsSync(envPath)) return
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '')
    }
  }
}

function parseArgs(argv) {
  const opts = { mode: 'trending', kind: 'movie', tmdbId: null, tts: false, count: 1, all: false, force: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--mode' && argv[i + 1]) opts.mode = argv[++i]
    else if (a === '--tmdb' && argv[i + 1]) opts.tmdbId = argv[++i]
    else if (a === '--kind' && argv[i + 1]) opts.kind = argv[++i]
    else if (a === '--count' && argv[i + 1]) opts.count = Math.min(Math.max(Number(argv[++i]) || 1, 1), 5)
    else if (a === '--all') opts.all = true
    else if (a === '--force') opts.force = true
    else if (a === '--tts') opts.tts = true
  }
  return opts
}

function resolveFfmpeg() {
  const bundled = path.join(ROOT, 'services/hubcloud-resolver/node_modules/ffmpeg-static/ffmpeg')
  if (fs.existsSync(bundled)) return bundled
  return 'ffmpeg'
}

function escHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

async function downloadFile(url, dest, retries = 3) {
  let lastErr = null
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20000) })
      if (!res.ok) throw new Error(`Failed downloading ${url} (${res.status})`)
      const buf = Buffer.from(await res.arrayBuffer())
      fs.writeFileSync(dest, buf)
      return
    } catch (err) {
      lastErr = err
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, attempt * 1500))
      }
    }
  }
  throw lastErr
}

function mainHtmlOverlay({ pack, posterDataUri }) {
  const { item, hook, scenes } = pack
  const plot = scenes[1]?.subtext || ''
  const yearBadge = item.year ? `<span>${escHtml(item.year)}</span>` : ''
  const genresHtml = item.genres
    .slice(0, 2)
    .map((g) => `<span class="pill">${escHtml(g)}</span>`)
    .join('')

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1080px;
    height: 1920px;
    background: transparent;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    color: #fff;
    overflow: hidden;
  }
  .scrimTop {
    position: absolute;
    inset: 0 0 auto 0;
    height: 540px;
    background: linear-gradient(180deg, rgba(6,7,11,0.92) 0%, rgba(6,7,11,0.45) 60%, transparent 100%);
  }
  .scrimBottom {
    position: absolute;
    inset: auto 0 0 0;
    height: 920px;
    background: linear-gradient(0deg, rgba(6,7,11,0.98) 0%, rgba(6,7,11,0.88) 48%, rgba(6,7,11,0.35) 80%, transparent 100%);
  }
  .topWrap {
    position: absolute;
    top: 130px;
    left: 64px;
    right: 64px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 22px;
    text-align: center;
  }
  .brandTag {
    display: inline-flex;
    align-items: center;
    gap: 12px;
    padding: 12px 26px;
    border-radius: 999px;
    background: rgba(15, 17, 26, 0.85);
    border: 2px solid rgba(255,255,255,0.2);
    font-size: 28px;
    font-weight: 800;
    letter-spacing: 0.14em;
  }
  .dot {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #e50914;
    box-shadow: 0 0 18px #e50914;
  }
  .hookBanner {
    padding: 20px 34px;
    border-radius: 18px;
    background: #e50914;
    color: #ffffff;
    font-size: 46px;
    font-weight: 900;
    letter-spacing: 0.02em;
    line-height: 1.15;
    text-transform: uppercase;
    box-shadow: 0 16px 40px rgba(229, 9, 20, 0.45);
  }
  .bottomWrap {
    position: absolute;
    bottom: 150px;
    left: 64px;
    right: 64px;
    display: flex;
    flex-direction: column;
    gap: 28px;
  }
  .cardRow {
    display: flex;
    align-items: flex-end;
    gap: 32px;
  }
  .poster {
    width: 240px;
    height: 360px;
    object-fit: cover;
    border-radius: 22px;
    border: 3px solid rgba(255,255,255,0.22);
    box-shadow: 0 24px 60px rgba(0,0,0,0.85);
    flex-shrink: 0;
  }
  .metaCol {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding-bottom: 6px;
  }
  .pills {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: center;
  }
  .ratingPill {
    padding: 10px 20px;
    border-radius: 12px;
    background: rgba(250, 204, 21, 0.18);
    border: 2px solid rgba(250, 204, 21, 0.55);
    color: #fde047;
    font-size: 28px;
    font-weight: 800;
  }
  .pill {
    padding: 10px 20px;
    border-radius: 12px;
    background: rgba(255,255,255,0.12);
    border: 1px solid rgba(255,255,255,0.2);
    font-size: 26px;
    font-weight: 700;
    color: #e2e8f0;
  }
  .title {
    font-size: 62px;
    font-weight: 900;
    line-height: 1.06;
    letter-spacing: -0.02em;
    text-shadow: 0 4px 24px rgba(0,0,0,0.9);
  }
  .plot {
    font-size: 32px;
    line-height: 1.4;
    color: #cbd5e1;
    font-weight: 500;
  }
  .hint {
    padding: 20px 28px;
    border-radius: 16px;
    background: rgba(17, 20, 30, 0.88);
    border: 2px solid rgba(255,255,255,0.16);
    font-size: 30px;
    font-weight: 700;
    text-align: center;
    color: #f8fafc;
  }
  .hint span {
    color: #60a5fa;
  }
</style>
</head>
<body>
  <div class="scrimTop"></div>
  <div class="scrimBottom"></div>
  <div class="topWrap">
    <div class="brandTag"><span class="dot"></span><span>4MOVIE.IN</span></div>
    <div class="hookBanner">${escHtml(hook)}</div>
  </div>
  <div class="bottomWrap">
    <div class="cardRow">
      <img class="poster" src="${posterDataUri}" />
      <div class="metaCol">
        <div class="pills">
          <span class="ratingPill">★ ${escHtml(item.rating)}/10</span>
          ${yearBadge ? `<span class="pill">${yearBadge}</span>` : ''}
          ${genresHtml}
        </div>
        <h1 class="title">${escHtml(item.title)}</h1>
      </div>
    </div>
    <p class="plot">${escHtml(plot)}</p>
    <div class="hint">Watch full title free — check pinned comment <span>👇</span></div>
  </div>
</body>
</html>`
}

function ctaSceneHtml({ pack, backdropDataUri }) {
  const { item } = pack
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1080px;
    height: 1920px;
    background: #06070b;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    color: #fff;
    overflow: hidden;
    position: relative;
  }
  .bg {
    position: absolute;
    inset: -40px;
    background-image: url("${backdropDataUri}");
    background-size: cover;
    background-position: center;
    filter: blur(26px) brightness(0.28);
  }
  .wrap {
    position: relative;
    z-index: 2;
    height: 100%;
    padding: 120px 72px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    gap: 44px;
  }
  .eyebrow {
    padding: 14px 30px;
    border-radius: 999px;
    background: rgba(229, 9, 20, 0.2);
    border: 2px solid rgba(229, 9, 20, 0.65);
    color: #fca5a5;
    font-size: 30px;
    font-weight: 800;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }
  h2 {
    font-size: 68px;
    font-weight: 900;
    line-height: 1.1;
  }
  .searchBar {
    width: 100%;
    padding: 32px 38px;
    border-radius: 999px;
    background: #ffffff;
    color: #0f172a;
    display: flex;
    align-items: center;
    justify-content: space-between;
    box-shadow: 0 28px 70px rgba(0, 0, 0, 0.75);
  }
  .searchText {
    font-size: 54px;
    font-weight: 900;
    letter-spacing: -0.02em;
  }
  .searchBadge {
    padding: 14px 26px;
    border-radius: 999px;
    background: #e50914;
    color: #fff;
    font-size: 28px;
    font-weight: 800;
  }
  .features {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 18px;
  }
  .feat {
    padding: 16px 26px;
    border-radius: 16px;
    background: rgba(255,255,255,0.08);
    border: 1px solid rgba(255,255,255,0.16);
    font-size: 28px;
    font-weight: 700;
    color: #e2e8f0;
  }
  .tgCard {
    width: 100%;
    padding: 34px 36px;
    border-radius: 26px;
    background: rgba(14, 165, 233, 0.16);
    border: 2px solid rgba(56, 189, 248, 0.45);
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .tgCard strong {
    font-size: 36px;
    color: #7dd3fc;
  }
  .tgCard span {
    font-size: 30px;
    color: #e0f2fe;
    font-weight: 600;
  }
  .small {
    font-size: 26px;
    color: #94a3b8;
  }
</style>
</head>
<body>
  <div class="bg"></div>
  <div class="wrap">
    <div class="eyebrow">Stream "${escHtml(item.title)}" Now</div>
    <h2>Search on Google:</h2>
    <div class="searchBar">
      <span class="searchText">4movie.in</span>
      <span class="searchBadge">GO</span>
    </div>
    <div class="features">
      <div class="feat">HD &amp; 4K UHD</div>
      <div class="feat">Dual Audio</div>
      <div class="feat">No Sign Up</div>
    </div>
    <div class="tgCard">
      <strong>Or Search Instant Bot on Telegram:</strong>
      <span>@fourmoviesearch_bot &nbsp;·&nbsp; @fourmovie_update</span>
    </div>
    <p class="small">Save &amp; share with a friend for movie night</p>
  </div>
</body>
</html>`
}

async function renderShort(browser, pack, opts) {
  const slug = `${pack.item.kind}-${pack.item.id}-${pack.item.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`
  const outDir = path.join(ROOT, 'output/shorts')
  const mp4Path = path.join(outDir, `${slug}.mp4`)
  const txtPath = path.join(outDir, `${slug}.txt`)

  if (!opts.force && fs.existsSync(mp4Path) && fs.existsSync(txtPath)) {
    console.log(`Skipping existing 9:16 Short: ${pack.item.title} [${pack.mode}]`)
    return { ok: true, skipped: true, mode: pack.mode, title: pack.item.title, mp4Path, txtPath, youtubeTitle: pack.youtubeTitle }
  }

  const tmpDir = path.join(ROOT, 'output/shorts/.tmp', slug)
  fs.mkdirSync(outDir, { recursive: true })
  fs.mkdirSync(tmpDir, { recursive: true })

  const backdropPath = path.join(tmpDir, 'backdrop.jpg')
  const posterPath = path.join(tmpDir, 'poster.jpg')
  const overlayPng = path.join(tmpDir, 'overlay.png')
  const ctaPng = path.join(tmpDir, 'cta.png')
  const voiceWav = path.join(tmpDir, 'voice.aiff')

  console.log(`Generating 9:16 Short for: ${pack.item.title} (${pack.item.year || 'N/A'}) [${pack.mode}]`)
  await Promise.all([
    downloadFile(pack.item.backdropUrl, backdropPath),
    downloadFile(pack.item.posterUrl, posterPath),
  ])

  const backdropDataUri = `data:image/jpeg;base64,${fs.readFileSync(backdropPath).toString('base64')}`
  const posterDataUri = `data:image/jpeg;base64,${fs.readFileSync(posterPath).toString('base64')}`

  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } })
  try {
    await page.setContent(mainHtmlOverlay({ pack, posterDataUri }))
    await page.screenshot({ path: overlayPng, omitBackground: true })

    await page.setContent(ctaSceneHtml({ pack, backdropDataUri }))
    await page.screenshot({ path: ctaPng })
  } finally {
    await page.close()
  }

  let hasTts = false
  if (opts.tts && process.platform === 'darwin') {
    const sayRes = spawnSync('say', ['-o', voiceWav, pack.voiceoverScript], { stdio: 'inherit' })
    hasTts = sayRes.status === 0 && fs.existsSync(voiceWav)
  }

  const ffmpeg = resolveFfmpeg()
  const filter = [
    '[0:v]scale=1215:2160:force_original_aspect_ratio=increase,crop=1215:2160:(iw-1215)/2:(ih-2160)/2,zoompan=z=\'min(zoom+0.0007,1.15)\':x=\'iw/2-(iw/zoom/2)\':y=\'ih/2-(ih/zoom/2)\':d=330:s=1080x1920:fps=30,format=rgba[bg]',
    '[1:v]format=rgba[ov]',
    '[bg][ov]overlay=0:0:shortest=1[scene1]',
    '[2:v]fps=30,scale=1080:1920,format=yuv420p[scene2]',
    '[scene1]format=yuv420p[s1y]',
    '[s1y][scene2]xfade=transition=fade:duration=0.45:offset=10.55[vout]',
  ].join(';')

  const ffArgs = [
    '-y',
    '-loop', '1', '-t', '11', '-i', backdropPath,
    '-loop', '1', '-t', '11', '-i', overlayPng,
    '-loop', '1', '-t', '4.5', '-i', ctaPng,
  ]

  if (hasTts) {
    ffArgs.push('-i', voiceWav)
  } else {
    ffArgs.push('-f', 'lavfi', '-t', '15.05', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100')
  }

  const audioMapFilter = hasTts
    ? '[3:a]apad=whole_dur=15.05[aout]'
    : '[3:a]anull[aout]'

  ffArgs.push(
    '-filter_complex', `${filter};${audioMapFilter}`,
    '-map', '[vout]',
    '-map', '[aout]',
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', '20',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-b:a', '128k',
    '-shortest',
    '-movflags', '+faststart',
    mp4Path
  )

  const ff = spawnSync(ffmpeg, ffArgs, { stdio: 'pipe' })
  if (ff.status !== 0) {
    console.error(ff.stderr?.toString() || 'FFmpeg failed')
    process.exit(ff.status || 1)
  }

  const metaTxt = [
    `TITLE: ${pack.item.title} (${pack.item.year || 'N/A'})`,
    `TMDB: ${pack.item.kind}/${pack.item.id}`,
    `VIDEO: ${mp4Path}`,
    '',
    '=== YOUTUBE SHORTS TITLE ===',
    pack.youtubeTitle,
    '',
    '=== INSTAGRAM REELS CAPTION ===',
    pack.reelsCaption,
    '',
    '=== PINNED COMMENT (POST IMMEDIATELY AFTER UPLOADING) ===',
    pack.pinnedComment,
    '',
    '=== VOICEOVER SCRIPT ===',
    pack.voiceoverScript,
    '',
  ].join('\n')

  fs.writeFileSync(txtPath, metaTxt, 'utf8')
  fs.rmSync(tmpDir, { recursive: true, force: true })

  return { ok: true, mode: pack.mode, title: pack.item.title, mp4Path, txtPath, youtubeTitle: pack.youtubeTitle }
}

async function run() {
  loadEnvLocal()
  if (!process.env.TMDB_API_KEY) {
    console.error('Missing TMDB_API_KEY in environment or .env.local')
    process.exit(1)
  }

  const opts = parseArgs(process.argv.slice(2))
  const modes = opts.all ? ['trending', 'hindi', 'kdrama', 'anime'] : [opts.mode]
  const seen = new Set()
  const packs = []

  for (const mode of modes) {
    const batch = await generateShortsPack({
      mode,
      tmdbId: opts.tmdbId,
      kind: opts.kind,
      count: opts.count,
    })
    for (const pack of batch) {
      const key = `${pack.item.kind}/${pack.item.id}`
      if (seen.has(key)) continue
      seen.add(key)
      packs.push(pack)
    }
  }

  if (!packs.length) {
    console.error('Could not fetch any TMDB titles for Shorts generation.')
    process.exit(1)
  }

  const browser = await chromium.launch({ headless: true })
  const results = []
  try {
    for (const pack of packs) {
      try {
        results.push(await renderShort(browser, pack, opts))
      } catch (err) {
        console.error(`Failed rendering ${pack.item.title} [${pack.mode}]:`, err.message || err)
        results.push({ ok: false, mode: pack.mode, title: pack.item.title, error: err.message || String(err) })
      }
    }
  } finally {
    await browser.close()
  }

  console.log(JSON.stringify(results.length === 1 ? results[0] : { ok: true, count: results.length, shorts: results }, null, 2))
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
