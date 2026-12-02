// Aggregator for SA7ANI/cb-providers modules on 4movie.in
// Normalizes direct HLS (.m3u8) and MP4/MKV streams into WatchPlayer tracks.

import * as netmirror from "./providers/netmirror.js";
import * as moviebox from "./providers/moviebox.js";
import * as fourKhdHub from "./providers/4khdhub.js";
import * as hdhub4u from "./providers/hdhub4u.js";
import * as moviesmod from "./providers/moviesmod.js";
import * as vegamovies from "./providers/vegamovies.js";
import * as anizone from "./providers/anizone.js";
import * as reanime from "./providers/reanime.js";
import * as animeworld from "./providers/animeworld.js";
import * as animesalt from "./providers/animesalt.js";

const PROVIDERS = {
  netmirror: { mod: netmirror, label: "NetMirror", anime: false, timeoutMs: 5500 },
  moviebox: { mod: moviebox, label: "MovieBox", anime: false, timeoutMs: 8500 },
  "4khdhub": { mod: fourKhdHub, label: "4KHDHub", anime: false, timeoutMs: 8500 },
  hdhub4u: { mod: hdhub4u, label: "HDHub4u", anime: false, timeoutMs: 8500 },
  moviesmod: { mod: moviesmod, label: "MoviesMod", anime: false, timeoutMs: 8500 },
  vegamovies: { mod: vegamovies, label: "VegaMovies", anime: false, timeoutMs: 8500 },
  anizone: { mod: anizone, label: "AniZone", anime: true, timeoutMs: 5500 },
  reanime: { mod: reanime, label: "Reanime", anime: true, timeoutMs: 7500 },
  animeworld: { mod: animeworld, label: "AnimeWorld", anime: true, timeoutMs: 6500 },
  animesalt: { mod: animesalt, label: "AnimeSalt", anime: true, timeoutMs: 7500 },
};

const CACHE_TTL_MS = 15 * 60 * 1000;
const cbCache = new Map();

function getCached(key) {
  const hit = cbCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.exp) {
    cbCache.delete(key);
    return null;
  }
  return hit.data;
}

function setCached(key, data) {
  if (cbCache.size > 120) {
    const firstKey = cbCache.keys().next().value;
    if (firstKey) cbCache.delete(firstKey);
  }
  cbCache.set(key, { exp: Date.now() + CACHE_TTL_MS, data });
}

function inferQuality(raw) {
  const txt = `${raw.quality || ""} ${raw.name || ""} ${raw.title || ""}`.toLowerCase();
  if (/2160p|4k|uhd/.test(txt)) return "4K";
  if (/1080p|fhd/.test(txt)) return "1080p";
  if (/720p|hd/.test(txt)) return "720p";
  if (/480p/.test(txt)) return "480p";
  if (/360p/.test(txt)) return "360p";
  return "1080p";
}

function inferLanguage(raw) {
  const txt = `${raw.name || ""} ${raw.title || ""} ${raw.language || ""}`.toLowerCase();
  const hasHindi = /hindi|\bhin\b|🇮🇳|dual audio|multi-audio|multi audio/.test(txt);
  const hasEng = /english|\beng\b|🇬🇧/.test(txt);
  const hasJap = /japanese|\bjpn\b|🇯🇵|sub & dub/.test(txt);

  if (hasHindi && hasEng) return { language: "hi", languageName: "Hindi · Dual Audio" };
  if (hasHindi) return { language: "hi", languageName: "Hindi" };
  if (hasJap && hasEng) return { language: "ja", languageName: "Sub & Dub (Anime)" };
  if (hasJap) return { language: "ja", languageName: "Japanese (Sub)" };
  if (/french|\bfra\b/.test(txt)) return { language: "fr", languageName: "French" };
  if (/multi/.test(txt)) return { language: "multi", languageName: "Multi-Audio" };
  return { language: "en", languageName: "English" };
}

function needsProxy(url, headers = {}) {
  if (!url) return false;
  if (headers?.Referer || headers?.referer || headers?.Origin || headers?.origin) return true;
  const u = url.toLowerCase();
  return (
    u.includes(".m3u8") ||
    u.includes("imgcdn") ||
    u.includes("aoneroom") ||
    u.includes("hakunaymatata") ||
    u.includes("flixcloud") ||
    u.includes("xin-cdn") ||
    u.includes("sssrr.org") ||
    u.includes("workers.dev")
  );
}

function buildPlayUrl(rawUrl, headers = {}) {
  if (!rawUrl || !rawUrl.startsWith("http")) return rawUrl;
  if (!needsProxy(rawUrl, headers)) return rawUrl;
  const ref = headers.Referer || headers.referer || headers.Origin || headers.origin || "";
  let proxied = `/api/hls-proxy?url=${encodeURIComponent(rawUrl)}`;
  if (ref) proxied += `&referer=${encodeURIComponent(ref)}`;
  return proxied;
}

function normalizeStream(raw, providerId, providerLabel, idx) {
  const rawUrl = String(raw?.url || "").trim();
  if (!rawUrl.startsWith("http")) return null;
  if (/\.html?(\?|$)/i.test(rawUrl) || /preview|greenmotors\.club|play4u\.org|sssrr\.org/i.test(rawUrl)) return null;

  const headers = raw.headers || {};
  const isM3u8 = /\.m3u8(\?|$)/i.test(rawUrl) || rawUrl.toLowerCase().includes("/hls");
  const isMkv = /\.mkv(\?|$)/i.test(rawUrl) || /mkv/i.test(raw.name || "");
  const quality = inferQuality(raw);
  const { language, languageName } = inferLanguage(raw);
  const labelQuality = quality === "4K" && !isMkv ? "4K" : quality;
  const playUrl = buildPlayUrl(rawUrl, headers);

  const safeTitle = String(raw.name || raw.title || "")
    .replace(/\s+/g, " ")
    .trim();
  const is4kMkv = quality === "4K" && isMkv;

  return {
    id: `cb_${providerId}_${idx}`,
    name: `SATURN [${providerLabel} · ${labelQuality}] · ${languageName}`,
    detail: safeTitle,
    server: "SATURN",
    provider: providerId,
    language,
    languageName,
    quality: labelQuality,
    url: playUrl,
    rawUrl,
    type: is4kMkv ? "fmp4" : isM3u8 ? "hls" : "video",
    format: is4kMkv ? "fmp4" : isM3u8 ? "hls" : "video",
    subtitles: Array.isArray(raw.subtitles) ? raw.subtitles : [],
    audioTracks: [languageName],
    _score:
      (providerId === "reanime" ? 40 : 0) +
      (providerId === "anizone" ? 35 : 0) +
      (providerId === "netmirror" ? 32 : 0) +
      (providerId === "moviebox" ? 28 : 0) +
      (providerId === "4khdhub" ? 24 : 0) +
      (providerId === "animesalt" ? -10 : 0) +
      (isM3u8 ? 15 : 10) +
      (quality === "1080p" ? 12 : quality === "4K" && !isMkv ? 14 : quality === "720p" ? 8 : 2) +
      (language === "hi" ? 6 : 0),
  };
}

async function runSingleProvider(id, { tmdbId, type, season, episode }) {
  const entry = PROVIDERS[id];
  if (!entry?.mod) return { id, streams: [], error: "missing" };
  const fn = entry.mod.getStreams || entry.mod.default?.getStreams;
  if (typeof fn !== "function") return { id, streams: [], error: "no_getStreams" };

  const t0 = Date.now();
  try {
    const res = await Promise.race([
      Promise.resolve(fn(String(tmdbId), type === "tv" ? "tv" : "movie", Number(season) || 1, Number(episode) || 1)),
      new Promise((resolve) => setTimeout(() => resolve({ __timeout: true }), entry.timeoutMs)),
    ]);
    if (res && res.__timeout) {
      return { id, streams: [], ms: Date.now() - t0, error: "timeout" };
    }
    if (!Array.isArray(res)) return { id, streams: [], ms: Date.now() - t0, error: "non_array" };
    const normalized = res
      .map((item, idx) => normalizeStream(item, id, entry.label, idx))
      .filter(Boolean);
    return { id, streams: normalized, ms: Date.now() - t0, rawCount: res.length };
  } catch (err) {
    console.warn(`[cbProviders:${id}]`, err?.message || err);
    return { id, streams: [], ms: Date.now() - t0, error: err?.message || String(err) };
  }
}

export async function resolveCbStreams({
  tmdbId,
  type = "movie",
  season = 1,
  episode = 1,
  provider = "all",
  isAnime = false,
  debug = false,
} = {}) {
  if (!tmdbId) return { ok: false, streams: [], providers: [] };
  const cleanId = String(tmdbId).replace(/[^a-z0-9_-]/gi, "");
  const mediaType = type === "tv" ? "tv" : "movie";
  const cacheKey = `${provider}:${mediaType}:${cleanId}:${season}:${episode}:${isAnime ? 1 : 0}`;
  if (!debug) {
    const cached = getCached(cacheKey);
    if (cached) return cached;
  }

  let waves;
  if (provider && provider !== "all" && PROVIDERS[provider]) {
    waves = [[provider]];
  } else if (isAnime) {
    waves = [
      ["animesalt", "reanime", "anizone"],
      ["animeworld", "netmirror"],
    ];
  } else {
    waves = [
      ["vegamovies", "netmirror", "moviebox"],
      ["4khdhub", "hdhub4u", "moviesmod"],
    ];
  }

  const seenUrls = new Set();
  const streams = [];
  const activeProviders = [];
  const debugInfo = [];

  for (const wave of waves) {
    const settled = await Promise.allSettled(
      wave.map((pid) => runSingleProvider(pid, { tmdbId: cleanId, type: mediaType, season, episode }))
    );
    for (let i = 0; i < settled.length; i++) {
      const r = settled[i];
      if (r.status === "fulfilled" && r.value) {
        const val = r.value;
        if (debug) {
          debugInfo.push({ id: val.id, ms: val.ms, count: val.streams.length, rawCount: val.rawCount, error: val.error });
        }
        if (val.streams.length > 0) {
          activeProviders.push(val.id);
          for (const s of val.streams) {
            if (seenUrls.has(s.rawUrl)) continue;
            seenUrls.add(s.rawUrl);
            streams.push(s);
          }
        }
      }
    }
    if (streams.length > 0 && !debug) break;
  }

  streams.sort((a, b) => (b._score || 0) - (a._score || 0));
  const cleaned = streams.map(({ _score, ...rest }) => rest).slice(0, 24);
  const payload = {
    ok: cleaned.length > 0,
    count: cleaned.length,
    providers: activeProviders,
    streams: cleaned,
    ...(debug ? { debug: debugInfo } : {}),
  };

  if (cleaned.length > 0 && !debug) {
    setCached(cacheKey, payload);
  }
  return payload;
}

export function listCbProviders() {
  return Object.entries(PROVIDERS).map(([id, info]) => ({
    id,
    label: info.label,
    anime: info.anime,
  }));
}
