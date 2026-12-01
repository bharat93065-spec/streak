import { getFreshEntries, getStaticEntries } from './sitemapXml'

export const INDEXNOW_HOST = '4movie.in'
export const INDEXNOW_KEY = '46d40c22feb93a9088ae4f06c1b61f53'
export const INDEXNOW_KEY_LOCATION = `https://${INDEXNOW_HOST}/${INDEXNOW_KEY}.txt`
const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow'

function sanitizeUrlList(urls) {
  const clean = []
  const seen = new Set()
  for (const raw of urls || []) {
    try {
      const u = new URL(String(raw), `https://${INDEXNOW_HOST}`)
      if (u.hostname !== INDEXNOW_HOST && u.hostname !== `www.${INDEXNOW_HOST}`) continue
      const href = `https://${INDEXNOW_HOST}${u.pathname}${u.search}`
      if (!seen.has(href)) {
        seen.add(href)
        clean.push(href)
      }
      if (clean.length >= 10000) break
    } catch {}
  }
  return clean
}

export async function collectDefaultIndexNowUrls() {
  const [staticEntries, freshEntries] = await Promise.all([
    Promise.resolve(getStaticEntries()),
    getFreshEntries(),
  ])
  return sanitizeUrlList([
    ...staticEntries.map((e) => e.url),
    ...freshEntries.map((e) => e.url),
  ])
}

export async function submitIndexNow(explicitUrls = []) {
  const supplied = sanitizeUrlList(explicitUrls)
  const urlList = supplied.length ? supplied : await collectDefaultIndexNowUrls()

  if (!urlList.length) {
    return { ok: false, status: 400, submitted: 0, error: 'No valid 4movie.in URLs to submit' }
  }

  const res = await fetch(INDEXNOW_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'User-Agent': '4movie-indexnow/1.0',
    },
    body: JSON.stringify({
      host: INDEXNOW_HOST,
      key: INDEXNOW_KEY,
      keyLocation: INDEXNOW_KEY_LOCATION,
      urlList,
    }),
    signal: AbortSignal.timeout(10000),
  })

  const body = await res.text().catch(() => '')
  // IndexNow returns 200 (OK) or 202 (Accepted, key verification pending)
  const ok = res.status === 200 || res.status === 202
  return {
    ok,
    status: res.status,
    submitted: urlList.length,
    keyLocation: INDEXNOW_KEY_LOCATION,
    sample: urlList.slice(0, 5),
    responseText: body ? body.slice(0, 200) : null,
  }
}
