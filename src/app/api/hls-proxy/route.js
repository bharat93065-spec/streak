export const runtime = "edge";
export const dynamic = "force-dynamic";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

function proxyUrl(abs) {
  if (!abs) return abs;
  if (abs.startsWith('/api/hls-proxy') || abs.includes('/api/hls-proxy?')) return abs;
  return `/api/hls-proxy?url=${encodeURIComponent(abs)}`;
}

function rewriteUri(raw, base) {
  try {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return raw;
    if (trimmed.startsWith('/api/hls-proxy') || trimmed.includes('/api/hls-proxy?')) {
      return trimmed;
    }
    const u = new URL(trimmed, base);
    // Inherit auth tokens if the segment URL has none but parent playlist does
    if (!u.search && base.search) {
      u.search = base.search;
    }
    return proxyUrl(u.href);
  } catch {
    return raw;
  }
}

function rewritePlaylist(text, sourceUrl) {
  const base = new URL(sourceUrl);
  return text
    .split(/\r?\n/)
    .map((line) => {
      if (!line) return line;
      if (line.startsWith("#")) {
        return line.replace(/URI=("([^"]+)"|'([^']+)'|([^,\s]+))/g, (full, _a, d, s, u) => {
          const val = d || s || u;
          const q = d != null ? '"' : s != null ? "'" : "";
          return `URI=${q}${rewriteUri(val, base)}${q}`;
        });
      }
      return rewriteUri(line, base);
    })
    .join("\n");
}

async function fetchUpstream(url, extra = {}) {
  const origin = new URL(url).origin;
  const referers = [
    "",
    extra.referer,
    `${origin}/`,
    "https://cloudorchestranova.com/",
    "https://vidsrc.pm/",
  ].filter((r, idx, arr) => (r === "" ? true : Boolean(r)) && arr.indexOf(r) === idx);

  let last = null;
  for (const referer of referers) {
    const headers = {
      "User-Agent": UA,
      Accept: "*/*",
    };
    if (referer) {
      headers.Referer = referer;
      headers.Origin = referer.replace(/\/$/, "");
    }
    if (extra.range) headers.Range = extra.range;

    try {
      last = await fetch(url, {
        headers,
        redirect: "follow",
        signal: AbortSignal.timeout(12000),
        cf: { cacheTtl: 86400, cacheEverything: true },
      });
      if (last.ok || last.status === 206) return last;
    } catch {
      /* continue */
    }
  }
  return last;
}

export async function GET(request) {
  // Optional: proxy to full backend if configured
  const backend = process.env.BACKEND_URL;
  if (backend) {
    const url = new URL("/api/hls-proxy", backend.replace(/\/$/, ""));
    request.nextUrl.searchParams.forEach((v, k) => url.searchParams.set(k, v));
    const res = await fetch(url.href, {
      headers: request.headers.get("range") ? { Range: request.headers.get("range") } : {},
    });
    return new Response(res.body, { status: res.status, headers: res.headers });
  }

  const target = request.nextUrl.searchParams.get("url");
  if (!target) return new Response("Missing url", { status: 400 });

  let parsed;
  try {
    parsed = new URL(target);
  } catch {
    return new Response("Invalid url", { status: 400 });
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return new Response("Invalid protocol", { status: 400 });
  }

  const rangeHeader = request.headers.get("range");
  const upstream = await fetchUpstream(parsed.href, {
    referer: request.nextUrl.searchParams.get("referer"),
    range: rangeHeader || undefined,
  });

  if (!upstream || (!upstream.ok && upstream.status !== 206)) {
    return new Response(`Upstream ${upstream?.status || 502}`, {
      status: upstream?.status || 502,
    });
  }

  const ct = upstream.headers.get("content-type") || "";
  const isPlaylist = parsed.pathname.endsWith(".m3u8") || target.includes(".m3u8") || ct.includes("mpegurl");
  const isVtt = parsed.pathname.endsWith(".vtt") || target.includes(".vtt") || ct.includes("text/vtt");
  const isSrt = parsed.pathname.endsWith(".srt") || target.includes(".srt");

  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges",
    "Accept-Ranges": "bytes",
  };

  if (isPlaylist) {
    const text = await upstream.text();
    headers["Content-Type"] = "application/vnd.apple.mpegurl";
    headers["Cache-Control"] = "public, max-age=60, s-maxage=300, stale-while-revalidate=600";
    return new Response(rewritePlaylist(text, parsed.href), { headers });
  }

  if (isVtt || isSrt) {
    headers["Content-Type"] = isSrt ? "application/x-subrip" : "text/vtt; charset=utf-8";
    headers["Cache-Control"] = "public, max-age=86400, s-maxage=604800";
    return new Response(upstream.body, { headers });
  }

  // Media segment: stream directly to player with edge caching
  const isMp4 = parsed.pathname.endsWith(".mp4") || target.includes(".mp4");
  headers["Content-Type"] = isMp4 ? "video/mp4" : "video/mp2t";
  headers["Cache-Control"] = "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400";

  if (upstream.status === 206) {
    const cr = upstream.headers.get("content-range");
    if (cr) headers["Content-Range"] = cr;
    const cl = upstream.headers.get("content-length");
    if (cl) headers["Content-Length"] = cl;
    return new Response(upstream.body, { status: 206, headers });
  }

  return new Response(upstream.body, { headers });
}
