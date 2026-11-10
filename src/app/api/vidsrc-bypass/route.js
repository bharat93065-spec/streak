export const runtime = "edge";
export const dynamic = "force-dynamic";

import { fetchVidsrcBypassStreams } from "@/lib/vidsrcBypass";

// In-memory cache for fast Edge responses
const streamCache = new Map();
const CACHE_TTL_HIT = 2 * 3600 * 1000; // 2 hours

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
      return Response.json({ ok: false, error: "Missing title or tmdb id" }, { status: 400 });
    }

    const cacheKey = `vidsrc_${type}_${tmdbId || title}_${season}_${episode}`;
    const cached = streamCache.get(cacheKey);
    if (cached && Date.now() - cached.at < CACHE_TTL_HIT) {
      return Response.json(
        { ok: true, server: "vidsrc_bypass", streams: cached.streams },
        {
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "public, max-age=900, s-maxage=3600, stale-while-revalidate=1800",
          },
        }
      );
    }

    const streams = await fetchVidsrcBypassStreams({
      tmdbId,
      type,
      season,
      episode,
      title,
      year,
    });

    if (streams && streams.length > 0) {
      streamCache.set(cacheKey, { streams, at: Date.now() });
    }

    return Response.json(
      {
        ok: streams.length > 0,
        server: "vidsrc_bypass",
        count: streams.length,
        streams,
      },
      {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": streams.length > 0
            ? "public, max-age=900, s-maxage=3600, stale-while-revalidate=1800"
            : "no-cache",
        },
      }
    );
  } catch (error) {
    return Response.json(
      {
        ok: false,
        server: "vidsrc_bypass",
        error: error.message || "Internal server error",
        streams: [],
      },
      { status: 500 }
    );
  }
}
