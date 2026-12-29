export const runtime = "edge";
export const dynamic = "force-dynamic";

const ALLOWED_EMBED_HOSTS = new Set([
  "cinesrc.st",
  "vidrock.net",
  "vidlink.pro",
  "vidbolt.st",
  "vidbolt.xyz",
  "embed.vidrift.net",
  "vidrift.net",
  "player.vidzee.wtf",
  "vidsrc.su",
  "autoembed.me",
  "vidsrc.to",
  "player.vidqueen.st",
  "atlantic.st",
  "www.vidy.st",
  "vidy.st",
  "vidapi.site",
  "www.2embed.cc",
  "2embed.cc",
  "www.viduki.net",
  "viduki.net",
]);

const TITLE_ERR_RE = /\b(?:media not found|movie not found|404|not found|application error|unavailable|error)\b/i;
const BODY_ERR_RE = /\b(?:media not found|movie not found|content unavailable|no available servers|unknown title|video not found)\b/i;

function jsonResp(payload, status = 200, maxAge = 60) {
  return Response.json(payload, {
    status,
    headers: {
      "Cache-Control": maxAge > 0 ? `public, max-age=${maxAge}, s-maxage=${maxAge}` : "no-store",
      "Access-Control-Allow-Origin": "*",
    },
  });
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const target = searchParams.get("url") || "";
  let parsed;
  try {
    parsed = new URL(target);
  } catch {
    return jsonResp({ ok: false, reason: "invalid_url" }, 400, 0);
  }

  const host = parsed.hostname.toLowerCase();
  if ((parsed.protocol !== "https:" && parsed.protocol !== "http:") || !ALLOWED_EMBED_HOSTS.has(host)) {
    return jsonResp({ ok: false, reason: "forbidden_host" }, 403, 0);
  }

  try {
    const res = await fetch(parsed.href, {
      method: "GET",
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36",
        Referer: "https://4movie.sbs/",
        Accept: "text/html,application/xhtml+xml,*/*;q=0.8",
        "Sec-Fetch-Dest": "iframe",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "cross-site",
      },
      signal: AbortSignal.timeout(4000),
    });

    // Check Cloudflare/bot challenges (403/429/503) BEFORE X-Frame-Options,
    // because Cloudflare's own 403 challenge page sends X-Frame-Options: SAMEORIGIN.
    if (res.status === 403 || res.status === 429 || res.status === 503) {
      return jsonResp({ ok: true, status: res.status, challenged: true }, 200, 60);
    }

    const xfo = String(res.headers.get("x-frame-options") || "").toLowerCase();
    if (xfo.includes("deny") || xfo.includes("sameorigin")) {
      return jsonResp({ ok: false, status: res.status, reason: "frame_blocked" }, 200, 300);
    }

    if (res.status === 404 || res.status === 410) {
      return jsonResp({ ok: false, status: res.status, reason: "not_found" }, 200, 120);
    }

    if (res.status >= 500) {
      return jsonResp({ ok: false, status: res.status, reason: "http_error" }, 200, 60);
    }

    const html = (await res.text()).slice(0, 48000);
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = (titleMatch?.[1] || "").replace(/\s+/g, " ").trim();

    if (TITLE_ERR_RE.test(title)) {
      return jsonResp({ ok: false, status: res.status, reason: "not_found", title }, 200, 120);
    }

    // 2embed serves generic "2Embed.cc - Player" title when TMDB ID has no media
    if (host.includes("2embed.cc") && /^2embed\.cc\s*-\s*player$/i.test(title)) {
      return jsonResp({ ok: false, status: res.status, reason: "not_found", title }, 200, 120);
    }

    // Strip inline scripts & styles so JS error-message constants (e.g. vidapi) do not false-positive
    const visibleText = html
      .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    if (BODY_ERR_RE.test(visibleText)) {
      return jsonResp({ ok: false, status: res.status, reason: "not_found", title }, 200, 120);
    }

    return jsonResp({ ok: true, status: res.status, title }, 200, 180);
  } catch (err) {
    return jsonResp(
      { ok: false, reason: "unreachable", error: err?.name || "fetch_failed" },
      200,
      30
    );
  }
}
