// Browser-side runner for CORS-enabled SA7ANI/cb-providers (VidRock)
// Executes from the user's real residential IP so Cloudflare Edge ASN blocks are bypassed.

import * as vidrockMod from "./providers/vidrock.js";
import { dedupeAndSortStreams, normalizeCbStream } from "./normalize.js";

export async function fetchCbClientStreams({ tmdbId, type = "movie", season = 1, episode = 1 } = {}) {
  if (typeof window === "undefined" || !tmdbId) return [];
  const fn = vidrockMod.getStreams || vidrockMod.default?.getStreams;
  if (typeof fn !== "function") return [];

  try {
    const raw = await Promise.race([
      Promise.resolve(fn(String(tmdbId), type === "tv" ? "tv" : "movie", Number(season) || 1, Number(episode) || 1)),
      new Promise((resolve) => setTimeout(() => resolve([]), 7500)),
    ]);
    if (!Array.isArray(raw) || raw.length === 0) return [];
    const normalized = raw
      .map((item, idx) => normalizeCbStream(item, "vidrock", "VidRock", idx))
      .filter(Boolean);
    return dedupeAndSortStreams(normalized, 16);
  } catch (err) {
    console.warn("[cbProviders:client] VidRock direct error:", err?.message || err);
    return [];
  }
}
