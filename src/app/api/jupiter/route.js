export const runtime = "edge";
export const dynamic = "force-dynamic";

import { normalizeCaptions } from "@/lib/jupiter";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

// In-memory cache
const streamCache = new Map();
const CACHE_TTL_HIT = 2 * 3600 * 1000; // 2 hours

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
      signal: AbortSignal.timeout(5500),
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
      signal: AbortSignal.timeout(4500),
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
      signal: AbortSignal.timeout(4500),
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
      signal: AbortSignal.timeout(4500),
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
      signal: AbortSignal.timeout(4500),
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
      signal: AbortSignal.timeout(5000),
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
    const title = searchParams.get("title");
    const season = Number(searchParams.get("season")) || 1;
    const episode = Number(searchParams.get("episode")) || 1;

    if (!tmdbId && !title) {
      return Response.json({ ok: false, error: "Missing title or id" }, { status: 400 });
    }

    const cacheKey = `jupiter_${type}_${tmdbId || title}_${season}_${episode}`;
    const cached = streamCache.get(cacheKey);
    if (cached && Date.now() - cached.at < CACHE_TTL_HIT) {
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

    // 1. Try remote OMSS if configured
    const omssStreams = await fetchCineproOmss({ tmdbId, type, season, episode });
    if (omssStreams) {
      const respData = { ok: true, streams: omssStreams };
      streamCache.set(cacheKey, { at: Date.now(), data: respData });
      return Response.json(respData, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "public, max-age=900, s-maxage=3600, stale-while-revalidate=1800",
        },
      });
    }

    // 2. Try Direct High-Speed Provider
    const directStreams = await fetchNetmirrorStreams({ tmdbId, type, season, episode });
    if (directStreams && directStreams.length > 0) {
      const respData = { ok: true, streams: directStreams };
      streamCache.set(cacheKey, { at: Date.now(), data: respData });
      return Response.json(respData, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "public, max-age=900, s-maxage=3600, stale-while-revalidate=1800",
        },
      });
    }

    // 3. Fetch scraper stream envelope
    const { envelope, error: envelopeError } = await extractVidsrcEnvelope({ tmdbId, type, season, episode });
    if (!envelope || !envelope.encB64 || !envelope.wasmUrl) {
      return Response.json(
        { ok: false, error: "No direct streams resolved from JUPITER", detail: envelopeError || "envelope_empty", streams: [] },
        { status: 200 }
      );
    }

    // 3. Attempt server-side decryption if WebAssembly.compile is available
    let serverStreams = null;
    try {
      if (typeof WebAssembly !== "undefined" && typeof WebAssembly.compile === "function") {
        const wasmRes = await fetch(envelope.wasmUrl, {
          headers: { "User-Agent": UA, Referer: envelope.embedUrl },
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
                    headers: { "User-Agent": UA, Referer: envelope.playerUrl },
                    signal: AbortSignal.timeout(3000),
                  });
                  if (genRes.ok) {
                    const token = (await genRes.text()).trim();
                    if (token && !token.includes("<html")) {
                      playUrl = rawUrl + (rawUrl.includes("?") ? "&" : "?") + "token=" + encodeURIComponent(token);
                    }
                  }
                } catch {}
              }
              const proxiedUrl = `/api/hls-proxy?url=${encodeURIComponent(playUrl)}&referer=${encodeURIComponent("https://stellarconductornexus.com/")}`;
              streams.push({
                id: `jupiter_vidsrc_${tmdbId}_${type === "tv" ? `s${season}e${episode}` : "movie"}_${i}`,
                name: `JUPITER [HD] · Direct Stream ${i + 1}`,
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
    } catch {
      serverStreams = null;
    }

    if (serverStreams && serverStreams.length > 0) {
      const respData = { ok: true, streams: serverStreams };
      streamCache.set(cacheKey, { at: Date.now(), data: respData });
      return Response.json(respData, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "public, max-age=900, s-maxage=3600, stale-while-revalidate=1800",
        },
      });
    }

    // 4. Return envelope for client-side WASM decryption (Edge runtime mode)
    const clientPayload = {
      ok: true,
      encrypted: true,
      envelope: {
        encB64: envelope.encB64,
        wasmUrl: envelope.wasmUrl,
        apiToken: envelope.apiToken,
        subtitles: envelope.subtitles,
        tmdbId,
        type,
        season,
        episode,
      },
    };

    streamCache.set(cacheKey, { at: Date.now(), data: clientPayload });

    return Response.json(clientPayload, {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "public, max-age=900, s-maxage=3600, stale-while-revalidate=1800",
      },
    });
  } catch (err) {
    return Response.json({ ok: false, error: err?.message || "Internal error" }, { status: 500 });
  }
}
