export const runtime = "edge";
export const dynamic = "force-dynamic";

const TMDB = "https://api.themoviedb.org/3";

// Cached TMDB proxy: the phone makes one fast connection to our edge,
// the edge fetches from TMDB over datacenter links and caches for an hour.
export async function GET(request, { params }) {
  const resolved = await Promise.resolve(params);
  const path = (resolved?.path || []).join("/");
  if (!path) return Response.json({ error: "Missing path" }, { status: 400 });

  const url = new URL(`${TMDB}/${path}`);
  request.nextUrl.searchParams.forEach((v, k) => url.searchParams.set(k, v));
  // Policy: never serve adult content — enforce server-side so no
  // client can bypass it by omitting the param.
  url.searchParams.set('include_adult', 'false');

  const cache = typeof caches !== "undefined" ? caches.default : null;
  const cacheKey = new Request(url.href);

  if (cache) {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
  }

  const upstream = await fetch(url.href, {
    headers: { Accept: "application/json", "User-Agent": "4movie/1.0" },
  });
  // Trim list responses to the fields the app reads — TMDB ships ~12KB
  // of metadata per list; we keep ~4KB. Detail objects pass through.
  const KEEP = new Set([
    'id', 'title', 'name', 'poster_path', 'backdrop_path', 'vote_average',
    'release_date', 'first_air_date', 'genre_ids', 'media_type', 'overview',
    'adult', 'key', 'site', 'type', 'official',
  ]);
  let body = upstream.body;
  if (upstream.ok) {
    const text = await upstream.text();
    try {
      const data = JSON.parse(text);
      if (data && Array.isArray(data.results)) {
        data.results = data.results.map((r) => {
          if (!r || typeof r !== 'object') return r;
          const o = {};
          for (const k of KEEP) if (k in r) o[k] = r[k];
          return o;
        });
      }
      body = JSON.stringify(data);
    } catch {
      body = text;
    }
  }
  const res = new Response(body, {
    status: upstream.status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      "Access-Control-Allow-Origin": "*",
    },
  });
  if (upstream.ok && cache) await cache.put(cacheKey, res.clone());
  return res;
}
