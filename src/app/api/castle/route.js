export const runtime = "edge";
export const dynamic = "force-dynamic";

import { getCastleStreams } from "@/lib/castle";

const rateLimitMap = new Map();
let lastCleanup = Date.now();

function checkRateLimit(key, limit = 30, windowMs = 60000) {
  const now = Date.now();
  if (now - lastCleanup > 60000) {
    for (const [k, v] of rateLimitMap.entries()) {
      if (now > v.resetAt) rateLimitMap.delete(k);
    }
    lastCleanup = now;
  }
  let entry = rateLimitMap.get(key);
  if (!entry || now > entry.resetAt) {
    entry = { count: 1, resetAt: now + windowMs };
    rateLimitMap.set(key, entry);
    return { allowed: true, remaining: limit - 1, reset: Math.ceil((entry.resetAt - now) / 1000) };
  }
  entry.count++;
  if (entry.count > limit) {
    return { allowed: false, remaining: 0, reset: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { allowed: true, remaining: limit - entry.count, reset: Math.ceil((entry.resetAt - now) / 1000) };
}

export async function GET(request) {
  try {
    const ip =
      request.headers.get("cf-connecting-ip") ||
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "127.0.0.1";

    const rate = checkRateLimit(`${ip}:api-castle`, 30, 60000);
    if (!rate.allowed) {
      return Response.json(
        { ok: false, error: "Rate limit exceeded (30 req/min). Please try again shortly." },
        {
          status: 429,
          headers: {
            "Retry-After": String(rate.reset),
            "X-RateLimit-Limit": "30",
            "X-RateLimit-Remaining": "0",
          },
        }
      );
    }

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
