export const runtime = "edge";
export const dynamic = "force-dynamic";

const BASE_URL = "https://api.hlowb.com";
const CHANNEL = "IndiaA";
const CLIENT_TYPE = "1";
const LANG = "en-US";
const PACKAGE_NAME = "com.external.castle";
const APK_SIGN_KEY = "ED0955EB04E67A1D9F3305B95454FED485261475";
const SUFFIX = "T!BgJB";
const LANG_PRIORITY = ["hi", "en", "ta", "te", "ml", "kn", "bn", "mr", "pa", "es", "ja", "ko"];
const TMDB_API_KEY = "84120436235fe71398e95a662f44db8b";

// In-memory Edge cache
let cachedKey = null;
const streamCache = new Map();
const CACHE_TTL_HIT = 2 * 3600 * 1000; // 2 hours (Castle signed auth_key expires in ~3 hours)
const CACHE_TTL_MISS = 30 * 1000; // 30 seconds

const STOP_WORDS = new Set(["the", "a", "an", "and", "of", "in", "to", "for", "on", "with", "at", "by", "from", "is", "it", "as"]);

function scoreCandidate(candidate, title, year, type) {
  const cTitle = (candidate.title || candidate.name || candidate.enTitle || "").trim();
  const normC = cTitle.toLowerCase().replace(/[^a-z0-9]/g, "");
  const normQ = title.toLowerCase().replace(/[^a-z0-9]/g, "");

  if (!normC || !normQ) return -999;
  if (normC === normQ) return 1000;

  // Number / sequel consistency check: avoid matching Sequel when Original is searched, or vice versa
  const qNums = (title.match(/\b\d+\b/g) || []).join("");
  const cNums = (cTitle.match(/\b\d+\b/g) || []).join("");
  if (qNums && cNums && qNums !== cNums) {
    return -999;
  }
  if ((qNums && !cNums) || (!qNums && cNums)) {
    return -999;
  }

  // Token overlap check
  const qTokens = title.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  const cTokens = cTitle.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  const cSet = new Set(cTokens);

  const sigQTokens = qTokens.filter((t) => !STOP_WORDS.has(t));
  const tokensToCheck = sigQTokens.length > 0 ? sigQTokens : qTokens;

  let matchedTokens = 0;
  for (const t of tokensToCheck) {
    if (cSet.has(t)) matchedTokens++;
  }
  const tokenRecall = tokensToCheck.length ? matchedTokens / tokensToCheck.length : 0;

  // Reject if fewer than 60% of significant words match and neither string contains the other
  if (tokenRecall < 0.6 && !normC.includes(normQ) && !normQ.includes(normC)) {
    return -999;
  }

  let score = 0;
  const expectedType = type === "tv" ? 1 : 2;
  if (candidate.movieType === expectedType) score += 60;
  else if (candidate.movieType) score -= 60;

  // Year check: 1-year tolerance for festival/theatrical premiere discrepancies
  const cYearStr = String(candidate.releaseDate || candidate.year || candidate.firstAirDate || "").slice(0, 4);
  const cYear = Number(cYearStr);
  const qYear = Number(year);
  if (qYear && cYear) {
    const diff = Math.abs(cYear - qYear);
    if (diff === 0) score += 50;
    else if (diff === 1) score += 30;
    else score -= 80;
  }

  score += Math.round(tokenRecall * 100);

  if (normC.startsWith(normQ) || normQ.startsWith(normC)) score += 30;

  return score;
}

function safeJsonParse(jsonStr) {
  // Preserve 64-bit snowflake integer precision without rounding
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

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const tmdbId = searchParams.get("tmdb") || searchParams.get("id");
  const type = searchParams.get("type") === "tv" ? "tv" : "movie";
  let title = searchParams.get("title");
  let year = searchParams.get("year");
  const season = Number(searchParams.get("season")) || 1;
  const episode = Number(searchParams.get("episode")) || 1;

  const cacheKey = `${type}:${tmdbId || title}:${season}:${episode}`;
  const cached = streamCache.get(cacheKey);
  if (cached && Date.now() - cached.at < (cached.streams.length ? CACHE_TTL_HIT : CACHE_TTL_MISS)) {
    return Response.json(
      { ok: true, streams: cached.streams },
      {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": cached.streams.length
            ? "public, max-age=900, s-maxage=7200, stale-while-revalidate=1800"
            : "no-store",
        },
      }
    );
  }

  // 1. If an external worker is configured, try querying it first
  const workerUrl = (process.env.WORKER_STREAM_PROXY_URL || "").replace(/\/+$/, "");
  const workerKey = process.env.WORKER_API_KEY || "";
  if (workerUrl) {
    try {
      const p = new URLSearchParams({
        tmdb: String(tmdbId || ""),
        type,
        season: String(season),
        episode: String(episode),
      });
      if (title) p.set("title", title);
      if (year) p.set("year", String(year));

      const wRes = await fetch(`${workerUrl}/castle?${p.toString()}`, {
        headers: workerKey ? { "X-API-Key": workerKey } : {},
        signal: AbortSignal.timeout(6000),
      });
      if (wRes.ok) {
        const wJson = await wRes.json();
        if (wJson?.ok && Array.isArray(wJson.streams) && wJson.streams.length > 0) {
          streamCache.set(cacheKey, { at: Date.now(), streams: wJson.streams });
          return Response.json(wJson, {
            headers: {
              "Access-Control-Allow-Origin": "*",
              "Cache-Control": "public, max-age=3600, s-maxage=21600, stale-while-revalidate=86400",
            },
          });
        }
      }
    } catch {}
  }

  // 2. Fetch TMDB details if title or year are missing
  if ((!title || !year) && tmdbId) {
    try {
      const tmdbUrl = `https://api.themoviedb.org/3/${type}/${tmdbId}?api_key=${TMDB_API_KEY}`;
      const tmdbRes = await fetch(tmdbUrl, { signal: AbortSignal.timeout(4000) });
      if (tmdbRes.ok) {
        const data = await tmdbRes.json();
        title = title || data.title || data.name || data.original_title || data.original_name;
        const d = data.release_date || data.first_air_date;
        if (d && !year) year = d.slice(0, 4);
      }
    } catch {}
  }

  if (!title) {
    return Response.json({ ok: false, error: "Missing title or tmdbId" }, { status: 400 });
  }

  try {
    const { cryptoKey, fullKey } = await getSecurityKey();
    const cleanTitle = title.replace(/[:\-&_]/g, " ").replace(/\s+/g, " ").trim();
    const query = cleanTitle || title;
    const searchUrl = `${BASE_URL}/film-api/v1.1.0/movie/searchByKeyword?channel=${CHANNEL}&clientType=${CLIENT_TYPE}&keyword=${encodeURIComponent(query)}&lang=${LANG}&mode=1&packageName=${PACKAGE_NAME}&page=1&size=30`;
    let searchRes = await fetch(searchUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 13)", packageName: PACKAGE_NAME },
      signal: AbortSignal.timeout(5000),
    });
    if (!searchRes.ok) {
      streamCache.set(cacheKey, { at: Date.now(), streams: [] });
      return Response.json({ ok: false, streams: [] });
    }

    let searchData = await decrypt(cryptoKey, fullKey, await searchRes.text());
    let rows = searchData?.data?.rows || [];

    // Fallback: If clean title returned 0 results, retry with original title or title+year
    if (!rows.length) {
      const altQuery = year ? `${cleanTitle} ${year}` : title;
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
      return Response.json({ ok: false, streams: [] });
    }

    // Rank candidates using scoreCandidate to find the most accurate match
    rows.sort((a, b) => scoreCandidate(b, title, year, type) - scoreCandidate(a, title, year, type));
    const matched = rows[0];
    const bestScore = scoreCandidate(matched, title, year, type);

    // If best match score is too low, avoid picking a completely unrelated title
    if (bestScore < 75) {
      streamCache.set(cacheKey, { at: Date.now(), streams: [] });
      return Response.json({ ok: false, streams: [] });
    }

    const movieId = String(matched.id || matched.redirectIdStr);
    const detailUrl = `${BASE_URL}/film-api/v1.9.9/movie?channel=${CHANNEL}&clientType=${CLIENT_TYPE}&lang=${LANG}&movieId=${movieId}&packageName=${PACKAGE_NAME}`;
    const detailRes = await fetch(detailUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 13)", packageName: PACKAGE_NAME },
      signal: AbortSignal.timeout(6000),
    });
    if (!detailRes.ok) {
      streamCache.set(cacheKey, { at: Date.now(), streams: [] });
      return Response.json({ ok: false, streams: [] });
    }

    const detailData = await decrypt(cryptoKey, fullKey, await detailRes.text());
    let targetMovieId = movieId;
    let targetEpisode = null;

    if (type === "tv") {
      const seasons = detailData?.data?.seasons || [];
      const matchedSeason = seasons.find((s) => Number(s.number || s.season) === Number(season));
      // Strict season match: if seasons exist and requested season is missing, do not fall back to season 1
      if (seasons.length > 0 && !matchedSeason) {
        streamCache.set(cacheKey, { at: Date.now(), streams: [] });
        return Response.json({ ok: false, streams: [] });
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
      // Strict episode match: must match requested episode number exactly
      targetEpisode = episodes.find((ep) => Number(ep.number) === Number(episode));
    } else {
      targetEpisode = detailData?.data?.episodes?.[0];
    }

    if (!targetEpisode) {
      streamCache.set(cacheKey, { at: Date.now(), streams: [] });
      return Response.json({ ok: false, streams: [] });
    }

    const episodeId = String(targetEpisode.id);
    const rawTracks = targetEpisode.tracks || [];

    // Proxy subtitles through /api/hls-proxy so they have CORS headers and Edge cache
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

        const audioParam = langCode ? `&audio=${encodeURIComponent(langCode)}` : "";
        const proxiedUrl = workerUrl
          ? `${workerUrl}/hls-proxy?url=${encodeURIComponent(videoUrl)}${audioParam}`
          : `/api/hls-proxy?url=${encodeURIComponent(videoUrl)}${audioParam}`;

        return {
          id: `${targetMovieId}_${langCode}`,
          name: `Castle [${langName}] · ${quality}`,
          language: langCode,
          languageName: langName,
          audioIndex: typeof track.index === "number" ? track.index : idx,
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

    // Shared default fallback track if no audio-specific tracks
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
            const proxiedUrl = workerUrl
              ? `${workerUrl}/hls-proxy?url=${encodeURIComponent(videoUrl)}`
              : `/api/hls-proxy?url=${encodeURIComponent(videoUrl)}`;

            streams.push({
              name: `Castle [Shared] · ${quality}`,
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

    return Response.json(
      { ok: true, streams },
      {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": streams.length
            ? "public, max-age=900, s-maxage=7200, stale-while-revalidate=1800"
            : "no-store",
        },
      }
    );
  } catch (err) {
    return Response.json({ ok: false, error: err?.message || "Internal error" }, { status: 500 });
  }
}
