export const runtime = "edge";
export const dynamic = "force-dynamic";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

function proxyUrl(abs) {
  return `/api/hls-proxy?url=${encodeURIComponent(abs)}`;
}

function rewriteUri(raw, base) {
  try {
    return proxyUrl(new URL(raw, base).href);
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
  const referers = [
    extra.referer,
    "https://cloudorchestranova.com/",
    "https://vidsrc.pm/",
    "https://vidsrcme.ru/",
    `${new URL(url).origin}/`,
  ].filter(Boolean);

  let last = null;
  const seen = new Set();
  for (const referer of referers) {
    if (seen.has(referer)) continue;
    seen.add(referer);
    const headers = {
      "User-Agent": UA,
      Referer: referer,
      Origin: referer.replace(/\/$/, ""),
      Accept: "*/*",
    };
    if (extra.range) headers.Range = extra.range;
    last = await fetch(url, { headers, redirect: "follow", cache: "no-store" });
    if (last.ok || last.status === 206) return last;
  }
  return last;
}

function sniffMime(bytes, ct, path = "") {
  if (bytes[0] === 0x47) return "video/mp2t";
  let box = "";
  if (bytes.length > 8) {
    box = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
  }
  if (box === "ftyp" || box === "moof" || box === "sidx" || box === "styp") {
    return "video/mp4";
  }
  if (/\.(jpg|jpeg|png|webp)($|\?)/i.test(path)) {
    return "video/mp2t";
  }
  if (bytes.length === 16) return "application/octet-stream";
  if (ct && !ct.includes("text/html") && !ct.includes("application/json")) return ct;
  return "application/octet-stream";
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

  const ct = (upstream.headers.get("content-type") || "").toLowerCase();
  const buf = new Uint8Array(await upstream.arrayBuffer());
  const peek = new TextDecoder().decode(buf.subarray(0, 16));
  const isPlaylist = peek.startsWith("#EXTM3U");
  const isVtt = peek.startsWith("WEBVTT") || parsed.pathname.endsWith(".vtt");
  const isSrt = parsed.pathname.endsWith(".srt");

  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges",
    "Cache-Control": "no-store",
    "Accept-Ranges": "bytes",
  };

  if (isPlaylist) {
    headers["Content-Type"] = "application/vnd.apple.mpegurl";
    return new Response(rewritePlaylist(new TextDecoder().decode(buf), parsed.href), { headers });
  }

  if (isVtt || isSrt) {
    headers["Content-Type"] = isSrt ? "application/x-subrip" : "text/vtt; charset=utf-8";
    return new Response(buf, { headers });
  }

  const mime = sniffMime(buf, ct, parsed.pathname);
  headers["Content-Type"] = mime;
  headers["Content-Length"] = String(buf.length);

  if (upstream.status === 206) {
    const cr = upstream.headers.get("content-range");
    if (cr) headers["Content-Range"] = cr;
    return new Response(buf, { status: 206, headers });
  }

  return new Response(buf, { headers });
}
