const BASE_URL = "https://api.hlowb.com";
const CHANNEL = "IndiaA";
const CLIENT_TYPE = "1";
const LANG = "en-US";
const PACKAGE_NAME = "com.external.castle";
const APK_SIGN_KEY = "ED0955EB04E67A1D9F3305B95454FED485261475";
const SUFFIX = "T!BgJB";
const LANG_PRIORITY = ["hi", "en", "ost", "ta", "te", "ml", "kn", "bn", "mr", "pa", "es", "ja", "ko"];
const TMDB_API_KEY = process.env.TMDB_API_KEY || "84120436235fe71398e95a662f44db8b";

// In-memory Edge cache
let cachedKey = null;
const streamCache = new Map();
const CACHE_TTL_HIT = 2 * 3600 * 1000; // 2 hours
const CACHE_TTL_MISS = 30 * 1000; // 30 seconds

const STOP_WORDS = new Set(["the", "a", "an", "and", "of", "in", "to", "for", "on", "with", "at", "by", "from", "is", "it", "as"]);

function extractYear(candidate) {
  if (candidate.publishTime) {
    const d = new Date(Number(candidate.publishTime));
    const y = d.getFullYear();
    if (!isNaN(y) && y > 1900 && y < 2100) return y;
  }
  const raw = String(candidate.releaseDate || candidate.year || candidate.firstAirDate || candidate.release_date || "");
  const m = raw.match(/\b(19\d\d|20\d\d)\b/);
  return m ? Number(m[1]) : null;
}

function scoreCandidate(candidate, title, year, type) {
  const cTitle = (candidate.title || candidate.name || candidate.enTitle || "").trim();
  const normC = cTitle.toLowerCase().replace(/&/g, "and").replace(/['’]/g, "").replace(/[^a-z0-9]/g, "");
  const normQ = (title || "").toLowerCase().replace(/&/g, "and").replace(/['’]/g, "").replace(/[^a-z0-9]/g, "");

  if (!normC || !normQ) return -999;

  // 1. Media Type Check: Movie (2) vs TV Series (1)
  const expectedType = type === "tv" ? 1 : 2;
  if (candidate.movieType && candidate.movieType !== expectedType) {
    return -999;
  }

  // 2. Year Check
  const cYear = extractYear(candidate);
  const qYear = Number(year);
  if (qYear && cYear) {
    const diff = Math.abs(cYear - qYear);
    if (type === "tv") {
      // For TV series, seasons can air across multiple years
      if (cYear < qYear - 1) return -999;
    } else {
      // For movies, release year is fixed
      if (diff >= 3) return -999;
      if (diff === 2 && normC !== normQ) return -999;
    }
  }

  // 3. Number / Sequel / Part consistency check
  const romanMap = { "part i": "part 1", "part ii": "part 2", "part iii": "part 3", "part iv": "part 4", "part v": "part 5" };
  let cleanQ = (title || "").toLowerCase().replace(/&/g, "and").replace(/['’]/g, "");
  let cleanC = cTitle.toLowerCase().replace(/&/g, "and").replace(/['’]/g, "");
  for (const [r, a] of Object.entries(romanMap)) {
    cleanQ = cleanQ.replace(new RegExp(r, "g"), a);
    cleanC = cleanC.replace(new RegExp(r, "g"), a);
  }
  const qNums = (cleanQ.match(/\b\d+\b/g) || []).join("");
  const cNums = (cleanC.match(/\b\d+\b/g) || []).join("");
  if (qNums !== cNums) {
    return -999;
  }

  // 4. Token Overlap & Recall
  const qTokens = cleanQ.replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  const cTokens = cleanC.replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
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

function safeJsonParse(jsonStr) {
  const safeStr = jsonStr.replace(/:\s*(-?\d{15,})/g, ':"$1"');
  return JSON.parse(safeStr);
}

async function getSecurityKey() {
  if (cachedKey && Date.now() < cachedKey.expiresAt) {
    return cachedKey;
  }
  const url = `${BASE_URL}/v0.1/system/getSecurityKey/1?channel=${CHANNEL}&clientType=${CLIENT_TYPE}&lang=${LANG}`;
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 13)" },
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error(`Castle security key HTTP ${res.status}`);
  const json = await res.json();
  const b64Key = json?.data;
  if (!b64Key) throw new Error("No security key in response");

  const rawKeyBytes = Uint8Array.from(atob(b64Key), (c) => c.charCodeAt(0));
  const suffixBytes = new TextEncoder().encode(SUFFIX);
  const fullKey = new Uint8Array(16);
  fullKey.set(rawKeyBytes.subarray(0, 16));
  fullKey.set(suffixBytes.subarray(0, 16 - rawKeyBytes.length), rawKeyBytes.length);

  const cryptoKey = await crypto.subtle.importKey("raw", fullKey, { name: "AES-CBC" }, false, ["decrypt"]);
  cachedKey = { cryptoKey, fullKey, expiresAt: Date.now() + 6 * 3600 * 1000 };
  return cachedKey;
}

async function decrypt(cryptoKey, iv, encText) {
  const cipherBytes = Uint8Array.from(atob(encText.trim()), (c) => c.charCodeAt(0));
  const decryptedBuf = await crypto.subtle.decrypt({ name: "AES-CBC", iv: iv }, cryptoKey, cipherBytes);
  return safeJsonParse(new TextDecoder().decode(decryptedBuf));
}

const DEFAULT_WORKER_URLS = [
  "https://stream-proxy-4.4movie567890.workers.dev",
  "https://stream-proxy-2.bharatbansal583.workers.dev",
  "https://steep-hill-8c96.bharatbansal584.workers.dev",
  "https://streak-stream-proxy.bharat93065.workers.dev",
];

function getWorkerUrls() {
  const raw = process.env.WORKER_STREAM_PROXY_URL || process.env.WORKER_STREAM_PROXY_URLS || "";
  const parsed = raw
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  return parsed.length > 0 ? parsed : DEFAULT_WORKER_URLS;
}

function pickWorkerUrl(urls, offset = 0) {
  const list = urls && urls.length ? urls : DEFAULT_WORKER_URLS;
  const idx = (Math.floor(Math.random() * list.length) + offset) % list.length;
  return list[idx];
}

export async function getCastleStreams({ tmdbId, type = "movie", season = 1, episode = 1, title = null, year = null }) {
  const cacheKey = `${type}:${tmdbId || title}:${season}:${episode}`;
  const cached = streamCache.get(cacheKey);
  if (cached && Date.now() - cached.at < (cached.streams.length ? CACHE_TTL_HIT : CACHE_TTL_MISS)) {
    return cached.streams;
  }

  // 1. External Worker stream proxy (supports multiple worker accounts for load balancing and failover)
  const workerUrls = getWorkerUrls();
  const workerKey = process.env.WORKER_API_KEY || "streak_stream_secret_2026";
  if (workerUrls.length > 0) {
    const p = new URLSearchParams({
      tmdb: String(tmdbId || ""),
      type,
      season: String(season),
      episode: String(episode),
    });
    if (title) p.set("title", title);
    if (year) p.set("year", String(year));
    if (workerKey) p.set("key", workerKey);

    // Try workers in randomized order for 50/50 load balancing, with automatic failover
    const shuffled = [...workerUrls].sort(() => Math.random() - 0.5);
    for (const wUrl of shuffled) {
      try {
        const wRes = await fetch(`${wUrl}/castle?${p.toString()}`, {
          headers: workerKey ? { "X-API-Key": workerKey } : {},
          signal: AbortSignal.timeout(6000),
        });
        if (wRes.ok) {
          const wJson = await wRes.json();
          if (wJson?.ok && Array.isArray(wJson.streams) && wJson.streams.length > 0) {
            const normalizedStreams = wJson.streams.map((s, idx) => {
              const lang = s.language || "und";
              const audioIdx = typeof s.audioIndex === "number" ? s.audioIndex : idx;
              let u = s.url || "";
              if (u && !u.includes("audio=")) {
                u += (u.includes("?") ? "&" : "?") + `audio=${encodeURIComponent(lang)}&audioIndex=${audioIdx}`;
              }
              return {
                ...s,
                id: s.id || `${tmdbId || title}_${lang}_${audioIdx}`,
                audioIndex: audioIdx,
                url: u,
              };
            });
            streamCache.set(cacheKey, { at: Date.now(), streams: normalizedStreams });
            return normalizedStreams;
          }
          if (wJson && (wJson.ok === false || (Array.isArray(wJson.streams) && wJson.streams.length === 0))) {
            streamCache.set(cacheKey, { at: Date.now(), streams: [] });
            return [];
          }
        }
      } catch {}
    }
  }

  // 2. Fetch TMDB details if title or year are missing
  let resolvedTitle = title;
  let resolvedYear = year;
  if ((!resolvedTitle || !resolvedYear) && tmdbId) {
    try {
      const tmdbUrl = `https://api.themoviedb.org/3/${type}/${tmdbId}?api_key=${TMDB_API_KEY}`;
      const tmdbRes = await fetch(tmdbUrl, { signal: AbortSignal.timeout(4000) });
      if (tmdbRes.ok) {
        const data = await tmdbRes.json();
        resolvedTitle = resolvedTitle || data.title || data.name || data.original_title || data.original_name;
        const d = data.release_date || data.first_air_date;
        if (d && !resolvedYear) resolvedYear = d.slice(0, 4);
      }
    } catch {}
  }

  if (!resolvedTitle) {
    return [];
  }

  try {
    const { cryptoKey, fullKey } = await getSecurityKey();
    const cleanTitle = resolvedTitle.replace(/[:\-&_]/g, " ").replace(/\s+/g, " ").trim();
    const query = cleanTitle || resolvedTitle;
    const searchUrl = `${BASE_URL}/film-api/v1.1.0/movie/searchByKeyword?channel=${CHANNEL}&clientType=${CLIENT_TYPE}&keyword=${encodeURIComponent(query)}&lang=${LANG}&mode=1&packageName=${PACKAGE_NAME}&page=1&size=30`;
    let searchRes = await fetch(searchUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 13)", packageName: PACKAGE_NAME },
      signal: AbortSignal.timeout(5000),
    });
    if (!searchRes.ok) {
      streamCache.set(cacheKey, { at: Date.now(), streams: [] });
      return [];
    }

    let searchData = await decrypt(cryptoKey, fullKey, await searchRes.text());
    let rows = searchData?.data?.rows || [];

    if (!rows.length) {
      const altQuery = resolvedYear ? `${cleanTitle} ${resolvedYear}` : resolvedTitle;
      const retryUrl = `${BASE_URL}/film-api/v1.1.0/movie/searchByKeyword?channel=${CHANNEL}&clientType=${CLIENT_TYPE}&keyword=${encodeURIComponent(altQuery)}&lang=${LANG}&mode=1&packageName=${PACKAGE_NAME}&page=1&size=30`;
      const retryRes = await fetch(retryUrl, {
        headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 13)", packageName: PACKAGE_NAME },
        signal: AbortSignal.timeout(5000),
      });
      if (retryRes.ok) {
        searchData = await decrypt(cryptoKey, fullKey, await retryRes.text());
        rows = searchData?.data?.rows || [];
      }
    }

    if (!rows.length) {
      streamCache.set(cacheKey, { at: Date.now(), streams: [] });
      return [];
    }

    rows.sort((a, b) => scoreCandidate(b, resolvedTitle, resolvedYear, type) - scoreCandidate(a, resolvedTitle, resolvedYear, type));
    const matched = rows[0];
    const bestScore = matched ? scoreCandidate(matched, resolvedTitle, resolvedYear, type) : -999;

    if (!matched || bestScore < 150) {
      streamCache.set(cacheKey, { at: Date.now(), streams: [] });
      return [];
    }

    const movieId = String(matched.id || matched.redirectIdStr);
    const detailUrl = `${BASE_URL}/film-api/v1.9.9/movie?channel=${CHANNEL}&clientType=${CLIENT_TYPE}&lang=${LANG}&movieId=${movieId}&packageName=${PACKAGE_NAME}`;
    const detailRes = await fetch(detailUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 13)", packageName: PACKAGE_NAME },
      signal: AbortSignal.timeout(6000),
    });
    if (!detailRes.ok) {
      streamCache.set(cacheKey, { at: Date.now(), streams: [] });
      return [];
    }

    const detailData = await decrypt(cryptoKey, fullKey, await detailRes.text());
    let targetMovieId = movieId;
    let targetEpisode = null;

    if (type === "tv") {
      const seasons = detailData?.data?.seasons || [];
      const matchedSeason = seasons.find((s) => Number(s.number || s.season) === Number(season));
      if (seasons.length > 0 && !matchedSeason) {
        streamCache.set(cacheKey, { at: Date.now(), streams: [] });
        return [];
      }

      let seasonDetails = detailData?.data;
      if (matchedSeason) {
        const seasonMovieId = matchedSeason.movieId || matchedSeason.id;
        if (seasonMovieId && String(seasonMovieId) !== movieId) {
          targetMovieId = String(seasonMovieId);
          const sRes = await fetch(
            `${BASE_URL}/film-api/v1.9.9/movie?channel=${CHANNEL}&clientType=${CLIENT_TYPE}&lang=${LANG}&movieId=${targetMovieId}&packageName=${PACKAGE_NAME}`,
            {
              headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 13)", packageName: PACKAGE_NAME },
              signal: AbortSignal.timeout(6000),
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

    if (!targetEpisode) {
      streamCache.set(cacheKey, { at: Date.now(), streams: [] });
      return [];
    }

    const episodeId = String(targetEpisode.id);
    const rawTracks = targetEpisode.tracks || [];

    const subtitles = (targetEpisode.subtitles || []).map((sub) => ({
      lang: sub.abbreviate || "en",
      label: sub.title || sub.languageName || "English",
      url: `/api/hls-proxy?url=${encodeURIComponent(sub.url)}`,
    }));

    const deduplicatedTracks = [];
    const seenLangs = new Set();
    for (const track of rawTracks) {
      const langKey = (track.abbreviate || track.languageName || "und").toLowerCase();
      if (!seenLangs.has(langKey)) {
        seenLangs.add(langKey);
        deduplicatedTracks.push(track);
      }
    }

    deduplicatedTracks.sort((a, b) => {
      const codeA = (a.abbreviate || "").toLowerCase();
      const codeB = (b.abbreviate || "").toLowerCase();
      const idxA = LANG_PRIORITY.indexOf(codeA);
      const idxB = LANG_PRIORITY.indexOf(codeB);
      return (idxA === -1 ? 999 : idxA) - (idxB === -1 ? 999 : idxB);
    });

    const selectedTracks = deduplicatedTracks.slice(0, 6);
    const streams = [];

    const fetchTrack = async (track, idx) => {
      const langName = track.languageName || "Original";
      const langCode = track.abbreviate || "und";
      const payload = {
        mode: "1",
        appMarket: "GuanWang",
        clientType: CLIENT_TYPE,
        woolUser: "false",
        apkSignKey: APK_SIGN_KEY,
        androidVersion: "13",
        movieId: targetMovieId,
        episodeId,
        languageId: String(track.languageId),
        resolution: "2",
      };

      try {
        const vRes = await fetch(
          `${BASE_URL}/film-api/v2.0.1/movie/getVideo2?clientType=${CLIENT_TYPE}&packageName=${PACKAGE_NAME}&channel=${CHANNEL}&lang=${LANG}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json", "User-Agent": "Mozilla/5.0 (Linux; Android 13)" },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(6000),
          }
        );
        if (!vRes.ok) return null;
        let vEnc = await vRes.text();
        let vJson = await decrypt(cryptoKey, fullKey, vEnc);
        let videoUrl = vJson?.data?.videoUrl;
        if (!videoUrl) {
          payload.resolution = "1";
          const rRes = await fetch(
            `${BASE_URL}/film-api/v2.0.1/movie/getVideo2?clientType=${CLIENT_TYPE}&packageName=${PACKAGE_NAME}&channel=${CHANNEL}&lang=${LANG}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json", "User-Agent": "Mozilla/5.0 (Linux; Android 13)" },
              body: JSON.stringify(payload),
              signal: AbortSignal.timeout(4000),
            }
          );
          if (rRes.ok) {
            vJson = await decrypt(cryptoKey, fullKey, await rRes.text());
            videoUrl = vJson?.data?.videoUrl;
          }
        }
        if (!videoUrl || videoUrl.includes("preview") || videoUrl.includes("_preview_")) return null;
        const resMatch = videoUrl.match(/\/(\d{3,4})\/index/);
        const quality = resMatch ? `${resMatch[1]}p` : "720p";

        const audioIdx = typeof track.index === "number" ? track.index : idx;
        const displayLangName = (langCode === "ost" && langName === "OST") ? "Original (OST)" : langName;
        const audioParam = `&audio=${encodeURIComponent(langCode)}&audioIndex=${audioIdx}`;
        const chosenWorker = pickWorkerUrl(workerUrls, idx);
        const proxiedUrl = chosenWorker
          ? `${chosenWorker}/hls-proxy?url=${encodeURIComponent(videoUrl)}${audioParam}`
          : `/api/hls-proxy?url=${encodeURIComponent(videoUrl)}${audioParam}`;

        return {
          id: `${targetMovieId}_${langCode}_${audioIdx}`,
          name: `Castle [${displayLangName}] · ${quality}`,
          matchedTitle: matched?.title,
          language: langCode,
          languageName: displayLangName,
          audioIndex: audioIdx,
          languageId: track.languageId,
          quality,
          url: proxiedUrl,
          rawUrl: videoUrl,
          type: "hls",
          subtitles,
        };
      } catch {
        return null;
      }
    };

    if (selectedTracks.length > 0) {
      const allResults = await Promise.all(selectedTracks.map(fetchTrack));
      for (const it of allResults) {
        if (it) streams.push(it);
      }
    }

    if (streams.length === 0) {
      const payload = {
        mode: "1",
        appMarket: "GuanWang",
        clientType: CLIENT_TYPE,
        woolUser: "false",
        apkSignKey: APK_SIGN_KEY,
        androidVersion: "13",
        movieId: targetMovieId,
        episodeId,
        resolution: "2",
      };
      try {
        const vRes = await fetch(
          `${BASE_URL}/film-api/v2.0.1/movie/getVideo2?clientType=${CLIENT_TYPE}&packageName=${PACKAGE_NAME}&channel=${CHANNEL}&lang=${LANG}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json", "User-Agent": "Mozilla/5.0 (Linux; Android 13)" },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(6000),
          }
        );
        if (vRes.ok) {
          const vEnc = await vRes.text();
          const vJson = await decrypt(cryptoKey, fullKey, vEnc);
          const videoUrl = vJson?.data?.videoUrl;
          if (videoUrl && !videoUrl.includes("preview") && !videoUrl.includes("_preview_")) {
            const resMatch = videoUrl.match(/\/(\d{3,4})\/index/);
            const quality = resMatch ? `${resMatch[1]}p` : "720p";
            const chosenWorker = pickWorkerUrl(workerUrls);
            const proxiedUrl = chosenWorker
              ? `${chosenWorker}/hls-proxy?url=${encodeURIComponent(videoUrl)}`
              : `/api/hls-proxy?url=${encodeURIComponent(videoUrl)}`;

            streams.push({
              id: `${targetMovieId}_shared`,
              name: `Castle [Shared] · ${quality}`,
              matchedTitle: matched?.title,
              language: "und",
              languageName: "Shared",
              quality,
              url: proxiedUrl,
              rawUrl: videoUrl,
              type: "hls",
              subtitles,
            });
          }
        }
      } catch {}
    }

    streamCache.set(cacheKey, { at: Date.now(), streams });
    return streams;
  } catch {
    return [];
  }
}
