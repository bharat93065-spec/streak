/**
 * Streak Stream Proxy - Cloudflare Worker
 * 
 * Features:
 *  1. /castle    - Resolves multi-language HLS streams from Castle API (AES-CBC encrypted).
 *  2. /hls-proxy - Rewrites M3U8 playlists & proxies video segments with CORS & edge caching.
 */

const BASE_URL = 'https://api.hlowb.com';
const CHANNEL = 'IndiaA';
const CLIENT_TYPE = '1';
const LANG = 'en-US';
const PACKAGE_NAME = 'com.external.castle';
const APK_SIGN_KEY = 'ED0955EB04E67A1D9F3305B95454FED485261475';
const SUFFIX = 'T!BgJB';
const LANG_PRIORITY = ['hi', 'en', 'ost', 'ta', 'te', 'ml', 'kn', 'bn', 'mr', 'pa', 'es', 'ja', 'ko'];

const LANG_MAP = {
  hi: 'hin', en: 'eng', ta: 'tam', te: 'tel',
  ml: 'mal', kn: 'kan', bn: 'ben', mr: 'mar',
  pa: 'pan', es: 'spa', fr: 'fra', de: 'deu',
  it: 'ita', pt: 'por', ru: 'rus', ja: 'jpn',
  ko: 'kor', zh: 'zho', ar: 'ara', tr: 'tur',
  ost: 'eng', und: 'und', original: 'eng',
};

function mpegTsCrc32(data, start, end) {
  let crc = 0xffffffff;
  for (let i = start; i < end; i++) {
    const byte = data[i];
    for (let j = 0; j < 8; j++) {
      const bit = ((byte >> (7 - j)) & 1) === 1;
      const c31 = ((crc >> 31) & 1) === 1;
      crc = (crc << 1) >>> 0;
      if (c31 ^ bit) {
        crc = (crc ^ 0x04c11db7) >>> 0;
      }
    }
  }
  return crc;
}

function selectAudioTrackInTs(data, targetLang, targetAudioIndex = null) {
  if (data.length < 188 * 2) return data;
  const target3 = targetLang ? (LANG_MAP[targetLang.toLowerCase()] || targetLang.toLowerCase()).slice(0, 3) : null;
  const numIndex = targetAudioIndex != null && !isNaN(Number(targetAudioIndex)) ? Number(targetAudioIndex) : null;

  let pmtPid = null;
  const searchLimit = Math.min(data.length, 188 * 40);
  for (let i = 0; i < searchLimit; i += 188) {
    if (data[i] !== 0x47) continue;
    const pid = ((data[i + 1] & 0x1f) << 8) | data[i + 2];
    if (pid === 0) {
      let offset = i + 4;
      if ((data[i + 1] & 0x40) !== 0) offset += data[offset] + 1;
      if (offset + 12 <= i + 188) {
        pmtPid = ((data[offset + 10] & 0x1f) << 8) | data[offset + 11];
      }
      break;
    }
  }
  if (!pmtPid) return data;

  for (let i = 0; i < searchLimit; i += 188) {
    if (data[i] !== 0x47) continue;
    const pid = ((data[i + 1] & 0x1f) << 8) | data[i + 2];
    if (pid === pmtPid) {
      let offset = i + 4;
      if ((data[i + 1] & 0x40) !== 0) offset += data[offset] + 1;
      if (offset + 12 > i + 188) break;
      const sectionLength = ((data[offset + 1] & 0x0f) << 8) | data[offset + 2];
      const progInfoLen = ((data[offset + 10] & 0x0f) << 8) | data[offset + 11];
      const esStart = offset + 12 + progInfoLen;
      const tableEnd = offset + 3 + sectionLength - 4;
      if (tableEnd > i + 188 || esStart >= tableEnd) break;

      const streams = [];
      let cur = esStart;
      while (cur < tableEnd) {
        const type = data[cur];
        const esPid = ((data[cur + 1] & 0x1f) << 8) | data[cur + 2];
        const esInfoLen = ((data[cur + 3] & 0x0f) << 8) | data[cur + 4];
        const totalLen = 5 + esInfoLen;
        if (cur + totalLen > tableEnd) break;

        let lang = '';
        for (let d = cur + 5; d < cur + totalLen; ) {
          const tag = data[d];
          const len = data[d + 1];
          if (tag === 0x0a && len >= 4) {
            lang = String.fromCharCode(data[d + 2], data[d + 3], data[d + 4]).toLowerCase();
          }
          d += 2 + len;
        }
        const isAudio = type === 0x0f || type === 0x03 || type === 0x04 || type === 0x81 || type === 0x87 || type === 0x11;
        streams.push({ type, esPid, lang, isAudio, bytes: data.slice(cur, cur + totalLen) });
        cur += totalLen;
      }

      const audioStreams = streams.filter((s) => s.isAudio);
      if (audioStreams.length <= 1) break;

      let targetAudio = null;
      if (target3) {
        targetAudio = audioStreams.find((s) => s.lang === target3 || s.lang.startsWith(target3.slice(0, 2)));
      }
      if (!targetAudio && numIndex != null && numIndex >= 0 && numIndex < audioStreams.length) {
        targetAudio = audioStreams[numIndex];
      }
      if (!targetAudio) break;

      const nonAudio = streams.filter((s) => !s.isAudio);
      const otherAudios = audioStreams.filter((s) => s !== targetAudio);

      for (const s of otherAudios) {
        s.bytes[0] = 0x06; // mask as private data so demuxers ignore it
      }

      const reordered = [...nonAudio, targetAudio, ...otherAudios];
      let writePos = esStart;
      for (const s of reordered) {
        data.set(s.bytes, writePos);
        writePos += s.bytes.length;
      }

      const newCrc = mpegTsCrc32(data, offset, tableEnd);
      data[tableEnd] = (newCrc >>> 24) & 0xff;
      data[tableEnd + 1] = (newCrc >>> 16) & 0xff;
      data[tableEnd + 2] = (newCrc >>> 8) & 0xff;
      data[tableEnd + 3] = newCrc & 0xff;
      break;
    }
  }
  return data;
}

// In-memory worker caches
let cachedKey = null;
const streamCache = new Map(); // key -> { at, streams }
const CACHE_TTL_WIN = 12 * 3600 * 1000; // 12 hours
const CACHE_TTL_MISS = 15 * 60 * 1000;  // 15 minutes

const DEFAULT_WORKER_KEY = 'streak_stream_secret_2026';

function isOriginAllowed(originOrReferer) {
  if (!originOrReferer) return false;
  try {
    const parsed = new URL(originOrReferer);
    const host = parsed.hostname.toLowerCase();
    if (host === '4movie.in' || host.endsWith('.4movie.in')) return true;
    if (host === 'streak-app.pages.dev' || host.endsWith('.streak-app.pages.dev') || host.endsWith('.pages.dev')) return true;
    if (host === 'localhost' || host === '127.0.0.1') return true;
  } catch {}
  return false;
}

function getCorsHeaders(request) {
  const origin = request?.headers?.get('Origin');
  const referer = request?.headers?.get('Referer');
  let allowOrigin = '*';
  if (origin && isOriginAllowed(origin)) {
    allowOrigin = origin;
  } else if (referer && isOriginAllowed(referer)) {
    try {
      allowOrigin = new URL(referer).origin;
    } catch {}
  }
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Range, Content-Type, X-API-Key, Authorization',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges, X-RateLimit-Limit, X-RateLimit-Remaining, X-Proxy-Cache',
  };
}

// In-memory sliding window rate limiter: key -> { count, resetAt }
const rateLimitMap = new Map();
let lastCleanup = Date.now();

function checkRateLimit(key, limit = 60, windowMs = 60000) {
  const now = Date.now();
  if (now - lastCleanup > 60000) {
    for (const [k, v] of rateLimitMap.entries()) {
      if (now > v.resetAt) rateLimitMap.delete(k);
    }
    lastCleanup = now;
  }

  let entry = rateLimitMap.get(key);
  if (!entry || now > entry.resetAt) {
    entry = { count: 1, resetAt: now + windowMs };
    rateLimitMap.set(key, entry);
    return { allowed: true, remaining: limit - 1, reset: Math.ceil((entry.resetAt - now) / 1000) };
  }

  entry.count++;
  if (entry.count > limit) {
    return { allowed: false, remaining: 0, reset: Math.ceil((entry.resetAt - now) / 1000) };
  }

  return { allowed: true, remaining: limit - entry.count, reset: Math.ceil((entry.resetAt - now) / 1000) };
}

function authenticateRequest(request, url, env) {
  const expectedKey = env.WORKER_API_KEY || DEFAULT_WORKER_KEY;
  const apiKey = request.headers.get('X-API-Key') || url.searchParams.get('key');

  // 1. Valid API Key (server-to-server or segment parameter)
  if (apiKey && apiKey === expectedKey) {
    return { authenticated: true, reason: 'api-key', expectedKey };
  }

  // 2. Trusted Browser Origin / Referer
  const origin = request.headers.get('Origin');
  const referer = request.headers.get('Referer');
  if (isOriginAllowed(origin) || isOriginAllowed(referer)) {
    return { authenticated: true, reason: 'trusted-origin', expectedKey };
  }

  // 3. Optional open dev/anonymous override if configured
  if (env.WORKER_ALLOW_ANONYMOUS === 'true') {
    return { authenticated: true, reason: 'anonymous-allowed', expectedKey };
  }

  return { authenticated: false, reason: 'unauthorized', expectedKey };
}

async function getSecurityKey() {
  if (cachedKey && Date.now() < cachedKey.expiresAt) {
    return cachedKey;
  }
  const url = `${BASE_URL}/v0.1/system/getSecurityKey/1?channel=${CHANNEL}&clientType=${CLIENT_TYPE}&lang=${LANG}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 13)' },
  });
  if (!res.ok) throw new Error(`Castle security key HTTP ${res.status}`);
  const json = await res.json();
  const b64Key = json?.data;
  if (!b64Key) throw new Error('No security key in response');

  const rawKeyBytes = Uint8Array.from(atob(b64Key), (c) => c.charCodeAt(0));
  const suffixBytes = new TextEncoder().encode(SUFFIX);
  const fullKey = new Uint8Array(16);
  fullKey.set(rawKeyBytes.subarray(0, 16));
  fullKey.set(suffixBytes.subarray(0, 16 - rawKeyBytes.length), rawKeyBytes.length);

  const cryptoKey = await crypto.subtle.importKey('raw', fullKey, { name: 'AES-CBC' }, false, ['decrypt']);
  cachedKey = { cryptoKey, fullKey, expiresAt: Date.now() + 6 * 3600 * 1000 };
  return cachedKey;
}

const STOP_WORDS = new Set(['the', 'a', 'an', 'and', 'of', 'in', 'to', 'for', 'on', 'with', 'at', 'by', 'from', 'is', 'it', 'as']);

function extractYear(candidate) {
  if (candidate.publishTime) {
    const d = new Date(Number(candidate.publishTime));
    const y = d.getFullYear();
    if (!isNaN(y) && y > 1900 && y < 2100) return y;
  }
  const raw = String(candidate.releaseDate || candidate.year || candidate.firstAirDate || candidate.release_date || '');
  const m = raw.match(/\b(19\d\d|20\d\d)\b/);
  return m ? Number(m[1]) : null;
}

function scoreCandidate(candidate, title, year, type) {
  const cTitle = (candidate.title || candidate.name || candidate.enTitle || '').trim();
  const normC = cTitle.toLowerCase().replace(/&/g, 'and').replace(/['’]/g, '').replace(/[^a-z0-9]/g, '');
  const normQ = (title || '').toLowerCase().replace(/&/g, 'and').replace(/['’]/g, '').replace(/[^a-z0-9]/g, '');

  if (!normC || !normQ) return -999;

  // 1. Media Type Check: Movie (2) vs TV Series (1)
  const expectedType = type === 'tv' ? 1 : 2;
  if (candidate.movieType && candidate.movieType !== expectedType) {
    return -999;
  }

  // 2. Year Check
  const cYear = extractYear(candidate);
  const qYear = Number(year);
  if (qYear && cYear) {
    const diff = Math.abs(cYear - qYear);
    if (type === 'tv') {
      // For TV series, seasons can air across multiple years
      if (cYear < qYear - 1) return -999;
    } else {
      // For movies, release year is fixed
      if (diff >= 3) return -999;
      if (diff === 2 && normC !== normQ) return -999;
    }
  }

  // 3. Number / Sequel / Part consistency check
  const romanMap = { 'part i': 'part 1', 'part ii': 'part 2', 'part iii': 'part 3', 'part iv': 'part 4', 'part v': 'part 5' };
  let cleanQ = (title || '').toLowerCase().replace(/&/g, 'and').replace(/['’]/g, '');
  let cleanC = cTitle.toLowerCase().replace(/&/g, 'and').replace(/['’]/g, '');
  for (const [r, a] of Object.entries(romanMap)) {
    cleanQ = cleanQ.replace(new RegExp(r, 'g'), a);
    cleanC = cleanC.replace(new RegExp(r, 'g'), a);
  }
  const qNums = (cleanQ.match(/\b\d+\b/g) || []).join('');
  const cNums = (cleanC.match(/\b\d+\b/g) || []).join('');
  if (qNums !== cNums) {
    return -999;
  }

  // 4. Token Overlap & Recall
  const qTokens = cleanQ.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  const cTokens = cleanC.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  const cSet = new Set(cTokens);
  const qSet = new Set(qTokens);

  const sigQ = qTokens.filter((t) => !STOP_WORDS.has(t));
  const sigC = cTokens.filter((t) => !STOP_WORDS.has(t));
  const qToCheck = sigQ.length > 0 ? sigQ : qTokens;
  const cToCheck = sigC.length > 0 ? sigC : cTokens;

  // Check recall of query tokens in candidate
  let matchedQ = 0;
  for (const t of qToCheck) {
    if (cSet.has(t)) matchedQ++;
  }
  const recallQ = matchedQ / qToCheck.length;

  // For short titles (1-2 sig words), ALL significant words must match
  if (qToCheck.length <= 2 && recallQ < 1.0) {
    return -999;
  }
  // For longer titles, at least 75% of words must match
  if (recallQ < 0.75) {
    return -999;
  }

  // Check candidate precision (candidate should not contain extra extraneous words)
  let matchedC = 0;
  for (const t of cToCheck) {
    if (qSet.has(t)) matchedC++;
  }
  const precisionC = matchedC / cToCheck.length;
  if (cToCheck.length > qToCheck.length && precisionC < 0.6) {
    return -999;
  }

  // Calculate final score
  let score = 100;
  if (normC === normQ) score += 400;
  else if (cleanC === cleanQ) score += 300;

  if (qYear && cYear) {
    const diff = Math.abs(cYear - qYear);
    if (diff === 0) score += 100;
    else if (diff === 1) score += 50;
    else if (diff === 2) score -= 30;
  }

  score += Math.round(recallQ * 100) + Math.round(precisionC * 50);
  return score;
}

async function decrypt(cryptoKey, iv, encText) {
  const cipherBytes = Uint8Array.from(atob(encText.trim()), (c) => c.charCodeAt(0));
  const decryptedBuf = await crypto.subtle.decrypt({ name: 'AES-CBC', iv }, cryptoKey, cipherBytes);
  return JSON.parse(new TextDecoder().decode(decryptedBuf));
}

function sniffMime(bytes, ct, path = '') {
  if (bytes[0] === 0x47) return 'video/mp2t';
  let box = '';
  if (bytes.length > 8) {
    box = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
  }
  if (box === 'ftyp' || box === 'moof' || box === 'sidx' || box === 'styp') {
    return 'video/mp4';
  }
  if (/\.(jpg|jpeg|png|webp)($|\?)/i.test(path)) {
    return 'video/mp2t';
  }
  if (bytes.length === 16) return 'application/octet-stream';
  if (ct && !ct.includes('text/html') && !ct.includes('application/json')) return ct;
  return 'application/octet-stream';
}

function proxyWorkerUrl(abs, workerOrigin, audio, audioIndex, key) {
  if (!abs) return abs;
  const audioParam = audio ? `&audio=${encodeURIComponent(audio)}` : '';
  const idxParam = audioIndex != null && audioIndex !== '' ? `&audioIndex=${encodeURIComponent(audioIndex)}` : '';
  const keyParam = key ? `&key=${encodeURIComponent(key)}` : '';
  if (abs.startsWith('/hls-proxy') || abs.includes('/hls-proxy?')) {
    let res = abs;
    if (audio && !res.includes('&audio=')) res += audioParam;
    if (audioIndex != null && audioIndex !== '' && !res.includes('&audioIndex=')) res += idxParam;
    if (key && !res.includes('&key=')) res += keyParam;
    return res;
  }
  return `${workerOrigin}/hls-proxy?url=${encodeURIComponent(abs)}${audioParam}${idxParam}${keyParam}`;
}

function rewritePlaylist(text, sourceUrl, workerOrigin, audio, audioIndex, key) {
  const base = new URL(sourceUrl);
  let defaultAudioAssigned = false;
  return text
    .split(/\r?\n/)
    .map((line) => {
      if (!line) return line;
      if (line.startsWith('#EXT-X-MEDIA:TYPE=AUDIO')) {
        // Enforce single default audio track matching target audio language
        if (audio) {
          const target3 = (LANG_MAP[audio.toLowerCase()] || audio.toLowerCase()).slice(0, 3);
          const langMatch = line.match(/LANGUAGE="([^"]+)"/i);
          const isTarget = langMatch && langMatch[1].toLowerCase().startsWith(target3.slice(0, 2));
          if (isTarget) {
            line = line.replace(/DEFAULT=(YES|NO)/i, 'DEFAULT=YES').replace(/AUTOSELECT=(YES|NO)/i, 'AUTOSELECT=YES');
            defaultAudioAssigned = true;
          } else {
            line = line.replace(/DEFAULT=(YES|NO)/i, 'DEFAULT=NO').replace(/AUTOSELECT=(YES|NO)/i, 'AUTOSELECT=NO');
          }
        } else {
          if (/DEFAULT=YES/i.test(line)) {
            if (!defaultAudioAssigned) {
              defaultAudioAssigned = true;
            } else {
              line = line.replace(/DEFAULT=YES/i, 'DEFAULT=NO');
            }
          }
        }
        return line.replace(/URI=("([^"]+)"|'([^']+)'|([^,\s]+))/g, (full, _a, d, s, u) => {
          const val = d || s || u;
          const q = d != null ? '"' : s != null ? "'" : '';
          try {
            const abs = new URL(val, base).href;
            return `URI=${q}${proxyWorkerUrl(abs, workerOrigin, audio, audioIndex, key)}${q}`;
          } catch {
            return full;
          }
        });
      }
      if (line.startsWith('#')) {
        return line.replace(/URI=("([^"]+)"|'([^']+)'|([^,\s]+))/g, (full, _a, d, s, u) => {
          const val = d || s || u;
          const q = d != null ? '"' : s != null ? "'" : '';
          try {
            const abs = new URL(val, base).href;
            return `URI=${q}${proxyWorkerUrl(abs, workerOrigin, audio, audioIndex, key)}${q}`;
          } catch {
            return full;
          }
        });
      }
      try {
        const abs = new URL(line, base).href;
        return proxyWorkerUrl(abs, workerOrigin, audio, audioIndex, key);
      } catch {
        return line;
      }
    })
    .join('\n');
}

const OTTS = [
  { ott: 'nf', label: 'Netflix' },
  { ott: 'pv', label: 'Prime Video' },
  { ott: 'hs', label: 'Hotstar' }
];

const netMirrorHeaders = (ott) => ({
  ott: ott,
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:136.0) Gecko/20100101 Firefox/136.0 /OS.GatuNewTV v1.0',
  'x-requested-with': 'NetmirrorNewTV v1.0',
  accept: 'application/json, text/plain, */*'
});

function timeoutSignal(ms) {
  try {
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
      return AbortSignal.timeout(ms);
    }
  } catch {}
  return undefined;
}

async function resolveNetMirror({ title, year, type, season = 1, episode = 1 }) {
  const cleanTitle = (title || '').replace(/[:!?\-]/g, ' ').replace(/\s+/g, ' ').trim();
  const searchQueries = [title, cleanTitle].filter(Boolean);
  let lastErr = null;

  const normQ = (title || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
  const qTokens = cleanTitle.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((t) => !STOP_WORDS.has(t));

  for (const { ott, label } of OTTS) {
    for (const q of searchQueries) {
      try {
        const sig = timeoutSignal(4000);
        const searchRes = await fetch(`https://tv.imgcdn.kim/newtv/search.php?s=${encodeURIComponent(q)}`, {
          headers: netMirrorHeaders(ott),
          ...(sig ? { signal: sig } : {}),
        });
        if (!searchRes.ok) continue;
        const searchData = await searchRes.json();
        const results = searchData.searchResult || [];
        if (!results.length) {
          continue;
        }

        const match = results.find((r) => {
          const rTitle = (r.t || '').trim();
          const normR = rTitle.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
          if (normR === normQ) return true;
          const rTokens = new Set(rTitle.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean));
          if (qTokens.length > 0 && qTokens.every((t) => rTokens.has(t))) {
            const ym = rTitle.match(/\b(19\d\d|20\d\d)\b/);
            if (ym && year) {
              const yDiff = Math.abs(Number(ym[1]) - Number(year));
              if (yDiff >= 3) return false;
            }
            return true;
          }
          return false;
        });

        if (!match) continue;

        if (type === 'tv') {
          const s1 = timeoutSignal(4000);
          const postRes = await fetch(`https://tv.imgcdn.kim/newtv/post.php?id=${match.id}`, {
            headers: netMirrorHeaders(ott),
            ...(s1 ? { signal: s1 } : {}),
          });
          if (!postRes.ok) continue;
          const postData = await postRes.json();
          const seasons = postData.season || [];

          const seasonMatch =
            seasons.find((s) => s.s.toLowerCase().includes(`season ${season}`)) ||
            seasons.find((s) => s.s.toLowerCase().includes(`s${season}`)) ||
            seasons[season - 1] ||
            seasons[0];

          if (!seasonMatch) continue;

          let epId = null;
          if (postData.episodes && seasonMatch.selected) {
            const ep = postData.episodes.find((e) => parseInt(e.ep, 10) === Number(episode));
            if (ep) epId = ep.id;
          }

          if (!epId) {
            const s2 = timeoutSignal(4000);
            const epRes = await fetch(`https://tv.imgcdn.kim/newtv/episodes.php?id=${seasonMatch.id}`, {
              headers: netMirrorHeaders(ott),
              ...(s2 ? { signal: s2 } : {}),
            });
            if (epRes.ok) {
              const epData = await epRes.json();
              const episodes = epData.episodes || [];
              const ep = episodes.find((e) => parseInt(e.ep, 10) === Number(episode)) || episodes[episode - 1];
              if (ep) epId = ep.id;
            }
          }

          if (!epId) continue;

          const s3 = timeoutSignal(4000);
          const playerRes = await fetch(`https://tv.imgcdn.kim/newtv/player.php?id=${epId}`, {
            headers: netMirrorHeaders(ott),
            ...(s3 ? { signal: s3 } : {}),
          });
          if (playerRes.ok) {
            const player = await playerRes.json();
            if (player.video_link) {
              return { ott, label, video_link: player.video_link, title: player.title || match.t };
            }
          }
        } else {
          const s4 = timeoutSignal(4000);
          const playerRes = await fetch(`https://tv.imgcdn.kim/newtv/player.php?id=${match.id}`, {
            headers: netMirrorHeaders(ott),
            ...(s4 ? { signal: s4 } : {}),
          });
          if (playerRes.ok) {
            const player = await playerRes.json();
            if (player.video_link) {
              return { ott, label, video_link: player.video_link, title: player.title || match.t };
            }
          }
        }
      } catch {
        /* try next ott/query */
      }
    }
  }
  return null;
}

async function resolveCastleDirectInternal({ title, year, type, season = 1, episode = 1, origin, activeKey, serverLabel = 'Castle' }) {
  try {
    const { cryptoKey, fullKey } = await getSecurityKey();
    const cleanTitle = (title || '').replace(/[:\-&_]/g, ' ').replace(/\s+/g, ' ').trim();
    const query = cleanTitle || title;
    const searchUrl = `${BASE_URL}/film-api/v1.1.0/movie/searchByKeyword?channel=${CHANNEL}&clientType=${CLIENT_TYPE}&keyword=${encodeURIComponent(query)}&lang=${LANG}&mode=1&packageName=${PACKAGE_NAME}&page=1&size=30`;
    const searchRes = await fetch(searchUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 13)', packageName: PACKAGE_NAME },
    });
    if (!searchRes.ok) return [];

    let searchData = await decrypt(cryptoKey, fullKey, await searchRes.text());
    let rows = searchData?.data?.rows || [];

    if (!rows.length) {
      const altQuery = year ? `${cleanTitle} ${year}` : title;
      if (altQuery !== query) {
        const retryUrl = `${BASE_URL}/film-api/v1.1.0/movie/searchByKeyword?channel=${CHANNEL}&clientType=${CLIENT_TYPE}&keyword=${encodeURIComponent(altQuery)}&lang=${LANG}&mode=1&packageName=${PACKAGE_NAME}&page=1&size=30`;
        const retryRes = await fetch(retryUrl, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 13)', packageName: PACKAGE_NAME },
        });
        if (retryRes.ok) {
          searchData = await decrypt(cryptoKey, fullKey, await retryRes.text());
          rows = searchData?.data?.rows || [];
        }
      }
    }

    if (!rows.length) return [];

    rows.sort((a, b) => scoreCandidate(b, title, year, type) - scoreCandidate(a, title, year, type));
    const matched = rows[0];
    const bestScore = matched ? scoreCandidate(matched, title, year, type) : -999;
    if (!matched || bestScore < 150) return [];

    const movieId = String(matched.id || matched.redirectIdStr);
    const detailUrl = `${BASE_URL}/film-api/v1.9.9/movie?channel=${CHANNEL}&clientType=${CLIENT_TYPE}&lang=${LANG}&movieId=${movieId}&packageName=${PACKAGE_NAME}`;
    const detailRes = await fetch(detailUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 13)', packageName: PACKAGE_NAME },
    });
    if (!detailRes.ok) return [];

    const detailData = await decrypt(cryptoKey, fullKey, await detailRes.text());
    let targetMovieId = movieId;
    let targetEpisode = null;

    if (type === 'tv') {
      const seasons = detailData?.data?.seasons || [];
      const matchedSeason = seasons.find((s) => Number(s.number || s.season) === Number(season));
      if (seasons.length > 0 && !matchedSeason) return [];

      let seasonDetails = detailData?.data;
      if (matchedSeason) {
        const seasonMovieId = matchedSeason.movieId || matchedSeason.id;
        if (seasonMovieId && String(seasonMovieId) !== movieId) {
          targetMovieId = String(seasonMovieId);
          const sRes = await fetch(
            `${BASE_URL}/film-api/v1.9.9/movie?channel=${CHANNEL}&clientType=${CLIENT_TYPE}&lang=${LANG}&movieId=${targetMovieId}&packageName=${PACKAGE_NAME}`,
            {
              headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 13)', packageName: PACKAGE_NAME },
              signal: timeoutSignal(6000),
            }
          );
          if (sRes.ok) {
            seasonDetails = (await decrypt(cryptoKey, fullKey, await sRes.text()))?.data;
          }
        }
      }

      const episodes = seasonDetails?.episodes || [];
      targetEpisode = episodes.find((ep) => Number(ep.number) === Number(episode));
    } else {
      targetEpisode = detailData?.data?.episodes?.[0];
    }

    if (!targetEpisode) return [];

    const episodeId = String(targetEpisode.id);
    const rawTracks = targetEpisode.tracks || [];
    const subtitles = (targetEpisode.subtitles || []).map((sub) => ({
      lang: sub.abbreviate || 'en',
      label: sub.title || sub.languageName || 'English',
      url: sub.url,
    }));

    const deduplicatedTracks = [];
    const seenLangs = new Set();
    for (const track of rawTracks) {
      const langKey = (track.abbreviate || track.languageName || 'und').toLowerCase();
      if (!seenLangs.has(langKey)) {
        seenLangs.add(langKey);
        deduplicatedTracks.push(track);
      }
    }

    deduplicatedTracks.sort((a, b) => {
      const codeA = (a.abbreviate || '').toLowerCase();
      const codeB = (b.abbreviate || '').toLowerCase();
      const idxA = LANG_PRIORITY.indexOf(codeA);
      const idxB = LANG_PRIORITY.indexOf(codeB);
      return (idxA === -1 ? 999 : idxA) - (idxB === -1 ? 999 : idxB);
    });

    const selectedTracks = deduplicatedTracks.slice(0, 6);
    const streams = [];

    const fetchTrack = async (track, idx) => {
      const langName = track.languageName || 'Original';
      const langCode = track.abbreviate || 'und';
      const audioIdx = typeof track.index === 'number' ? track.index : idx;
      const displayLangName = (langCode === 'ost' && langName === 'OST') ? 'Original (OST)' : langName;
      const audioParam = `&audio=${encodeURIComponent(langCode)}&audioIndex=${audioIdx}`;
      const payload = {
        mode: '1',
        appMarket: 'GuanWang',
        clientType: CLIENT_TYPE,
        woolUser: 'false',
        apkSignKey: APK_SIGN_KEY,
        androidVersion: '13',
        movieId: targetMovieId,
        episodeId,
        languageId: String(track.languageId),
        resolution: '2',
      };

      try {
        const vRes = await fetch(
          `${BASE_URL}/film-api/v2.0.1/movie/getVideo2?clientType=${CLIENT_TYPE}&packageName=${PACKAGE_NAME}&channel=${CHANNEL}&lang=${LANG}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (Linux; Android 13)' },
            body: JSON.stringify(payload),
          }
        );
        if (!vRes.ok) return null;
        const vJson = await decrypt(cryptoKey, fullKey, await vRes.text());
        const videoUrl = vJson?.data?.videoUrl;
        if (!videoUrl || videoUrl.includes("preview") || videoUrl.includes("_preview_")) return null;

        const resMatch = videoUrl.match(/\/(\d{3,4})\/index/);
        const quality = resMatch ? `${resMatch[1]}p` : '720p';
        const srv = serverLabel === 'MOON' ? 'MOON' : 'castle';

        return {
          id: `${srv.toLowerCase()}_${targetMovieId}_${langCode}_${audioIdx}`,
          name: `${serverLabel} [${displayLangName}] · ${quality}`,
          matchedTitle: matched?.title,
          server: srv,
          language: langCode,
          languageName: displayLangName,
          audioIndex: audioIdx,
          languageId: track.languageId,
          quality,
          url: `${origin}/hls-proxy?url=${encodeURIComponent(videoUrl)}${audioParam}${activeKey ? `&key=${encodeURIComponent(activeKey)}` : ''}`,
          rawUrl: videoUrl,
          type: 'hls',
          subtitles,
        };
      } catch {
        return null;
      }
    };

    if (selectedTracks.length > 0) {
      for (let i = 0; i < selectedTracks.length; i += 3) {
        const batch = selectedTracks.slice(i, i + 3);
        const batchResults = await Promise.all(batch.map((t, bIdx) => fetchTrack(t, i + bIdx)));
        for (const it of batchResults) {
          if (it) streams.push(it);
        }
      }
    }

    if (streams.length === 0) {
      const payload = {
        mode: '1',
        appMarket: 'GuanWang',
        clientType: CLIENT_TYPE,
        woolUser: 'false',
        apkSignKey: APK_SIGN_KEY,
        androidVersion: '13',
        movieId: targetMovieId,
        episodeId,
        resolution: '2',
      };
      try {
        const vRes = await fetch(
          `${BASE_URL}/film-api/v2.0.1/movie/getVideo2?clientType=${CLIENT_TYPE}&packageName=${PACKAGE_NAME}&channel=${CHANNEL}&lang=${LANG}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (Linux; Android 13)' },
            body: JSON.stringify(payload),
          }
        );
        if (vRes.ok) {
          const vJson = await decrypt(cryptoKey, fullKey, await vRes.text());
          const videoUrl = vJson?.data?.videoUrl;
          if (videoUrl) {
            const resMatch = videoUrl.match(/\/(\d{3,4})\/index/);
            const quality = resMatch ? `${resMatch[1]}p` : '720p';
            const srv = serverLabel === 'MOON' ? 'MOON' : 'castle';
            streams.push({
              id: `${srv.toLowerCase()}_${targetMovieId}_shared`,
              name: `${serverLabel} [Direct] · ${quality}`,
              matchedTitle: matched?.title,
              server: srv,
              language: 'und',
              languageName: 'Shared',
              quality,
              url: `${origin}/hls-proxy?url=${encodeURIComponent(videoUrl)}${activeKey ? `&key=${encodeURIComponent(activeKey)}` : ''}`,
              rawUrl: videoUrl,
              type: 'hls',
              subtitles,
            });
          }
        }
      } catch {}
    }

    return streams;
  } catch {
    return [];
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const CORS_HEADERS = getCorsHeaders(request);

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: CORS_HEADERS });
    }

    const clientIp =
      request.headers.get('cf-connecting-ip') ||
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      '127.0.0.1';

    // 1. Authenticate Request
    const auth = authenticateRequest(request, url, env);
    if (!auth.authenticated) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: 'Unauthorized streaming proxy access. Valid X-API-Key or authorized origin required.',
        }),
        {
          status: 401,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        }
      );
    }
    const activeKey = auth.expectedKey;

    // 2. Rate Limiting Check
    if (url.pathname === '/castle' || url.pathname === '/api/castle' || url.pathname === '/hubcloud' || url.pathname === '/api/hubcloud') {
      const rate = checkRateLimit(`${clientIp}:resolution`, 60, 60000); // 60 req/min for title resolution
      if (!rate.allowed) {
        return new Response(
          JSON.stringify({ ok: false, error: 'Rate limit exceeded (60 req/min). Please try again shortly.' }),
          {
            status: 429,
            headers: {
              ...CORS_HEADERS,
              'Content-Type': 'application/json',
              'Retry-After': String(rate.reset),
              'X-RateLimit-Limit': '60',
              'X-RateLimit-Remaining': '0',
            },
          }
        );
      }
    } else if (url.pathname === '/hls-proxy' || url.pathname === '/api/hls-proxy') {
      const rate = checkRateLimit(`${clientIp}:hls`, 180, 60000); // 180 req/min for video segments
      if (!rate.allowed) {
        return new Response('Rate limit exceeded (180 req/min). Please try again shortly.', {
          status: 429,
          headers: {
            ...CORS_HEADERS,
            'Retry-After': String(rate.reset),
            'X-RateLimit-Limit': '180',
            'X-RateLimit-Remaining': '0',
          },
        });
      }
    }

    // Route 1: Castle Stream Resolution
    if (url.pathname === "/castle" || url.pathname === "/api/castle") {
      try {
        const tmdbId = url.searchParams.get("tmdb") || url.searchParams.get("id");
        const type = url.searchParams.get("type") === "tv" ? "tv" : "movie";
        let title = url.searchParams.get("title");
        let year = url.searchParams.get("year");
        const season = Number(url.searchParams.get("season")) || 1;
        const episode = Number(url.searchParams.get("episode")) || 1;

        const cacheKey = `castle:${type}:${tmdbId || title}:${season}:${episode}`;
        const cached = streamCache.get(cacheKey);
        if (cached && Date.now() - cached.at < (cached.streams.length ? CACHE_TTL_WIN : CACHE_TTL_MISS)) {
          return new Response(JSON.stringify({ ok: true, streams: cached.streams }), {
            headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
          });
        }

        if ((!title || !year) && tmdbId && env?.TMDB_API_KEY) {
          try {
            const tmdbRes = await fetch(
              `https://api.themoviedb.org/3/${type}/${tmdbId}?api_key=${encodeURIComponent(env.TMDB_API_KEY)}`,
              { signal: timeoutSignal(5000) }
            );
            if (tmdbRes.ok) {
              const data = await tmdbRes.json();
              title = title || data.title || data.name || data.original_title || data.original_name;
              const d = data.release_date || data.first_air_date;
              if (d && !year) year = d.slice(0, 4);
            }
          } catch {}
        }

        if (!title) {
          return new Response(JSON.stringify({ ok: false, error: "Missing title or tmdbId" }), {
            status: 400,
            headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
          });
        }

        const streams = await resolveCastleDirectInternal({
          title,
          year,
          type,
          season,
          episode,
          origin: url.origin,
          activeKey,
          serverLabel: "Castle",
        });

        streamCache.set(cacheKey, { at: Date.now(), streams });
        return new Response(JSON.stringify({ ok: streams.length > 0, matchedTitle: streams[0]?.matchedTitle || null, streams }), {
          headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
        });
      } catch (err) {
        return new Response(JSON.stringify({ ok: false, error: err?.message || "Internal error" }), {
          status: 500,
          headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
        });
      }
    }

    // Route 2: MOON (HubCloud / NetMirror / Direct Multi-Audio) Stream Resolution
    if (url.pathname === "/hubcloud" || url.pathname === "/api/hubcloud") {
      try {
        const tmdbId = url.searchParams.get("tmdb") || url.searchParams.get("id");
        const type = url.searchParams.get("type") === "tv" ? "tv" : "movie";
        let title = url.searchParams.get("title");
        let year = url.searchParams.get("year");
        const season = Number(url.searchParams.get("season")) || 1;
        const episode = Number(url.searchParams.get("episode")) || 1;

        const cacheKey = `hubcloud:${type}:${tmdbId || title}:${season}:${episode}`;
        const cached = streamCache.get(cacheKey);
        if (cached && Date.now() - cached.at < (cached.streams.length ? CACHE_TTL_WIN : CACHE_TTL_MISS)) {
          return new Response(JSON.stringify({ ok: true, streams: cached.streams }), {
            headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
          });
        }

        if ((!title || !year) && tmdbId && env?.TMDB_API_KEY) {
          try {
            const sTmdb = timeoutSignal(5000);
            const tmdbRes = await fetch(
              `https://api.themoviedb.org/3/${type}/${tmdbId}?api_key=${encodeURIComponent(env.TMDB_API_KEY)}`,
              sTmdb ? { signal: sTmdb } : {}
            );
            if (tmdbRes.ok) {
              const data = await tmdbRes.json();
              title = title || data.title || data.name || data.original_title || data.original_name;
              const d = data.release_date || data.first_air_date;
              if (d && !year) year = d.slice(0, 4);
            }
          } catch {}
        }

        if (!title) {
          return new Response(JSON.stringify({ ok: false, error: "Missing title or tmdbId" }), {
            status: 400,
            headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
          });
        }

        let streams = [];
        // Provider 1: NetMirror Multi-Audio HLS (Netflix, Prime, Hotstar)
        try {
          const nm = await resolveNetMirror({ title, year, type, season, episode });
          if (nm && nm.video_link) {
            const proxyMasterUrl = `${url.origin}/hls-proxy?url=${encodeURIComponent(nm.video_link)}&referer=${encodeURIComponent("https://net52.cc/")}&key=${activeKey}`;

            let audioTracks = [];
            let subTracks = [];
            try {
              const mRes = await fetch(nm.video_link, {
                headers: { Referer: "https://net52.cc/", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
              });
              if (mRes.ok) {
                const mText = await mRes.text();
                audioTracks = [...mText.matchAll(/#EXT-X-MEDIA:TYPE=AUDIO.*?LANGUAGE="([^"]+)".*?NAME="([^"]+)".*?URI="([^"]+)"/g)]
                  .map((m) => ({ lang: m[1].toLowerCase(), name: m[2], uri: m[3] }));
                subTracks = [...mText.matchAll(/#EXT-X-MEDIA:TYPE=SUBTITLES.*?NAME="([^"]+)".*?LANGUAGE="([^"]+)".*?URI="([^"]+)"/g)]
                  .map((m) => ({ label: m[1], lang: m[2].toLowerCase(), url: `${url.origin}/hls-proxy?url=${encodeURIComponent(m[3])}&referer=${encodeURIComponent("https://net52.cc/")}&key=${activeKey}` }));
              }
            } catch {}

            const primaryLangDesc = audioTracks.length
              ? audioTracks.map((a) => a.name.replace(/^\d+\.\s*/, "").replace(/^\[\d+\]\s*/, "")).slice(0, 3).join(", ")
              : "Multi-Audio";

            streams.push({
              id: "netmirror-auto",
              name: `MOON [${nm.label}] · 1080p`,
              server: "MOON",
              language: "hi",
              languageName: `Multi-Audio (${primaryLangDesc})`,
              quality: "1080p",
              url: proxyMasterUrl,
              rawUrl: nm.video_link,
              type: "hls",
              format: "hls",
              subtitles: subTracks,
            });

            for (const a of audioTracks) {
              const cleanName = a.name.replace(/^\d+\.\s*/, "").replace(/^\[\d+\]\s*/, "");
              const langCode = a.lang.slice(0, 2);
              streams.push({
                id: `netmirror-${a.lang}`,
                name: `MOON [${cleanName}] · 1080p`,
                server: "MOON",
                language: langCode,
                languageName: cleanName,
                quality: "1080p",
                url: `${proxyMasterUrl}&audio=${encodeURIComponent(a.lang)}`,
                rawUrl: a.uri,
                type: "hls",
                format: "hls",
                subtitles: subTracks,
              });
            }
          }
        } catch {}

        // Provider 2: Reliable Direct Multi-Audio Fallback (Server MOON)
        if (streams.length === 0) {
          streams = await resolveCastleDirectInternal({
            title,
            year,
            type,
            season,
            episode,
            origin: url.origin,
            activeKey,
            serverLabel: "MOON",
          });
        }

        streamCache.set(cacheKey, { at: Date.now(), streams });
        return new Response(JSON.stringify({ ok: streams.length > 0, matchedTitle: streams[0]?.matchedTitle || null, streams }), {
          headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
        });
      } catch (err) {
        return new Response(JSON.stringify({ ok: false, error: err?.message || "Internal hubcloud error", stack: err?.stack }), {
          status: 500,
          headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
        });
      }
    }

    // Route 3: HLS Streaming Proxy
    if (url.pathname === '/hls-proxy' || url.pathname === '/api/hls-proxy') {
      const target = url.searchParams.get('url');
      const audio = url.searchParams.get('audio');
      const audioIndex = url.searchParams.get('audioIndex');
      if (!target) return new Response('Missing url parameter', { status: 400, headers: CORS_HEADERS });

      let parsed;
      try {
        parsed = new URL(target);
      } catch {
        return new Response('Invalid url', { status: 400, headers: CORS_HEADERS });
      }

      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return new Response('Invalid protocol', { status: 400, headers: CORS_HEADERS });
      }

      const targetLower = target.toLowerCase();
      const isMediaLike =
        targetLower.includes('.m3u8') ||
        targetLower.includes('.ts') ||
        targetLower.includes('.mp4') ||
        targetLower.includes('.mkv') ||
        targetLower.includes('.vtt') ||
        targetLower.includes('/hls') ||
        targetLower.includes('video') ||
        targetLower.includes('stream') ||
        targetLower.includes('media') ||
        targetLower.includes('cdn');
      if (!isMediaLike) {
        return new Response('Target must be a streaming media resource', { status: 403, headers: CORS_HEADERS });
      }

      const isSegment =
        parsed.pathname.endsWith('.ts') ||
        target.includes('.ts') ||
        parsed.pathname.endsWith('.mp4') ||
        target.includes('.mp4');

      // Edge Caching via Cloudflare Cache API for immutable video segments
      const cache = typeof caches !== 'undefined' ? caches.default : null;
      const cacheUrl = new URL(url.href);
      cacheUrl.searchParams.delete('key');
      const cacheKey = new Request(cacheUrl.toString(), { method: 'GET' });

      if (cache && isSegment && request.method === 'GET' && !request.headers.get('Range')) {
        try {
          const cached = await cache.match(cacheKey);
          if (cached) {
            const hitHeaders = new Headers(cached.headers);
            hitHeaders.set('X-Proxy-Cache', 'HIT');
            Object.entries(CORS_HEADERS).forEach(([k, v]) => hitHeaders.set(k, v));
            return new Response(cached.body, { status: cached.status, headers: hitHeaders });
          }
        } catch {}
      }

      const customReferer = url.searchParams.get('referer');
      let reqReferer = customReferer || `${parsed.origin}/`;
      let reqOrigin = customReferer ? customReferer.replace(/\/+$/, '') : parsed.origin;
      let userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

      if (parsed.hostname.includes('freecdn') || parsed.hostname.includes('imgcdn') || parsed.hostname.includes('subscdn') || parsed.hostname.includes('net52')) {
        reqReferer = 'https://net52.cc/';
        reqOrigin = 'https://net52.cc';
      } else if (parsed.hostname.includes('hitv.ltd') || parsed.hostname.includes('devcorp.me')) {
        reqReferer = 'https://onetouchtv.xyz/';
        reqOrigin = 'https://onetouchtv.xyz';
        userAgent = 'Dalvik/2.1.0 (Linux; U; Android 15; SM-S13B Build/UP336)';
      }

      const upstreamHeaders = {
        'User-Agent': userAgent,
        Referer: reqReferer,
        Origin: reqOrigin,
        Accept: '*/*',
      };
      const range = request.headers.get('Range');
      if (range) upstreamHeaders.Range = range;

      const upstream = await fetch(parsed.href, {
        headers: upstreamHeaders,
        cf: { cacheTtl: 86400, cacheEverything: true },
      });

      if (!upstream.ok && upstream.status !== 206) {
        return new Response(`Upstream error ${upstream.status}`, { status: upstream.status, headers: CORS_HEADERS });
      }

      const ct = (upstream.headers.get('content-type') || '').toLowerCase();
      const buf = new Uint8Array(await upstream.arrayBuffer());
      const peek = new TextDecoder().decode(buf.subarray(0, 16));
      const isPlaylist = peek.startsWith('#EXTM3U');
      const isVtt = peek.startsWith('WEBVTT') || parsed.pathname.endsWith('.vtt');

      const respHeaders = {
        ...CORS_HEADERS,
        'Cache-Control': 'public, max-age=86400',
        'Accept-Ranges': 'bytes',
      };

      if (isPlaylist) {
        respHeaders['Content-Type'] = 'application/vnd.apple.mpegurl';
        respHeaders['Cache-Control'] = 'no-cache';
        const rewritten = rewritePlaylist(new TextDecoder().decode(buf), parsed.href, url.origin, audio, audioIndex, activeKey);
        return new Response(rewritten, { headers: respHeaders });
      }

      if (isVtt) {
        respHeaders['Content-Type'] = 'text/vtt; charset=utf-8';
        return new Response(buf, { headers: respHeaders });
      }

      const mime = sniffMime(buf, ct, parsed.pathname);
      const isMp4 = parsed.pathname.endsWith('.mp4') || target.includes('.mp4');
      const isTs = !isMp4 && (parsed.pathname.endsWith('.ts') || target.includes('.ts') || mime === 'video/mp2t' || buf[0] === 0x47 || /\.(jpg|jpeg|png|webp)($|\?)/i.test(parsed.pathname));

      if ((audio || audioIndex != null) && isTs) {
        selectAudioTrackInTs(buf, audio, audioIndex);
      }

      respHeaders['Content-Type'] = mime;
      respHeaders['Content-Length'] = String(buf.length);

      if (upstream.status === 206) {
        const cr = upstream.headers.get('content-range');
        if (cr) respHeaders['Content-Range'] = cr;
        return new Response(buf, { status: 206, headers: respHeaders });
      }

      if (cache && isSegment && upstream.status === 200 && !range) {
        try {
          const cacheHeaders = new Headers(respHeaders);
          cacheHeaders.set('Cache-Control', 'public, max-age=86400, s-maxage=86400');
          const cacheResp = new Response(buf, { status: 200, headers: cacheHeaders });
          ctx.waitUntil(cache.put(cacheKey, cacheResp));
        } catch {}
      }

      return new Response(buf, { headers: respHeaders });
    }

    return new Response('Streak Stream Proxy is active.', {
      status: 200,
      headers: { ...CORS_HEADERS, 'Content-Type': 'text/plain' },
    });
  },
};
