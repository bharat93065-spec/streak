import { getFreshEntries, getStaticEntries } from './sitemapXml'

export const INDEXNOW_HOST = '4movie.sbs'
export const INDEXNOW_KEY = '46d40c22feb93a9088ae4f06c1b61f53'
export const INDEXNOW_KEY_LOCATION = `https://${INDEXNOW_HOST}/${INDEXNOW_KEY}.txt`
const INDEXNOW_ENDPOINTS = [
  'https://www.bing.com/indexnow',
  'https://api.indexnow.org/indexnow',
  'https://yandex.com/indexnow',
]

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
    return { ok: false, status: 400, submitted: 0, error: 'No valid 4movie.sbs URLs to submit' }
  }

  const payload = JSON.stringify({
    host: INDEXNOW_HOST,
    key: INDEXNOW_KEY,
    keyLocation: INDEXNOW_KEY_LOCATION,
    urlList,
  })

  const attempts = []
  for (const endpoint of INDEXNOW_ENDPOINTS) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Accept': 'application/json, text/plain, */*',
        },
        body: payload,
        signal: AbortSignal.timeout(5000),
      })
      const body = await res.text().catch(() => '')
      const ok = res.status === 200 || res.status === 202
      attempts.push({ endpoint, status: res.status, ok, responseText: body ? body.slice(0, 160) : null })
      if (ok) {
        return {
          ok: true,
          endpoint,
          status: res.status,
          submitted: urlList.length,
          keyLocation: INDEXNOW_KEY_LOCATION,
          sample: urlList.slice(0, 5),
          attempts,
        }
      }
    } catch (err) {
      attempts.push({ endpoint, ok: false, error: err?.message || String(err) })
    }
  }

  return {
    ok: false,
    status: 502,
    submitted: 0,
    keyLocation: INDEXNOW_KEY_LOCATION,
    attempts,
  }
}
