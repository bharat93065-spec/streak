export const runtime = "edge";
export const dynamic = "force-dynamic";

import { resolveImdbId, parseMarsHtml, fetchMarsDirect } from "@/lib/mars";

const INSERTUNIT_BASE = "https://api.insertunit.ws";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

// In-memory cache
const streamCache = new Map();
const MAX_STREAM_CACHE = 500;
const CACHE_TTL_HIT = 2 * 3600 * 1000; // 2 hours

function setStreamCache(key, value) {
  if (streamCache.size >= MAX_STREAM_CACHE && !streamCache.has(key)) {
    const oldest = streamCache.keys().next().value;
    if (oldest !== undefined) streamCache.delete(oldest);
  }
  streamCache.set(key, value);
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const tmdbId = searchParams.get("tmdb") || searchParams.get("id");
    const type = searchParams.get("type") === "tv" ? "tv" : "movie";
    const title = searchParams.get("title");
    const year = searchParams.get("year");
    const season = Number(searchParams.get("season")) || 1;
    const episode = Number(searchParams.get("episode")) || 1;

    if (!tmdbId && !title) {
      return Response.json({ ok: false, error: "Missing title or id" }, { status: 400, headers: { "Access-Control-Allow-Origin": "*" } });
    }

    const cacheKey = `mars_${type}_${tmdbId || title}_${season}_${episode}`;
    const cached = streamCache.get(cacheKey);
    if (cached && Date.now() - cached.at < CACHE_TTL_HIT) {
      return Response.json(
        { ok: true, streams: cached.streams },
        {
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "public, max-age=900, s-maxage=3600, stale-while-revalidate=1800",
          },
        }
      );
    }

    const imdbId = await resolveImdbId({ tmdbId, type, title, year });
    if (!imdbId) {
      return Response.json({ ok: false, error: "IMDB ID could not be resolved", streams: [] }, { status: 200, headers: { "Access-Control-Allow-Origin": "*" } });
    }

    // Try fetching from INSERTUNIT_BASE
    let streams = [];
    try {
      const playerRes = await fetch(`${INSERTUNIT_BASE}/embed/imdb/${imdbId}`, {
        headers: {
          "User-Agent": UA,
          "Referer": "https://insertunit.ws/",
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        },
        signal: AbortSignal.timeout(8000),
      });

      if (playerRes.ok) {
        const html = await playerRes.text();
        streams = parseMarsHtml(html, { imdbId, type, season, episode });
      }
    } catch {}

    if (!streams.length) {
      return Response.json({ ok: false, error: "No direct streams resolved from MARS", streams: [] }, { status: 200, headers: { "Access-Control-Allow-Origin": "*" } });
    }

    setStreamCache(cacheKey, { at: Date.now(), streams });

    return Response.json(
      { ok: true, streams },
      {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "public, max-age=900, s-maxage=3600, stale-while-revalidate=1800",
        },
      }
    );
  } catch (err) {
    return Response.json({ ok: false, error: err?.message || "Internal error" }, { status: 500, headers: { "Access-Control-Allow-Origin": "*" } });
  }
}
