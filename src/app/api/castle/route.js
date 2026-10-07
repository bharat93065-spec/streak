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
    const query = year ? `${title} ${year}` : title;
    const searchUrl = `${BASE_URL}/film-api/v1.1.0/movie/searchByKeyword?channel=${CHANNEL}&clientType=${CLIENT_TYPE}&keyword=${encodeURIComponent(query)}&lang=${LANG}&mode=1&packageName=${PACKAGE_NAME}&page=1&size=30`;
    let searchRes = await fetch(searchUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 13)", packageName: PACKAGE_NAME },
      signal: AbortSignal.timeout(6000),
    });
    if (!searchRes.ok) {
      streamCache.set(cacheKey, { at: Date.now(), streams: [] });
      return Response.json({ ok: false, streams: [] });
    }

    let searchData = await decrypt(cryptoKey, fullKey, await searchRes.text());
    let rows = searchData?.data?.rows || [];

    // Fallback: If search with year returned 0 results, retry with clean title
    if (!rows.length && year) {
      const retryUrl = `${BASE_URL}/film-api/v1.1.0/movie/searchByKeyword?channel=${CHANNEL}&clientType=${CLIENT_TYPE}&keyword=${encodeURIComponent(title)}&lang=${LANG}&mode=1&packageName=${PACKAGE_NAME}&page=1&size=30`;
      const retryRes = await fetch(retryUrl, {
        headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 13)", packageName: PACKAGE_NAME },
        signal: AbortSignal.timeout(6000),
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

    const normTitle = title.toLowerCase().replace(/[^a-z0-9]/g, "");
    const expectedType = type === "tv" ? 1 : 2;
    const typeMatched = rows.filter((r) => r.movieType === expectedType);
    const pool = typeMatched.length > 0 ? typeMatched : rows;

    const exact = pool.find((r) => {
      const rTitle = (r.title || r.name || r.enTitle || "").toLowerCase().replace(/[^a-z0-9]/g, "");
      return rTitle === normTitle;
    });

    let matched = exact || pool.find((r) => {
      const rTitle = (r.title || r.name || r.enTitle || "").toLowerCase().replace(/[^a-z0-9]/g, "");
      return rTitle.includes(normTitle) || normTitle.includes(rTitle);
    }) || pool[0] || rows[0];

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
      const matchedSeason = seasons.find((s) => Number(s.number || s.season) === Number(season)) || seasons[0];
      let seasonDetails = detailData?.data;

      const seasonMovieId = matchedSeason?.movieId || matchedSeason?.id;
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

      const episodes = seasonDetails?.episodes || [];
      targetEpisode = episodes.find((ep) => Number(ep.number) === Number(episode)) || episodes[Number(episode) - 1] || episodes[0];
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

    const fetchTrack = async (track) => {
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

        const proxiedUrl = workerUrl
          ? `${workerUrl}/hls-proxy?url=${encodeURIComponent(videoUrl)}`
          : `/api/hls-proxy?url=${encodeURIComponent(videoUrl)}`;

        return {
          name: `Castle [${langName}] · ${quality}`,
          language: langCode,
          languageName: langName,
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
