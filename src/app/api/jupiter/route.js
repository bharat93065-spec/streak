export const runtime = "edge";
export const dynamic = "force-dynamic";

import { normalizeCaptions } from "@/lib/jupiter";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

// In-memory cache with 30-minute TTL
const streamCache = new Map();
const MAX_STREAM_CACHE = 500;
const CACHE_TTL_HIT = 30 * 60 * 1000; // 30 minutes

function setStreamCache(key, value) {
  if (streamCache.size >= MAX_STREAM_CACHE && !streamCache.has(key)) {
    const oldest = streamCache.keys().next().value;
    if (oldest !== undefined) streamCache.delete(oldest);
  }
  streamCache.set(key, value);
}

// OneTouchTV / Loklok AES Credentials
const ONETOUCH_KEY = new TextEncoder().encode("im72charPasswordofdInitVectorStm");
const ONETOUCH_IV = new TextEncoder().encode("im72charPassword");

async function decryptOneTouch(encoded) {
  try {
    let s = encoded.replace(/-_\./g, "/").replace(/@/g, "+").replace(/\s+/g, "");
    const pad = s.length % 4;
    if (pad !== 0) s += "=".repeat(4 - pad);
    const binary = atob(s);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

    const key = await crypto.subtle.importKey("raw", ONETOUCH_KEY, { name: "AES-CBC" }, false, ["decrypt"]);
    const decrypted = await crypto.subtle.decrypt({ name: "AES-CBC", iv: ONETOUCH_IV }, key, bytes);
    return JSON.parse(new TextDecoder().decode(decrypted));
  } catch {
    return null;
  }
}

function matchOneTouchItem(items, title, type, season = 1, year = null) {
  if (!items || !items.length) return null;
  const cleanTitle = (title || "").toLowerCase().replace(/[:!?\-]/g, " ").replace(/\s+/g, " ").trim();
  const qTokens = cleanTitle.split(/\s+/).filter(Boolean);

  const scored = items.map((item) => {
    const itTitle = (item.title || "").toLowerCase();
    let score = 0;

    let matchedTokens = 0;
    for (const token of qTokens) {
      const reg = new RegExp(`(^|[^a-z0-9])${token}([^a-z0-9]|$)`, "i");
      if (reg.test(itTitle)) {
        matchedTokens++;
      }
    }

    if (qTokens.length > 0 && matchedTokens < qTokens.length) {
      return { item, score: -1 };
    }

    score += matchedTokens * 10;

    if (type === "tv") {
      const sNum = parseInt(season, 10);
      const hasExactSeason =
        new RegExp(`(^|[^a-z0-9])(season\\s*${sNum}|s0?${sNum})([^a-z0-9]|$)`, "i").test(itTitle);
      const hasOtherSeason =
        new RegExp(`(^|[^a-z0-9])(season\\s*(?!${sNum}\\b)\\d+|s0?(?!${sNum}\\b)\\d+)([^a-z0-9]|$)`, "i").test(itTitle);

      if (hasExactSeason) {
        score += 50;
      } else if (hasOtherSeason) {
        score -= 100;
      } else if (sNum === 1) {
        score += 15;
      } else {
        score -= 50;
      }
    } else {
      const normQ = cleanTitle.replace(/[^a-z0-9]/g, "");
      const normIt = itTitle.replace(/\s*\(\d{4}\)/, "").replace(/[^a-z0-9]/g, "");
      if (normIt !== normQ) {
        const exactWordMatch = new RegExp(`(^|[^a-z0-9])${cleanTitle}([^a-z0-9]|$)`, "i").test(itTitle);
        if (!exactWordMatch) {
          return { item, score: -1 };
        }
      }
    }

    if (year && itTitle.includes(String(year))) {
      score += 20;
    }

    return { item, score };
  });

  const valid = scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score);
  return valid[0]?.item || null;
}

async function resolveOneTouchStreams({ tmdbId, title, year, type, season = 1, episode = 1 }) {
  if (!title) return null;
  const cleanTitle = title.replace(/[:!?\-]/g, " ").replace(/\s+/g, " ").trim();
  const queries = [];
  if (type === "tv") {
    queries.push(`${cleanTitle} Season ${season}`);
    queries.push(`${title} Season ${season}`);
    queries.push(`${cleanTitle}`);
  } else {
    queries.push(cleanTitle);
    if (year) queries.push(`${cleanTitle} ${year}`);
  }

  for (const q of queries) {
    try {
      const sRes = await fetch(`https://api3.devcorp.me/vod/search?keyword=${encodeURIComponent(q)}`, {
        headers: { "User-Agent": UA, Referer: "https://onetouchtv.xyz/" },
        signal: AbortSignal.timeout(4500),
      });
      if (!sRes.ok) continue;
      const sData = await decryptOneTouch(await sRes.text());
      const items = sData?.result || [];
      if (!items.length) continue;

      const matchedItem = matchOneTouchItem(items, title, type, season, year);
      if (!matchedItem) continue;

      const dRes = await fetch(`https://api3.devcorp.me/vod/${matchedItem.id}/detail`, {
        headers: { "User-Agent": UA, Referer: "https://onetouchtv.xyz/" },
        signal: AbortSignal.timeout(4500),
      });
      if (!dRes.ok) continue;
      const dData = await decryptOneTouch(await dRes.text());
      const episodes = dData?.result?.episodes || [];
      if (!episodes.length) continue;

      const epNum = parseInt(episode, 10);
      const targetEp =
        type === "tv"
          ? episodes.find((e) => parseInt(e.episode, 10) === epNum) ||
            episodes.find((e) => e.playId && parseInt(e.playId, 10) === epNum) ||
            episodes[episodes.length - epNum] ||
            episodes[0]
          : episodes[0];

      if (!targetEp) continue;

      const epRes = await fetch(`https://api3.devcorp.me/vod/${matchedItem.id}/episode/${targetEp.playId}`, {
        headers: { "User-Agent": UA, Referer: "https://onetouchtv.xyz/" },
        signal: AbortSignal.timeout(4500),
      });
      if (!epRes.ok) continue;
      const epData = await decryptOneTouch(await epRes.text());
      const rawSources = epData?.result?.sources || [];
      const track = epData?.result?.track || [];
      if (!rawSources.length) continue;

      const subtitles = (track || [])
        .filter((t) => t?.file)
        .map((t, idx) => {
          let subUrl = t.file;
          const rawName = t.name || t.code || "English";
          let langCode = (t.code || "").toLowerCase();
          if (!langCode || langCode === "und") {
            if (/eng/i.test(rawName)) langCode = "en";
            else if (/spa/i.test(rawName)) langCode = "es";
            else if (/fre/i.test(rawName)) langCode = "fr";
            else if (/hin/i.test(rawName)) langCode = "hi";
            else if (/ara/i.test(rawName)) langCode = "ar";
            else if (/ita/i.test(rawName)) langCode = "it";
            else if (/por/i.test(rawName)) langCode = "pt";
            else if (/chi|中文/i.test(rawName)) langCode = "zh";
            else if (/ind/i.test(rawName)) langCode = "id";
            else if (/tha/i.test(rawName)) langCode = "th";
            else if (/vie/i.test(rawName)) langCode = "vi";
            else if (/tur/i.test(rawName)) langCode = "tr";
            else if (/fil/i.test(rawName)) langCode = "tl";
            else if (/rus/i.test(rawName)) langCode = "ru";
            else if (/ger|deu/i.test(rawName)) langCode = "de";
            else langCode = "und";
          }
          return {
            id: `jupiter_sub_${idx}_${langCode}`,
            url: subUrl,
            language: rawName,
            lang: langCode.slice(0, 2),
            type: "vtt",
            hasCorsRestrictions: false,
          };
        });

      const streams = [];
      for (let i = 0; i < rawSources.length; i++) {
        const s = rawSources[i];
        if (!s?.url) continue;

        const rawUrl = s.url;
        const quality = s.quality === "auto" || !s.quality ? "1080p" : s.quality;
        const isHitv = rawUrl.includes("hitv") || rawUrl.includes("akm-cdn");
        const proxiedUrl = isHitv
          ? `/api/hls-proxy?url=${encodeURIComponent(rawUrl)}`
          : `/api/hls-proxy?url=${encodeURIComponent(rawUrl)}&referer=${encodeURIComponent("https://onetouchtv.xyz/")}`;

        streams.push({
          id: `jupiter_direct_${tmdbId || "stream"}_${type === "tv" ? `s${season}e${episode}` : "movie"}_${i}`,
          name: `JUPITER [${quality}] · Direct ${i + 1}`,
          server: "JUPITER",
          language: "en",
          languageName: "English",
          quality: quality === "Auto" ? "1080p" : quality,
          url: proxiedUrl,
          rawUrl: rawUrl,
          type: "hls",
          format: "hls",
          subtitles,
          audioTracks: ["English"],
        });
      }

      if (streams.length > 0) return streams;
    } catch {
      /* try next query */
    }
  }

  return null;
}

/**
 * Resolves streams via configured CinePro / OMSS Core instance if env set
 */
async function fetchCineproOmss({ tmdbId, type, season = 1, episode = 1 }) {
  const envUrl = typeof process !== "undefined" ? (process.env.CINEPRO_URL || process.env.OMSS_URL || "") : "";
  if (!envUrl) return null;

  const base = envUrl.replace(/\/+$/, "");
  const targetUrl =
    type === "tv"
      ? `${base}/v1/tv/${tmdbId}/seasons/${season}/episodes/${episode}`
      : `${base}/v1/movies/${tmdbId}`;

  try {
    const res = await fetch(targetUrl, {
      headers: { "User-Agent": UA, Accept: "application/json" },
      signal: AbortSignal.timeout(4500),
    });

    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.sources || !Array.isArray(data.sources)) return null;

    const subtitles = normalizeCaptions(data.subtitles || []);
    const streams = [];

    for (let i = 0; i < data.sources.length; i++) {
      const s = data.sources[i];
      if (!s?.url) continue;

      const rawUrl = s.url;
      const quality = s.quality || "1080p";
      const isMultiAudio = Array.isArray(s.audioTracks) && s.audioTracks.length > 1;

      streams.push({
        id: `jupiter_omss_${tmdbId}_${i}`,
        name: `JUPITER [${quality}] · ${isMultiAudio ? "Multi-Audio" : "Direct HD"}`,
        server: "JUPITER",
        language: "en",
        languageName: isMultiAudio ? "Multi-Audio" : "English",
        quality: quality === "Auto" ? "1080p" : quality,
        url: rawUrl,
        rawUrl: rawUrl,
        type: s.type === "mp4" ? "mp4" : "hls",
        format: s.type === "mp4" ? "video" : "hls",
        subtitles,
        audioTracks: (s.audioTracks || []).map((t) => t.label || t.language || "English"),
      });
    }

    return streams.length > 0 ? streams : null;
  } catch {
    return null;
  }
}

async function fetchNetmirrorStreams({ tmdbId, type, season = 1, episode = 1 }) {
  if (!tmdbId) return null;
  const isTv = type === "tv";
  const url = isTv
    ? `https://net27.cc/api/embed-tmdb/${tmdbId}?type=tv&se=${season}&ep=${episode}`
    : `https://net27.cc/api/embed-tmdb/${tmdbId}`;

  try {
    const res = await fetch(url, {
      headers: {
        Accept: "application/json, text/plain, */*",
        Referer: "https://net27.cc/",
        "User-Agent": UA,
      },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data.ok || !Array.isArray(data.streams) || data.streams.length === 0) return null;

    const subtitles = (data.captions || []).map((c, idx) => {
      let subUrl = c.url || "";
      if (subUrl.startsWith("/")) subUrl = `https://net27.cc${subUrl}`;
      return {
        id: `jupiter_sub_${idx}_${c.lang || "en"}`,
        url: subUrl,
        language: c.name || c.lang || "English",
        lang: (c.lang || "en").slice(0, 2),
        type: subUrl.endsWith(".vtt") ? "vtt" : "srt",
        hasCorsRestrictions: false,
      };
    });

    const streams = data.streams
      .filter((s) => s?.url)
      .sort((a, b) => (Number(b.resolution) || 0) - (Number(a.resolution) || 0))
      .map((s, idx) => {
        const quality = s.resolution ? `${s.resolution}p` : "1080p";
        const isHls = s.url.includes(".m3u8");
        return {
          id: `jupiter_direct_${tmdbId}_${isTv ? `s${season}e${episode}` : "movie"}_${quality}_${idx}`,
          name: `JUPITER [${quality}] · Ultra Fast Direct`,
          server: "JUPITER",
          language: "en",
          languageName: "English",
          quality,
          url: s.url,
          rawUrl: s.url,
          type: isHls ? "hls" : "mp4",
          format: isHls ? "hls" : "video",
          subtitles,
          audioTracks: ["English"],
        };
      });

    return streams.length > 0 ? streams : null;
  } catch {
    return null;
  }
}

/**
 * Scrapes VSEmbed/VidSrc stream envelope
 */
async function extractVidsrcEnvelope({ tmdbId, type, season = 1, episode = 1 }) {
  const isTv = type === "tv";
  const vsembedUrl = isTv
    ? `https://vsembed.ru/embed/tv?tmdb=${tmdbId}&season=${season}&episode=${episode}`
    : `https://vsembed.ru/embed/movie?tmdb=${tmdbId}`;

  let r1;
  try {
    r1 = await fetch(vsembedUrl, {
      headers: { "User-Agent": UA, Referer: "https://vsembed.ru/" },
      signal: AbortSignal.timeout(3500),
    });
  } catch (e) {
    return { envelope: null, error: "r1_fetch_failed: " + e.message };
  }
  if (!r1.ok) return { envelope: null, error: "r1_not_ok_" + r1.status };

  const h1 = await r1.text();
  const m1 = h1.match(/data-api=["']([^"']+)["']/);
  if (!m1) return { envelope: null, error: "m1_data_api_missing" };

  const dataApiUrl = "https://vsembed.ru" + m1[1].replace(/&amp;/g, "&");
  let r2;
  try {
    r2 = await fetch(dataApiUrl, {
      headers: { "User-Agent": UA, Referer: vsembedUrl },
      signal: AbortSignal.timeout(3500),
    });
  } catch (e) {
    return { envelope: null, error: "r2_fetch_failed: " + e.message };
  }
  if (!r2.ok) return { envelope: null, error: "r2_not_ok_" + r2.status };

  const j2 = await r2.json();
  const embedUrl = j2?.src;
  if (!embedUrl) return { envelope: null, error: "embed_url_missing" };

  let r3;
  try {
    r3 = await fetch(embedUrl, {
      headers: { "User-Agent": UA, Referer: "https://vsembed.ru/" },
      signal: AbortSignal.timeout(3500),
    });
  } catch (e) {
    return { envelope: null, error: "r3_fetch_failed: " + e.message };
  }
  if (!r3.ok) return { envelope: null, error: "r3_not_ok_" + r3.status };

  const h3 = await r3.text();
  const cfgMatch = h3.match(/window\.CFG\s*=\s*({[^}]+})/);
  if (!cfgMatch) return { envelope: null, error: "cfg_match_missing" };

  const cfg = JSON.parse(cfgMatch[1]);
  const playerUrl = new URL(cfg.playerUrl, embedUrl).href;

  let r4;
  try {
    r4 = await fetch(playerUrl, {
      headers: { "User-Agent": UA, Referer: embedUrl },
      signal: AbortSignal.timeout(3500),
    });
  } catch (e) {
    return { envelope: null, error: "r4_fetch_failed: " + e.message };
  }
  if (!r4.ok) return { envelope: null, error: "r4_not_ok_" + r4.status };

  const h4 = await r4.text();
  const confMatch = h4.match(/window\.CONFIG\s*=\s*({.*?});/s);
  if (!confMatch) return { envelope: null, error: "conf_match_missing" };

  const conf = JSON.parse(confMatch[1]);
  let apiUrl = conf.api || (conf.streamBase ? `${conf.streamBase}&season=${season}&episode=${episode}&stream_urls` : "");
  if (!apiUrl) return { envelope: null, error: "api_url_missing" };

  if (conf.apiToken) {
    apiUrl += (apiUrl.includes("?") ? "&" : "?") + "api_token=" + encodeURIComponent(conf.apiToken);
  }

  let r5;
  try {
    r5 = await fetch(apiUrl, {
      headers: { "User-Agent": UA, Referer: embedUrl },
      signal: AbortSignal.timeout(4000),
    });
  } catch (e) {
    return { envelope: null, error: "r5_fetch_failed: " + e.message };
  }
  if (!r5.ok) return { envelope: null, error: "r5_not_ok_" + r5.status };

  const j5 = await r5.json();
  if (!j5?.data) return { envelope: null, error: "j5_data_missing" };

  return {
    envelope: {
      encB64: j5.data.stream_urls,
      wasmUrl: j5.vs?.wasm_url,
      apiToken: conf.apiToken,
      playerUrl,
      embedUrl,
      subtitles: normalizeCaptions(j5.default_subs || []),
    },
    error: null,
  };
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const tmdbId = searchParams.get("tmdb") || searchParams.get("id");
    const type = searchParams.get("type") === "tv" ? "tv" : "movie";
    let title = (searchParams.get("title") || "").trim();
    let year = searchParams.get("year");
    const season = Number(searchParams.get("season")) || 1;
    const episode = Number(searchParams.get("episode")) || 1;

    if (!tmdbId && !title) {
      return Response.json({ ok: false, error: "Missing title or id" }, { status: 400 });
    }

    // 1. Resolve title & year from TMDB if missing
    const tmdbApiKey = process.env.TMDB_API_KEY;
    if ((!title || !year) && tmdbId && tmdbApiKey) {
      try {
        const tmdbRes = await fetch(
          `https://api.themoviedb.org/3/${type === "tv" ? "tv" : "movie"}/${tmdbId}?api_key=${encodeURIComponent(tmdbApiKey)}`,
          { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(3500) }
        );
        if (tmdbRes.ok) {
          const tData = await tmdbRes.json();
          if (!title) title = tData.title || tData.name || "";
          if (!year) {
            const dateStr = tData.release_date || tData.first_air_date || "";
            year = dateStr.split("-")[0];
          }
        }
      } catch {}
    }

    const cacheKey = `jupiter_v3_${type}_${tmdbId || title}_${season}_${episode}`;
    const cached = streamCache.get(cacheKey);
    if (cached && Date.now() - cached.at < CACHE_TTL_HIT && Array.isArray(cached.data?.streams) && cached.data.streams.length > 0) {
      return Response.json(
        cached.data,
        {
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "public, max-age=900, s-maxage=3600, stale-while-revalidate=1800",
          },
        }
      );
    }

    // 2. Try remote OMSS if configured
    const omssStreams = await fetchCineproOmss({ tmdbId, type, season, episode });
    if (omssStreams && omssStreams.length > 0) {
      const respData = { ok: true, streams: omssStreams };
      setStreamCache(cacheKey, { at: Date.now(), data: respData });
      return Response.json(respData, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "public, max-age=900, s-maxage=3600, stale-while-revalidate=1800",
        },
      });
    }

    // 3. Primary CinePro / VidSrc scraper with WebAssembly decryption
    const { envelope } = await extractVidsrcEnvelope({ tmdbId, type, season, episode });
    if (envelope && envelope.encB64 && envelope.wasmUrl) {
      let serverStreams = null;
      try {
        if (typeof WebAssembly !== "undefined" && typeof WebAssembly.compile === "function") {
          const wasmRes = await fetch(envelope.wasmUrl, {
            headers: { "User-Agent": UA, Referer: "https://stellarconductornexus.com/" },
            signal: AbortSignal.timeout(4000),
          });
          if (wasmRes.ok) {
            const mod = await WebAssembly.compile(await wasmRes.arrayBuffer());
            const inst = await WebAssembly.instantiate(mod, {});
            const ex = inst.exports;
            let encBuf;
            if (typeof Buffer !== "undefined") {
              encBuf = Buffer.from(envelope.encB64, "base64");
            } else {
              const bin = atob(envelope.encB64);
              encBuf = new Uint8Array(bin.length);
              for (let i = 0; i < bin.length; i++) encBuf[i] = bin.charCodeAt(i);
            }
            const ptr = ex.alloc(encBuf.length);
            new Uint8Array(ex.memory.buffer, ptr, encBuf.length).set(encBuf);
            const outLen = ex.decrypt(ptr, encBuf.length);
            const rawUrls = new TextDecoder()
              .decode(new Uint8Array(ex.memory.buffer, ptr + 12, outLen))
              .split("\n")
              .map((s) => s.trim())
              .filter((s) => s.startsWith("http"));

            if (rawUrls.length > 0) {
              const streams = [];
              for (let i = 0; i < rawUrls.length; i++) {
                const rawUrl = rawUrls[i];
                let playUrl = rawUrl;
                if (envelope.apiToken) {
                  try {
                    const origin = new URL(rawUrl).origin;
                    const genRes = await fetch(`${origin}/generate.php?api_token=${encodeURIComponent(envelope.apiToken)}`, {
                      headers: { "User-Agent": UA, Referer: "https://stellarconductornexus.com/" },
                      signal: AbortSignal.timeout(3500),
                    });
                    if (genRes.ok) {
                      const token = (await genRes.text()).trim();
                      if (token && !token.includes("<html") && !token.includes("invalid")) {
                        playUrl = rawUrl + (rawUrl.includes("?") ? "&" : "?") + "token=" + encodeURIComponent(token);
                      }
                    }
                  } catch {}
                }
                const proxiedUrl = `/api/hls-proxy?url=${encodeURIComponent(playUrl)}&referer=${encodeURIComponent("https://stellarconductornexus.com/")}`;
                streams.push({
                  id: `jupiter_direct_${tmdbId}_${type === "tv" ? `s${season}e${episode}` : "movie"}_${i}`,
                  name: `JUPITER [HD] · Direct ${i + 1}`,
                  server: "JUPITER",
                  language: "en",
                  languageName: "English",
                  quality: "1080p",
                  url: proxiedUrl,
                  rawUrl: playUrl,
                  type: "hls",
                  format: "hls",
                  subtitles: envelope.subtitles,
                  audioTracks: ["English"],
                });
              }
              if (streams.length > 0) {
                serverStreams = streams;
              }
            }
          }
        }
      } catch (err) {
        console.warn("[Jupiter] WASM decryption error:", err?.message);
        serverStreams = null;
      }

      if (serverStreams && serverStreams.length > 0) {
        const respData = { ok: true, streams: serverStreams };
        setStreamCache(cacheKey, { at: Date.now(), data: respData });
        return Response.json(respData, {
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "public, max-age=900, s-maxage=3600, stale-while-revalidate=1800",
          },
        });
      }
    }

    // 4. OneTouch / Loklok Direct HD Engine
    const oneTouchStreams = await resolveOneTouchStreams({ tmdbId, title, year, type, season, episode });
    if (oneTouchStreams && oneTouchStreams.length > 0) {
      const respData = { ok: true, streams: oneTouchStreams };
      setStreamCache(cacheKey, { at: Date.now(), data: respData });
      return Response.json(respData, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "public, max-age=900, s-maxage=3600, stale-while-revalidate=1800",
        },
      });
    }

    // 5. Fallback to NetMirror direct provider
    const directStreams = await fetchNetmirrorStreams({ tmdbId, type, season, episode });
    if (directStreams && directStreams.length > 0) {
      const respData = { ok: true, streams: directStreams };
      setStreamCache(cacheKey, { at: Date.now(), data: respData });
      return Response.json(respData, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "public, max-age=900, s-maxage=3600, stale-while-revalidate=1800",
        },
      });
    }

    return Response.json(
      { ok: false, error: "No direct streams resolved from JUPITER", streams: [] },
      { status: 200, headers: { "Access-Control-Allow-Origin": "*" } }
    );
  } catch (err) {
    return Response.json({ ok: false, error: err?.message || "Internal error", streams: [] }, { status: 500, headers: { "Access-Control-Allow-Origin": "*" } });
  }
}
