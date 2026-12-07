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

export async function fetchCbClientStreams({ tmdbId, type = "movie", season = 1, episode = 1, mode = "star" } = {}) {
  if (typeof window === "undefined" || !tmdbId) return [];
  const fn = vidrockMod.getStreams || vidrockMod.default?.getStreams;
  if (typeof fn !== "function") return [];

  const mediaType = type === "tv" ? "tv" : "movie";
  const s = Number(season) || 1;
  const e = Number(episode) || 1;
  const cacheKey = `${mediaType}:${tmdbId}:${s}:${e}`;

  let baseStreams = readCache(cacheKey);
  if (!baseStreams) {
    if (!inFlight.has(cacheKey)) {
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
          const sorted = dedupeAndSortStreams(normalized, 24);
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
    }
    baseStreams = await inFlight.get(cacheKey);
  }

  if (!Array.isArray(baseStreams) || baseStreams.length === 0) return [];

  if (mode === "saturn") {
    // Prioritize regional Hindi/Tamil/Telugu & secondary hscow CDN mirrors over STAR's planetaryodyssey CDN
    const hscowOrRegional = baseStreams.filter(
      (st) =>
        (st.rawUrl && !st.rawUrl.includes("planetaryodyssey")) ||
        (st.language && st.language !== "en" && st.language !== "und")
    );
    const pool = hscowOrRegional.length > 0 ? hscowOrRegional : baseStreams;
    return pool
      .map((st, idx) => ({
        ...st,
        id: `saturn_${idx}_${st.id}`,
        server: "MILKY WAY",
        name: st.name.replace(/^STAR\b/, "MILKY WAY"),
        _saturnRank:
          (st.language === "hi" ? 40 : st.language && st.language !== "en" && st.language !== "und" ? 25 : 0) +
          (st.rawUrl?.includes("hscow") ? 15 : 0),
      }))
      .sort((a, b) => b._saturnRank - a._saturnRank);
  }

  if (mode === "nova") {
    return baseStreams.map((st, idx) => ({
      ...st,
      id: `nova_${idx}_${st.id}`,
      server: "NOVA",
      name: st.name.replace(/^STAR\b/, "NOVA"),
    }));
  }

  return baseStreams;
}
