export const runtime = "edge";
export const dynamic = "force-dynamic";

import { getCastleStreams } from "@/lib/castle";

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
      return Response.json({ ok: false, error: "Missing title or tmdbId" }, { status: 400 });
    }

    const streams = await getCastleStreams({
      tmdbId,
      type,
      season,
      episode,
      title,
      year,
    });

    return Response.json(
      { ok: streams.length > 0, streams },
      {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": streams.length
            ? "public, max-age=900, s-maxage=7200, stale-while-revalidate=1800"
            : "no-store",
        },
      }
    );
  } catch (err) {
    return Response.json({ ok: false, error: err?.message || "Internal error" }, { status: 500 });
  }
}
