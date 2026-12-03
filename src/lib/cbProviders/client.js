// Browser-side runner for CORS-enabled SA7ANI/cb-providers (VidRock)
// Executes from the user's real residential IP so Cloudflare Edge ASN blocks are bypassed.

import * as vidrockMod from "./providers/vidrock.js";
import { dedupeAndSortStreams, normalizeCbStream } from "./normalize.js";

const CLIENT_CACHE_TTL_MS = 10 * 60 * 1000;
const memCache = new Map();
const inFlight = new Map();

function readCache(key) {
  const mem = memCache.get(key);
  if (mem && Date.now() < mem.exp) return mem.streams;
  try {
    const raw = sessionStorage.getItem(`cb_cli_v2_${key}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Date.now() < parsed.exp && Array.isArray(parsed.streams)) {
        memCache.set(key, parsed);
        return parsed.streams;
      }
    }
  } catch {}
  return null;
}

function writeCache(key, streams) {
  if (!Array.isArray(streams) || streams.length === 0) return;
  const entry = { exp: Date.now() + CLIENT_CACHE_TTL_MS, streams };
  memCache.set(key, entry);
  try {
    sessionStorage.setItem(`cb_cli_v2_${key}`, JSON.stringify(entry));
  } catch {}
}

export async function fetchCbClientStreams({ tmdbId, type = "movie", season = 1, episode = 1 } = {}) {
  if (typeof window === "undefined" || !tmdbId) return [];
  const fn = vidrockMod.getStreams || vidrockMod.default?.getStreams;
  if (typeof fn !== "function") return [];

  const mediaType = type === "tv" ? "tv" : "movie";
  const s = Number(season) || 1;
  const e = Number(episode) || 1;
  const cacheKey = `${mediaType}:${tmdbId}:${s}:${e}`;

  const cached = readCache(cacheKey);
  if (cached) return cached;
  if (inFlight.has(cacheKey)) return inFlight.get(cacheKey);

  const task = (async () => {
    try {
      const raw = await Promise.race([
        Promise.resolve(fn(String(tmdbId), mediaType, s, e)),
        new Promise((resolve) => setTimeout(() => resolve([]), 7500)),
      ]);
      if (!Array.isArray(raw) || raw.length === 0) return [];
      const normalized = raw
        .map((item, idx) => normalizeCbStream(item, "vidrock", "VidRock", idx))
        .filter(Boolean);
      const sorted = dedupeAndSortStreams(normalized, 16);
      writeCache(cacheKey, sorted);
      return sorted;
    } catch (err) {
      console.warn("[cbProviders:client] VidRock direct error:", err?.message || err);
      return [];
    } finally {
      inFlight.delete(cacheKey);
    }
  })();

  inFlight.set(cacheKey, task);
  return task;
}
