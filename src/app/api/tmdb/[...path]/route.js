export const runtime = "edge";
export const dynamic = "force-dynamic";

const TMDB_ORIGIN = "https://api.themoviedb.org";
const TMDB = `${TMDB_ORIGIN}/3`;

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Max-Age": "86400",
    },
  });
}

// Cached TMDB backend proxy: edge securely injects API key from server env and proxies to TMDB.
// The secret API key is never exposed to the client or in browser requests.
export async function GET(request, context) {
  try {
    const apiKey = process.env.TMDB_API_KEY;
    if (!apiKey) {
      return Response.json(
        { error: "TMDB proxy is not configured" },
        {
          status: 500,
          headers: { "Access-Control-Allow-Origin": "*" },
        }
      );
    }

    const reqUrl = new URL(request.url);
    const resolved = context?.params ? await Promise.resolve(context.params) : null;
    let path = Array.isArray(resolved?.path) ? resolved.path.join("/") : resolved?.path || "";
    if (!path) {
      const match = reqUrl.pathname.match(/\/api\/tmdb\/(.+)/);
      if (match) path = match[1];
    }
    path = path.replace(/^\/+/, "");
    if (!path || path.includes("..") || path.includes("://")) {
      return Response.json(
        { error: "Invalid TMDB path" },
        { status: 400, headers: { "Access-Control-Allow-Origin": "*" } }
      );
    }

    const url = new URL(`${TMDB}/${path}`);
    if (url.origin !== TMDB_ORIGIN || !url.pathname.startsWith("/3/")) {
      return Response.json(
        { error: "Invalid TMDB path" },
        { status: 400, headers: { "Access-Control-Allow-Origin": "*" } }
      );
    }

    // Forward client query parameters, strictly omitting any client-supplied api_key
    reqUrl.searchParams.forEach((v, k) => {
      if (k !== "api_key") {
        url.searchParams.set(k, v);
      }
    });

    // Securely inject TMDB API key on the backend
    url.searchParams.set("api_key", apiKey);
    if (!url.searchParams.has("include_adult")) {
      url.searchParams.set("include_adult", "false");
    }

    // Cache key based on zone origin + path + sorted client params (never containing api_key)
    const clientQuery = new URLSearchParams(reqUrl.searchParams);
    clientQuery.delete("api_key");
    clientQuery.sort();
    const qs = clientQuery.toString();
    const cacheKeyStr = `${reqUrl.origin}/api/tmdb/${path}${qs ? `?${qs}` : ""}`;
    const cache = typeof caches !== "undefined" ? caches.default : null;
    const cacheKey = new Request(cacheKeyStr, { method: "GET" });

    if (cache) {
      try {
        const hit = await cache.match(cacheKey);
        if (hit) {
          const cachedHeaders = new Headers(hit.headers);
          cachedHeaders.set("X-TMDB-Cache", "HIT");
          return new Response(hit.body, {
            status: hit.status,
            headers: cachedHeaders,
          });
        }
      } catch {}
    }

    let upstream;
    try {
      upstream = await fetch(url.href, {
        headers: { Accept: "application/json", "User-Agent": "4movie/1.0" },
        signal: AbortSignal.timeout(10000),
      });
    } catch (err) {
      return Response.json(
        { error: "Failed to connect to TMDB upstream" },
        {
          status: 502,
          headers: { "Access-Control-Allow-Origin": "*" },
        }
      );
    }

    // Trim list responses to the fields the app reads — TMDB ships ~12KB
    // of metadata per list; we keep ~4KB. Detail objects pass through.
    const KEEP = new Set([
      "id", "title", "name", "poster_path", "backdrop_path", "vote_average",
      "release_date", "first_air_date", "genre_ids", "media_type", "overview",
      "adult", "key", "site", "type", "official", "profile_path",
      "known_for_department", "known_for", "popularity", "original_language",
      "original_title", "original_name", "origin_country", "vote_count", "video",
    ]);

    let body = upstream.body;
    let isEmptyList = false;
    if (upstream.ok) {
      const text = await upstream.text();
      try {
        const data = JSON.parse(text);
        if (data && Array.isArray(data.results)) {
          isEmptyList = data.results.length === 0;
          data.results = data.results.map((r) => {
            if (!r || typeof r !== "object") return r;
            const o = {};
            for (const k of KEEP) if (k in r) o[k] = r[k];
            return o;
          });
        }
        body = JSON.stringify(data);
      } catch {
        body = text;
      }

      const isSearch = path.startsWith("search/");
      const browserCache = isEmptyList
        ? "public, max-age=60"
        : isSearch
        ? "public, max-age=600, stale-while-revalidate=3600"
        : "public, max-age=3600, stale-while-revalidate=86400";
      const cdnCache = isEmptyList
        ? "public, max-age=60"
        : isSearch
        ? "public, max-age=1800, stale-while-revalidate=7200"
        : "public, max-age=7200, stale-while-revalidate=86400";

      const res = new Response(body, {
        status: upstream.status,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": browserCache,
          "CDN-Cache-Control": cdnCache,
          "Cloudflare-CDN-Cache-Control": cdnCache,
          "X-TMDB-Cache": "MISS",
          "Access-Control-Allow-Origin": "*",
        },
      });

      if (cache && !isEmptyList) {
        try {
          await cache.put(cacheKey, res.clone());
        } catch {}
      }

      return res;
    }

    return new Response(body, {
      status: upstream.status,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=60",
        "CDN-Cache-Control": "public, max-age=60",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch (err) {
    return Response.json(
      { error: err?.message || "Internal Server Error" },
      {
        status: 500,
        headers: { "Access-Control-Allow-Origin": "*" },
      }
    );
  }
}
