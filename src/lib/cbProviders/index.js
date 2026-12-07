// Aggregator for SA7ANI/cb-providers modules on 4movie.in
// Normalizes direct HLS (.m3u8) and MP4/MKV streams into WatchPlayer tracks.

import * as vidrock from "./providers/vidrock.js";
import * as netmirror from "./providers/netmirror.js";
import * as moviebox from "./providers/moviebox.js";
import * as fourKhdHub from "./providers/4khdhub.js";
import * as hdhub4u from "./providers/hdhub4u.js";
import * as moviesmod from "./providers/moviesmod.js";
import * as vegamovies from "./providers/vegamovies.js";
import * as anikage from "./providers/anikage.js";
import * as anizen from "./providers/anizen.js";
import * as anizone from "./providers/anizone.js";
import * as reanime from "./providers/reanime.js";
import * as animeworld from "./providers/animeworld.js";
import * as animesalt from "./providers/animesalt.js";
import { dedupeAndSortStreams, normalizeCbStream } from "./normalize.js";

const PROVIDERS = {
  vidrock: { mod: vidrock, label: "VidRock", anime: false, timeoutMs: 7500 },
  netmirror: { mod: netmirror, label: "NetMirror", anime: false, timeoutMs: 5500 },
  moviebox: { mod: moviebox, label: "MovieBox", anime: false, timeoutMs: 8500 },
  "4khdhub": { mod: fourKhdHub, label: "4KHDHub", anime: false, timeoutMs: 8500 },
  hdhub4u: { mod: hdhub4u, label: "HDHub4u", anime: false, timeoutMs: 8500 },
  moviesmod: { mod: moviesmod, label: "MoviesMod", anime: false, timeoutMs: 8500 },
  vegamovies: { mod: vegamovies, label: "VegaMovies", anime: false, timeoutMs: 8500 },
  anikage: { mod: anikage, label: "AniKage", anime: true, timeoutMs: 7500 },
  anizen: { mod: anizen, label: "AniZen", anime: true, timeoutMs: 8000 },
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
      .map((item, idx) => normalizeCbStream(item, id, entry.label, idx))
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
  if (provider && provider !== "all") {
    const requested = String(provider)
      .split(",")
      .map((p) => p.trim())
      .filter((p) => PROVIDERS[p]);
    waves = requested.length > 0 ? [requested] : null;
  }
  if (!waves && isAnime) {
    waves = [
      ["anikage", "anizen", "anizone"],
      ["vidrock", "reanime", "animeworld"],
    ];
  } else if (!waves && mediaType === "tv") {
    waves = [
      ["vidrock", "netmirror", "vegamovies"],
      ["moviebox", "4khdhub", "hdhub4u", "reanime", "anizone"],
    ];
  } else if (!waves) {
    waves = [
      ["vidrock", "netmirror", "vegamovies"],
      ["moviebox", "4khdhub", "hdhub4u"],
    ];
  }

  const rawList = [];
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
          rawList.push(...val.streams);
        }
      }
    }
    if (rawList.length > 0 && !debug) break;
  }

  const cleaned = dedupeAndSortStreams(rawList, 24);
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
