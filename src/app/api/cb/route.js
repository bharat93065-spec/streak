export const runtime = "edge";
export const dynamic = "force-dynamic";

import { listCbProviders, resolveCbStreams } from "@/lib/cbProviders";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const tmdbId = searchParams.get("id") || searchParams.get("tmdb") || "";
  const type = searchParams.get("type") === "tv" ? "tv" : "movie";
  const season = Number(searchParams.get("season") || searchParams.get("s") || 1) || 1;
  const episode = Number(searchParams.get("episode") || searchParams.get("e") || 1) || 1;
  const provider = searchParams.get("provider") || "all";
  const isAnime = searchParams.get("anime") === "1" || searchParams.get("anime") === "true";
  const debug = searchParams.get("debug") === "1";

  if (!tmdbId) {
    return Response.json(
      { ok: false, error: "Missing id/tmdb parameter", availableProviders: listCbProviders(), streams: [] },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  try {
    const result = await resolveCbStreams({
      tmdbId,
      type,
      season,
      episode,
      provider,
      isAnime,
      debug,
    });
    return Response.json(
      {
        ...result,
        tmdbId,
        type,
        season,
        episode,
      },
      {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          "Cache-Control": result.ok ? "public, max-age=300, s-maxage=600" : "no-store",
        },
      }
    );
  } catch (err) {
    return Response.json(
      { ok: false, error: err?.message || "Failed resolving CB providers", streams: [] },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
