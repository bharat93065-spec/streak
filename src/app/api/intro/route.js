export const runtime = "edge";
export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const tmdbId = searchParams.get("tmdb") || searchParams.get("id");
    const imdbId = searchParams.get("imdb");
    const season = searchParams.get("season");
    const episode = searchParams.get("episode");
    const durationMs = searchParams.get("duration_ms");

    if (!tmdbId && !imdbId) {
      return Response.json(
        { ok: false, error: "Missing tmdb or imdb parameter" },
        { status: 400 }
      );
    }

    const query = new URLSearchParams();
    if (tmdbId) query.set("tmdb_id", String(tmdbId));
    if (imdbId) query.set("imdb_id", String(imdbId));
    if (season != null && season !== "") query.set("season", String(season));
    if (episode != null && episode !== "") query.set("episode", String(episode));
    if (durationMs) query.set("duration_ms", String(durationMs));

    const targetUrl = `https://api.theintrodb.org/v4/media?${query.toString()}`;

    const res = await fetch(targetUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; 4movie/1.0)",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(6000),
    });

    if (res.status === 404) {
      // No community timestamps submitted for this media yet
      return Response.json(
        { ok: true, hasData: false, intro: null, credits: null, recap: null },
        {
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "public, max-age=600, s-maxage=3600",
          },
        }
      );
    }

    if (!res.ok) {
      return Response.json(
        { ok: false, hasData: false, intro: null, credits: null, recap: null },
        {
          status: 200,
          headers: { "Access-Control-Allow-Origin": "*" },
        }
      );
    }

    const data = await res.json();

    const parseIntro = (arr) => {
      if (!Array.isArray(arr) || !arr.length) return null;
      for (const item of arr) {
        if (!item) continue;
        const start = item.start_ms != null ? item.start_ms / 1000 : 0;
        const end = item.end_ms != null ? item.end_ms / 1000 : null;
        if (end !== null && end > start && end - start >= 3) {
          return {
            start: Math.round(start * 10) / 10,
            end: Math.round(end * 10) / 10,
          };
        }
      }
      return null;
    };

    const parseCredits = (arr) => {
      if (!Array.isArray(arr) || !arr.length) return null;
      for (const item of arr) {
        if (!item) continue;
        const start = item.start_ms != null ? item.start_ms / 1000 : null;
        const end = item.end_ms != null ? item.end_ms / 1000 : null;
        // Ignore opening credits wrongly categorized as end credits (e.g. credits under 10 minutes)
        if (start !== null && end !== null && end <= 600) {
          continue;
        }
        if (start !== null && start < 600 && end !== null) {
          continue;
        }
        if (start !== null && start > 0) {
          return {
            start: Math.round(start * 10) / 10,
            end: end !== null ? Math.round(end * 10) / 10 : null,
          };
        }
      }
      return null;
    };

    const intro = parseIntro(data.intro);
    const recap = parseIntro(data.recap);
    const credits = parseCredits(data.credits);
    const preview = parseIntro(data.preview);
    const hasData = Boolean(intro || recap || credits || preview);

    return Response.json(
      {
        ok: true,
        hasData,
        intro,
        recap,
        credits,
        preview,
        tvdb_id: data.tvdb_id || null,
        source: "TheIntroDB",
      },
      {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": hasData
            ? "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800"
            : "public, max-age=600, s-maxage=3600",
        },
      }
    );
  } catch (err) {
    return Response.json(
      {
        ok: false,
        hasData: false,
        error: err?.message || "Internal error",
        intro: null,
        recap: null,
        credits: null,
        preview: null,
      },
      {
        status: 200,
        headers: { "Access-Control-Allow-Origin": "*" },
      }
    );
  }
}
