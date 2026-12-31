export const runtime = "edge";
export const dynamic = "force-dynamic";

import { getCastleStreams } from "@/lib/castle";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const FOURK_HOST = "https://4khdhub.one";
const FOURK_HEADERS = {
  "User-Agent": UA,
  "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  "sec-ch-ua": '"Chromium";v="124", "Google Chrome";v="124"',
  "sec-ch-ua-mobile": "?0",
  "sec-ch-ua-platform": '"Windows"',
  "sec-fetch-dest": "document",
  "sec-fetch-mode": "navigate",
  "sec-fetch-site": "none",
  "sec-fetch-user": "?1",
  "upgrade-insecure-requests": "1",
};

// OneTouchTV / Loklok AES Credentials
const ONETOUCH_KEY = new TextEncoder().encode("im72charPasswordofdInitVectorStm");
const ONETOUCH_IV = new TextEncoder().encode("im72charPassword");

const OTTS = [
  { ott: "nf", label: "Netflix" },
  { ott: "pv", label: "Prime Video" },
  { ott: "hs", label: "Hotstar" }
];

const netMirrorHeaders = (ott) => ({
  "ott": ott,
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:136.0) Gecko/20100101 Firefox/136.0 /OS.GatuNewTV v1.0",
  "x-requested-with": "NetmirrorNewTV v1.0",
  "accept": "application/json, text/plain, */*"
});

const streamCache = new Map();
const inFlightHubcloud = new Map();
const MAX_STREAM_CACHE = 500;
const CACHE_TTL_HIT = 2 * 3600 * 1000; // 2 hours
const CACHE_TTL_MISS = 60 * 1000; // 60 seconds
const hubcloudRateMap = new Map();
let hubcloudLastCleanup = Date.now();

function setStreamCache(key, value) {
  if (streamCache.size >= MAX_STREAM_CACHE && !streamCache.has(key)) {
    const oldest = streamCache.keys().next().value;
    if (oldest !== undefined) streamCache.delete(oldest);
  }
  streamCache.set(key, value);
}

function checkHubcloudRateLimit(ip, limit = 45, windowMs = 60000) {
  const now = Date.now();
  if (now - hubcloudLastCleanup > 60000) {
    for (const [k, v] of hubcloudRateMap.entries()) {
      if (now > v.resetAt) hubcloudRateMap.delete(k);
    }
    hubcloudLastCleanup = now;
  }
  let entry = hubcloudRateMap.get(ip);
  if (!entry || now > entry.resetAt) {
    if (hubcloudRateMap.size >= 5000) {
      const oldest = hubcloudRateMap.keys().next().value;
      if (oldest !== undefined) hubcloudRateMap.delete(oldest);
    }
    entry = { count: 1, resetAt: now + windowMs };
    hubcloudRateMap.set(ip, entry);
    return { allowed: true, reset: Math.ceil(windowMs / 1000) };
  }
  entry.count++;
  if (entry.count > limit) {
    return { allowed: false, reset: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { allowed: true, reset: Math.ceil((entry.resetAt - now) / 1000) };
}

async function decryptOneTouch(encoded) {
  try {
    let s = encoded.replace(/-_\./g, "/").replace(/@/g, "+").replace(/\s+/g, "");
    const pad = s.length % 4;
    if (pad !== 0) s += "=".repeat(4 - pad);
    const binary = atob(s);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

    const key = await crypto.subtle.importKey("raw", ONETOUCH_KEY, { name: "AES-CBC" }, false, ["decrypt"]);
    const decrypted = await crypto.subtle.decrypt({ name: "AES-CBC", iv: ONETOUCH_IV }, key, bytes);
    return JSON.parse(new TextDecoder().decode(decrypted));
  } catch {
    return null;
  }
}

function matchOneTouchItem(items, title, type, season = 1, year = null) {
  if (!items || !items.length) return null;
  const cleanTitle = title.toLowerCase().replace(/[:!?\-]/g, " ").replace(/\s+/g, " ").trim();
  const qTokens = cleanTitle.split(/\s+/).filter(Boolean);

  const scored = items.map((item) => {
    const itTitle = (item.title || "").toLowerCase();
    let score = 0;

    // Word boundary token matching
    let matchedTokens = 0;
    for (const token of qTokens) {
      const reg = new RegExp(`(^|[^a-z0-9])${token}([^a-z0-9]|$)`, "i");
      if (reg.test(itTitle)) {
        matchedTokens++;
      }
    }

    if (qTokens.length > 0 && matchedTokens < qTokens.length) {
      return { item, score: -1 };
    }

    score += matchedTokens * 10;

    if (type === "tv") {
      const sNum = parseInt(season, 10);
      const hasExactSeason =
        new RegExp(`(^|[^a-z0-9])(season\\s*${sNum}|s0?${sNum})([^a-z0-9]|$)`, "i").test(itTitle);
      const hasOtherSeason =
        new RegExp(`(^|[^a-z0-9])(season\\s*(?!${sNum}\\b)\\d+|s0?(?!${sNum}\\b)\\d+)([^a-z0-9]|$)`, "i").test(itTitle);

      if (hasExactSeason) {
        score += 50;
      } else if (hasOtherSeason) {
        score -= 100;
      } else if (sNum === 1) {
        score += 15;
      } else {
        score -= 50;
      }
    } else {
      // Movie check: reject title if item has extra leading words (e.g. "Zombie Fight Club" for "Fight Club")
      const normQ = cleanTitle.replace(/[^a-z0-9]/g, "");
      const normIt = itTitle.replace(/\s*\(\d{4}\)/, "").replace(/[^a-z0-9]/g, "");
      if (normIt !== normQ && !normIt.startsWith(normQ)) {
        return { item, score: -1 };
      }
    }

    if (year && itTitle.includes(String(year))) {
      score += 20;
    }

    return { item, score };
  });

  const valid = scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score);
  return valid[0]?.item || null;
}

async function resolveOneTouch({ title, type, season = 1, episode = 1, year = null }) {
  const cleanTitle = title.replace(/[:!?\-]/g, " ").replace(/\s+/g, " ").trim();
  const queries = [];
  if (type === "tv") {
    queries.push(`${cleanTitle} Season ${season}`);
    queries.push(`${title} Season ${season}`);
    queries.push(`${cleanTitle} S${season}`);
    queries.push(`${cleanTitle}`);
  } else {
    queries.push(cleanTitle);
    if (year) queries.push(`${cleanTitle} ${year}`);
  }

  for (const q of queries) {
    try {
      const sRes = await fetch(`https://api3.devcorp.me/vod/search?keyword=${encodeURIComponent(q)}`, {
        headers: { "User-Agent": UA, "Referer": "https://onetouchtv.xyz/" },
        signal: AbortSignal.timeout(6000),
      });
      if (!sRes.ok) continue;
      const sData = await decryptOneTouch(await sRes.text());
      const items = sData?.result || [];
      if (!items.length) continue;

      const matchedItem = matchOneTouchItem(items, title, type, season, year);
      if (!matchedItem) continue;

      const dRes = await fetch(`https://api3.devcorp.me/vod/${matchedItem.id}/detail`, {
        headers: { "User-Agent": UA, "Referer": "https://onetouchtv.xyz/" },
        signal: AbortSignal.timeout(6000),
      });
      if (!dRes.ok) continue;
      const dData = await decryptOneTouch(await dRes.text());
      const episodes = dData?.result?.episodes || [];
      if (!episodes.length) continue;

      const epNum = parseInt(episode, 10);
      const targetEp =
        type === "tv"
          ? episodes.find((e) => parseInt(e.episode, 10) === epNum) ||
            episodes.find((e) => e.playId && parseInt(e.playId, 10) === epNum) ||
            episodes.find((e) => e.id && e.id.endsWith(`-episode-${epNum}`)) ||
            episodes[episodes.length - epNum] ||
            episodes[0]
          : episodes[0];

      if (!targetEp) continue;

      const epRes = await fetch(`https://api3.devcorp.me/vod/${matchedItem.id}/episode/${targetEp.playId}`, {
        headers: { "User-Agent": UA, "Referer": "https://onetouchtv.xyz/" },
        signal: AbortSignal.timeout(6000),
      });
      if (!epRes.ok) continue;
      const epData = await decryptOneTouch(await epRes.text());
      const sources = epData?.result?.sources || [];
      const track = epData?.result?.track || [];
      if (sources.length > 0) {
        return {
          title: matchedItem.title,
          sources,
          track,
        };
      }
    } catch {
      /* try next query */
    }
  }
  return null;
}

function rot13(str) {
  return str.replace(/[a-zA-Z]/g, (c) =>
    String.fromCharCode((c <= "Z" ? 90 : 122) >= (c = c.charCodeAt(0) + 13) ? c : c - 26)
  );
}

function resolveRedirectUrl(html) {
  const m = html.match(/['"]o['"],\s*['"](.*?)['"]/);
  if (!m) return null;
  try {
    const raw = atob(m[1]);
    const raw2 = atob(raw);
    const rotated = rot13(raw2);
    const decoded = atob(rotated);
    const json = JSON.parse(decoded);
    if (json.o) {
      return atob(json.o);
    }
  } catch {
    /* ignore decoding error */
  }
  return null;
}

async function resolveDriveToDirect(driveUrl) {
  try {
    const normDriveUrl = driveUrl.replace(/hubcloud\.(ink|dad|cx|lol|top|rocks|site|buzz|ist)/gi, "hubcloud.mov");
    const hcRes = await fetch(normDriveUrl, { headers: { Referer: normDriveUrl, ...FOURK_HEADERS }, signal: AbortSignal.timeout(6000) });
    if (!hcRes.ok) return null;
    const hcHtml = await hcRes.text();
    const phpMatch = hcHtml.match(/var\s+url\s*=\s*['"]([^'"]+)['"]/i) ||
                     hcHtml.match(/<a\s+[^>]*id=['"]download['"][^>]*href=['"]([^"']+)['"]/i);
    if (!phpMatch) return null;

    let phpUrl = phpMatch[1].startsWith("http") ? phpMatch[1] : `https://${new URL(normDriveUrl).host}/${phpMatch[1].replace(/^\/+/, "")}`;
    phpUrl = phpUrl.replace(/hubcloud\.(ink|dad|cx|lol|top|rocks|site|buzz|ist)/gi, "hubcloud.mov");
    const phpRes = await fetch(phpUrl, {
      headers: { Referer: normDriveUrl, ...FOURK_HEADERS },
      signal: AbortSignal.timeout(6000),
    });
    if (!phpRes.ok) return null;
    const phpHtml = await phpRes.text();

    const genLinks = [...phpHtml.matchAll(/<a\s+[^>]*href=['"]([^"']+)['"][^>]*>(.*?)<\/a>/gis)].map((m) => ({
      href: m[1].replace(/&amp;/g, "&"),
      text: m[2].replace(/<[^>]+>/g, "").trim(),
    })).filter((l) => l.href && !l.href.startsWith("#") && !l.href.includes("telegram") && !l.href.includes("gamerxyt.com"));

    // 1. Direct Cloudflare R2 / Download File / FSL / PixelServer
    const directR2 = genLinks.find(
      (l) =>
        l.href.includes("cloudflarestorage") ||
        l.href.includes("r2.dev") ||
        l.text.includes("Download File") ||
        l.text.includes("PixelServer") ||
        l.text.includes("FSL")
    );
    if (directR2) {
      if (directR2.href.includes("pixeldrain.com/u/")) {
        return directR2.href.replace("pixeldrain.com/u/", "pixeldrain.com/api/file/");
      }
      return directR2.href;
    }

    // 2. Prefer 10Gbps Pixel / Google direct stream
    const worker10G = genLinks.find(
      (l) => l.href.includes("pixel.hubcloud") || l.href.includes("gpdl.hubcloud") || l.text.includes("10Gbps")
    );
    if (worker10G) {
      try {
        const rawUrl = worker10G.href.replace(/&amp;/g, "&");
        const r1 = await fetch(rawUrl, {
          redirect: "manual",
          headers: { Referer: phpUrl, ...FOURK_HEADERS },
          signal: AbortSignal.timeout(6000),
        });
        const loc1 = r1.headers.get("location");
        if (loc1) {
          let directLoc = loc1;
          try {
            const u1 = new URL(loc1);
            if (u1.searchParams.has("link")) {
              directLoc = u1.searchParams.get("link");
            } else {
              const r2 = await fetch(loc1, {
                redirect: "manual",
                headers: { Referer: rawUrl, ...FOURK_HEADERS },
                signal: AbortSignal.timeout(6000),
              });
              const loc2 = r2.headers.get("location");
              if (loc2) {
                const u2 = new URL(loc2);
                directLoc = u2.searchParams.get("link") || loc2;
              }
            }
          } catch {}
          if (directLoc && (directLoc.startsWith("http://") || directLoc.startsWith("https://"))) {
            return directLoc;
          }
        }
      } catch {
        /* continue to next link */
      }
    }

    // 2. Direct workers.dev file
    const workerDirect = genLinks.find(
      (l) => l.href.includes(".workers.dev") && (l.href.includes(".mkv") || l.href.includes(".mp4"))
    );
    if (workerDirect) return workerDirect.href;

    // 3. PixelDrain file
    const pxl = genLinks.find((l) => l.href.includes("pixeldrain"));
    if (pxl) return pxl.href.replace("/u/", "/api/file/");

    return null;
  } catch {
    return null;
  }
}

async function resolveProtectorToDrive(targetUrl) {
  if (targetUrl.includes("hubcloud.") && targetUrl.includes("/drive/")) return targetUrl;
  try {
    const redRes = await fetch(targetUrl, { headers: FOURK_HEADERS, signal: AbortSignal.timeout(6000) });
    if (!redRes.ok) return null;
    const redHtml = await redRes.text();
    const resolved = resolveRedirectUrl(redHtml);
    if (!resolved) return null;
    if (resolved.includes("hubcloud.") && resolved.includes("/drive/")) return resolved;

    // Intermediate hblinks/hubdrive page
    const hRes = await fetch(resolved, { headers: { Referer: targetUrl, ...FOURK_HEADERS }, signal: AbortSignal.timeout(6000) });
    if (hRes.ok) {
      const hHtml = await hRes.text();
      const m = hHtml.match(/href=['"](https?:\/\/[^'"\s>]*(?:hubcloud|hubdrive)\.[^'"\s>]*\/drive\/[^'"\s>]+)['"]/i);
      if (m) return m[1];
    }
  } catch {}
  return null;
}

async function resolve4kHubStreams({ title, year, type = "movie", season = 1, episode = 1, debugLogs = [], probeGm = false }) {
  const candidateResolvers = [
    process.env.HUBCLOUD_RESOLVER_URL,
    "https://4k.4movie.sbs",
  ].filter(Boolean);
  const resolvers = [...new Set(candidateResolvers)];

  for (const externalResolver of resolvers) {
    try {
      debugLogs.push({ step: "external_resolver_start", url: externalResolver });
      const baseResolver = externalResolver.replace(/\/+$/, "");
      const q = new URLSearchParams({
        title,
        ...(year ? { year: String(year) } : {}),
        type,
        season: String(season),
        episode: String(episode),
      });
      const res = await fetch(`${baseResolver}/resolve?${q.toString()}`, {
        signal: AbortSignal.timeout(9000),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.ok && Array.isArray(data.streams) && data.streams.length > 0) {
          debugLogs.push({ step: "external_resolver_hit", url: externalResolver, count: data.streams.length });
          return data.streams.map((s) => ({
            ...s,
            url: (s.type === "fmp4" || s.format === "fmp4" || s.quality === "4K" || s.url?.includes("/stream?"))
              ? s.url
              : `/api/hls-proxy?url=${encodeURIComponent(s.url || s.rawUrl)}`,
            rawUrl: s.rawUrl || s.url,
            type: s.quality === "4K" || s.id === "hubcloud-4k" ? "fmp4" : s.type,
            format: s.quality === "4K" || s.id === "hubcloud-4k" ? "fmp4" : s.format,
          }));
        }
        const protUrl = data.protectorUrl || (Array.isArray(data.protectorUrls) ? data.protectorUrls[0] : null);
        if (protUrl) {
          debugLogs.push({ step: "protector_fallback_start", url: protUrl });
          const driveUrl = await resolveProtectorToDrive(protUrl);
          debugLogs.push({ step: "protector_fallback_drive", driveUrl: driveUrl || null });
          if (driveUrl) {
            const directUrl = await resolveDriveToDirect(driveUrl);
            if (directUrl) {
              return [{
                id: "hubcloud-4k",
                name: "MOON [4K UHD] · Dual Audio Direct",
                server: "MOON",
                language: "hi",
                languageName: "Hindi + English Dual [4K UHD]",
                quality: "4K",
                url: `${baseResolver}/stream?url=${encodeURIComponent(directUrl)}`,
                rawUrl: directUrl,
                type: "fmp4",
                format: "fmp4",
                subtitles: [],
              }];
            }
          }
        }
      }
    } catch (err) {
      debugLogs.push({ step: "external_resolver_error", url: externalResolver, error: err?.message || String(err) });
    }
  }

  const streams = [];
  try {
    const cleanTitle = title.replace(/[:!?\-]/g, " ").replace(/\s+/g, " ").trim();
    const searchUrl = `${FOURK_HOST}/?s=${encodeURIComponent(cleanTitle)}`;
    debugLogs.push({ step: "search_url", url: searchUrl });
    const sRes = await fetch(searchUrl, { headers: FOURK_HEADERS, signal: AbortSignal.timeout(6000) });
    debugLogs.push({ step: "search_status", status: sRes.status });
    if (!sRes.ok) {
      if (probeGm) {
        try {
          const gmProbe = await fetch("https://greenmotors.club/?id=Q1dxTzFnbjhrQm5kMG5lL01tQzcvaS9ZSHY4aVduU240L0VtNmpJblFuajZUbG9MSmJ0M0g0Z1RCbDNsU3BIa3lFUUJUMEJJbDROZ01LdGUyU25uSHc9PQ==", {
            headers: FOURK_HEADERS,
            signal: AbortSignal.timeout(3000),
          });
          debugLogs.push({ step: "edge_greenmotors_probe", status: gmProbe.status, cf: gmProbe.headers.get("cf-mitigated") });
        } catch (e) {
          debugLogs.push({ step: "edge_greenmotors_probe", error: e?.message || String(e) });
        }
      }
      return streams;
    }
    const sHtml = await sRes.text();
    debugLogs.push({ step: "search_html", len: sHtml.length });

    const linkMatches = [...sHtml.matchAll(/<a\s+[^>]*href=['"]([^"']+)['"][^>]*>(.*?)<\/a>/gis)]
      .map((m) => ({
        href: m[1],
        text: m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
      }))
      .filter((l) =>
        (type === "tv" ? l.href.includes("series") : l.href.includes("movie")) &&
        !l.href.includes("/category/") &&
        !l.href.includes("/tag/")
      );

    debugLogs.push({ step: "candidates", count: linkMatches.length, matches: linkMatches.slice(0, 3) });
    if (!linkMatches.length) return streams;

    let matched = linkMatches[0];
    if (year) {
      const yMatch = linkMatches.find((l) => l.text.includes(String(year)));
      if (yMatch) matched = yMatch;
    }
    const postUrl = matched.href.startsWith("http")
      ? matched.href
      : `${FOURK_HOST}${matched.href.startsWith("/") ? "" : "/"}${matched.href}`;
    debugLogs.push({ step: "post_url", url: postUrl });

    const postRes = await fetch(postUrl, { headers: FOURK_HEADERS, signal: AbortSignal.timeout(6000) });
    debugLogs.push({ step: "post_res", status: postRes.status, ok: postRes.ok });
    if (!postRes.ok) return streams;
    const postHtml = await postRes.text();
    debugLogs.push({ step: "post_html", len: postHtml.length });

    if (type === "tv") {
      const epNum = String(episode).padStart(2, "0");
      const patterns = [`Episode-${epNum}`, `Episode-${episode}`, `Episode ${epNum}`, `Episode ${episode}`];
      let targetRedirectUrl = null;
      for (const pat of patterns) {
        const idx = postHtml.indexOf(pat);
        if (idx !== -1) {
          const chunk = postHtml.substring(idx, idx + 1400);
          const m = chunk.match(/href=['"](https?:\/\/[^'"\s>]*(?:greenmotors|hubcloud|gadgetsweb)[^'"\s>]*)['"]/i);
          if (m) {
            targetRedirectUrl = m[1];
            break;
          }
        }
      }
      if (targetRedirectUrl) {
        const driveUrl = await resolveProtectorToDrive(targetRedirectUrl);
        if (driveUrl) {
          const directUrl = await resolveDriveToDirect(driveUrl);
          if (directUrl) {
            streams.push({
              id: "hubcloud-tv-direct",
              name: "HubCloud [1080p] · Dual Audio Direct",
              server: "hubcloud",
              language: "hi",
              languageName: "Hindi + English Dual",
              quality: "1080p",
              url: `/api/hls-proxy?url=${encodeURIComponent(directUrl)}`,
              rawUrl: directUrl,
              type: "video",
              format: "video",
              subtitles: [],
            });
          }
        }
      }
    } else {
      // Movie: Parse sections by file-title
      const parts = postHtml.split(/class=['"]file-title['"][^>]*>/i);
      let fourKLink = null;
      let tenEightyLink = null;

      for (let i = 1; i < parts.length; i++) {
        const fileTitle = parts[i].split("</")[0].trim();
        const chunk = parts[i].substring(0, 2500);
        const m = chunk.match(/href=['"](https?:\/\/[^'"\s>]*(?:greenmotors|hubcloud|gadgetsweb)[^'"\s>]*)['"][^>]*>[\s\S]*?HubCloud/i) ||
                  chunk.match(/href=['"](https?:\/\/[^'"\s>]*(?:greenmotors|hubcloud|gadgetsweb)[^'"\s>]*)['"]/i);
        if (!m) continue;

        const is4K = /2160p|4k\b/i.test(fileTitle);
        const is1080 = /1080p/i.test(fileTitle);

        if (is4K && !fourKLink) {
          fourKLink = { title: fileTitle, url: m[1] };
        } else if (is1080 && !tenEightyLink) {
          tenEightyLink = { title: fileTitle, url: m[1] };
        }
        if (fourKLink && tenEightyLink) break;
      }

      if (fourKLink) {
        const driveUrl = await resolveProtectorToDrive(fourKLink.url);
        if (driveUrl) {
          const directUrl = await resolveDriveToDirect(driveUrl);
          if (directUrl) {
            const streamUrl = externalResolver
              ? `${externalResolver.replace(/\/+$/, "")}/stream?url=${encodeURIComponent(directUrl)}`
              : `/api/hls-proxy?url=${encodeURIComponent(directUrl)}`;
            streams.push({
              id: "hubcloud-4k",
              name: "MOON [4K UHD] · Dual Audio Direct",
              server: "MOON",
              language: "hi",
              languageName: "Hindi + English Dual [4K UHD]",
              quality: "4K",
              url: streamUrl,
              rawUrl: directUrl,
              type: "fmp4",
              format: "fmp4",
              subtitles: [],
            });
          }
        }
      }

      if (tenEightyLink) {
        const driveUrl = await resolveProtectorToDrive(tenEightyLink.url);
        if (driveUrl) {
          const directUrl = await resolveDriveToDirect(driveUrl);
          if (directUrl) {
            streams.push({
              id: "hubcloud-1080p",
              name: "HubCloud [1080p] · Dual Audio Direct",
              server: "hubcloud",
              language: "hi",
              languageName: "Hindi + English Dual",
              quality: "1080p",
              url: `/api/hls-proxy?url=${encodeURIComponent(directUrl)}`,
              rawUrl: directUrl,
              type: "video",
              format: "video",
              subtitles: [],
            });
          }
        }
      }
    }
  } catch (err) {
    console.warn("resolve4kHubStreams error:", err);
  }
  return streams;
}

const NET_STOP_WORDS = new Set(["the", "a", "an", "and", "of", "in", "to", "for", "on", "with", "at", "by", "from", "is", "it", "as"]);

async function resolveNetMirror({ title, year, type, season = 1, episode = 1 }) {
  const cleanTitle = title.replace(/[:!?\-]/g, " ").replace(/\s+/g, " ").trim();
  const searchQueries = [title, cleanTitle].filter(Boolean);

  const normQ = (title || "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
  const qTokens = cleanTitle.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((t) => !NET_STOP_WORDS.has(t));

  for (const { ott, label } of OTTS) {
    for (const q of searchQueries) {
      try {
        const searchRes = await fetch(`https://tv.imgcdn.kim/newtv/search.php?s=${encodeURIComponent(q)}`, {
          headers: netMirrorHeaders(ott),
          signal: AbortSignal.timeout(4000),
        });
        if (!searchRes.ok) continue;
        const searchData = await searchRes.json();
        const results = searchData.searchResult || [];
        if (!results.length) continue;

        const match = results.find((r) => {
          const rTitle = (r.t || "").trim();
          const normR = rTitle.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
          if (normR === normQ) return true;
          const rTokens = new Set(rTitle.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean));
          if (qTokens.length > 0 && qTokens.every((t) => rTokens.has(t))) {
            const ym = rTitle.match(/\b(19\d\d|20\d\d)\b/);
            if (ym && year) {
              const yDiff = Math.abs(Number(ym[1]) - Number(year));
              if (yDiff >= 3) return false;
            }
            return true;
          }
          return false;
        });

        if (!match) continue;

        if (type === "tv") {
          const postRes = await fetch(`https://tv.imgcdn.kim/newtv/post.php?id=${match.id}`, {
            headers: netMirrorHeaders(ott),
            signal: AbortSignal.timeout(4000),
          });
          if (!postRes.ok) continue;
          const postData = await postRes.json();
          const seasons = postData.season || [];

          const seasonMatch =
            seasons.find((s) => s.s.toLowerCase().includes(`season ${season}`)) ||
            seasons.find((s) => s.s.toLowerCase().includes(`s${season}`)) ||
            seasons[season - 1] ||
            seasons[0];

          if (!seasonMatch) continue;

          let epId = null;
          if (postData.episodes && seasonMatch.selected) {
            const ep = postData.episodes.find((e) => parseInt(e.ep, 10) === episode);
            if (ep) epId = ep.id;
          }

          if (!epId) {
            const epRes = await fetch(`https://tv.imgcdn.kim/newtv/episodes.php?id=${seasonMatch.id}`, {
              headers: netMirrorHeaders(ott),
              signal: AbortSignal.timeout(4000),
            });
            if (epRes.ok) {
              const epData = await epRes.json();
              const episodes = epData.episodes || [];
              const ep = episodes.find((e) => parseInt(e.ep, 10) === episode) || episodes[episode - 1];
              if (ep) epId = ep.id;
            }
          }

          if (!epId) continue;

          const playerRes = await fetch(`https://tv.imgcdn.kim/newtv/player.php?id=${epId}`, {
            headers: netMirrorHeaders(ott),
            signal: AbortSignal.timeout(4000),
          });
          if (playerRes.ok) {
            const player = await playerRes.json();
            if (player.video_link) {
              return { ott, label, video_link: player.video_link, title: player.title || match.t };
            }
          }
        } else {
          const playerRes = await fetch(`https://tv.imgcdn.kim/newtv/player.php?id=${match.id}`, {
            headers: netMirrorHeaders(ott),
            signal: AbortSignal.timeout(4000),
          });
          if (playerRes.ok) {
            const player = await playerRes.json();
            if (player.video_link) {
              return { ott, label, video_link: player.video_link, title: player.title || match.t };
            }
          }
        }
      } catch {
        /* try next query/ott */
      }
    }
  }
  return null;
}

const R2_PUBLIC_ORIGIN = "https://pub-15964aa99e424a18929f1fa0521c9cd6.r2.dev";
const R2_CDN_ORIGIN = "https://cdn.4movie.sbs";
const rewriteR2ToCdn = (u) =>
  typeof u === "string" && u.startsWith(R2_PUBLIC_ORIGIN)
    ? R2_CDN_ORIGIN + u.slice(R2_PUBLIC_ORIGIN.length)
    : u;

let selfHostCatalogCache = { data: null, ts: 0 };

async function getSelfHostedEntry(tmdbId, bypassCache = false) {
  const catalogUrl = (process.env.SELFHOST_CATALOG_URL || `${R2_CDN_ORIGIN}/catalog.json`).trim();
  if (!catalogUrl || !tmdbId) return { entry: null, status: !catalogUrl ? "no-env" : "no-id" };
  if (bypassCache || !selfHostCatalogCache.data || Date.now() - selfHostCatalogCache.ts > 60 * 1000) {
    try {
      const r = await fetch(catalogUrl, {
        headers: { "User-Agent": UA },
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      if (r.ok) {
        selfHostCatalogCache = { data: await r.json(), ts: Date.now() };
      } else {
        return { entry: null, status: `http-${r.status}` };
      }
    } catch (err) {
      return { entry: null, status: `err-${err?.name || "fetch"}` };
    }
  }
  const entry = selfHostCatalogCache.data?.[String(tmdbId)] || null;
  return { entry, status: entry ? "hit" : "miss" };
}

export async function GET(request) {
  try {
    const ip =
      request.headers.get("cf-connecting-ip") ||
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "127.0.0.1";
    const rate = checkHubcloudRateLimit(ip, 45, 60000);
    if (!rate.allowed) {
      return Response.json(
        { ok: false, error: "Too many requests", streams: [] },
        {
          status: 429,
          headers: {
            "Retry-After": String(rate.reset),
            "Access-Control-Allow-Origin": "*",
          },
        }
      );
    }

    const { searchParams } = new URL(request.url);
    const tmdbId = searchParams.get("tmdb") || searchParams.get("id");
    const type = searchParams.get("type") === "tv" ? "tv" : "movie";
    const season = parseInt(searchParams.get("season") || "1", 10);
    const episode = parseInt(searchParams.get("episode") || "1", 10);
    let title = (searchParams.get("title") || "").trim();
    let year = searchParams.get("year");
    const isFresh = searchParams.get("fresh") === "1" || searchParams.has("nocache");

    if (!tmdbId && !title) {
      return Response.json({ ok: false, error: "Missing tmdb id or title" }, { status: 400 });
    }

    // 0. Instant Self-Hosted R2 HLS Catalog lookup (if SELFHOST_CATALOG_URL is configured)
    let selfHostStatus = "skip";
    if (tmdbId) {
      const selfKey = type === "tv" ? `tv:${tmdbId}:s${season}:e${episode}` : String(tmdbId);
      const { entry: selfEntry, status } = await getSelfHostedEntry(selfKey, isFresh);
      selfHostStatus = status;
      if (selfEntry?.streams) {
        const edgeUrl = (raw, alt1080) => {
          const u = rewriteR2ToCdn(raw);
          const a = rewriteR2ToCdn(alt1080);
          if (!u || (!u.includes(".r2.dev/") && !u.includes("cdn.4movie.sbs/"))) return u;
          if (a && (a.includes(".r2.dev/") || a.includes("cdn.4movie.sbs/"))) {
            return `/api/hls-proxy?url=${encodeURIComponent(u)}&alt1080=${encodeURIComponent(a.replace(/master\.m3u8$/, "index.m3u8"))}`;
          }
          return u;
        };
        const stream4k = rewriteR2ToCdn(selfEntry.streams["4k"]);
        const stream1080 = rewriteR2ToCdn(selfEntry.streams["1080p"]);
        const selfStreams = [];
        if (stream4k) {
          const playUrl = edgeUrl(stream4k, stream1080);
          selfStreams.push({
            id: "hubcloud-4k",
            name: "MOON [4K UHD] · Self-Hosted Direct",
            server: "MOON",
            language: "en",
            languageName: "English [4K UHD]",
            quality: "4K",
            url: playUrl,
            rawUrl: stream4k,
            type: "hls",
            format: "hls",
            subtitles: [],
          });
        }
        if (stream1080) {
          const playUrl = edgeUrl(stream1080);
          selfStreams.push({
            id: "hubcloud-1080p",
            name: "HubCloud [1080p] · Self-Hosted Direct",
            server: "hubcloud",
            language: "en",
            languageName: "English [1080p]",
            quality: "1080p",
            url: playUrl,
            rawUrl: stream1080,
            type: "hls",
            format: "hls",
            subtitles: [],
          });
        }
        if (selfStreams.length > 0) {
          return Response.json(
            { ok: true, postTitle: selfEntry.title || title || "", streams: selfStreams, fromSelfHost: true },
            {
              headers: {
                "Access-Control-Allow-Origin": "*",
                "Cache-Control": "public, max-age=60, s-maxage=120",
                "X-SelfHost-Status": selfHostStatus,
              },
            }
          );
        }
      }
    }

    const cacheKey = `${type}:${tmdbId || title}:${season}:${episode}`;
    const cached = isFresh ? null : streamCache.get(cacheKey);
    if (cached && cached.miss && Date.now() - cached.at < CACHE_TTL_MISS) {
      return Response.json(
        { ok: false, error: "No direct streams resolved", streams: [], fromCache: true },
        { status: 200, headers: { "Access-Control-Allow-Origin": "*" } }
      );
    }
    if (cached && Date.now() - cached.at < CACHE_TTL_HIT && cached.streams?.length) {
      const externalResolver = process.env.HUBCLOUD_RESOLVER_URL || "https://4k.4movie.sbs";
      const formattedCachedStreams = cached.streams.map((s) => {
        if (s.type !== "hls" && (s.quality === "4K" || s.id === "hubcloud-4k" || s.type === "fmp4")) {
          const directRaw = s.rawUrl || (s.url?.includes("/stream?url=") ? decodeURIComponent(s.url.split("/stream?url=")[1]) : s.url);
          return {
            ...s,
            quality: "4K",
            type: "fmp4",
            format: "fmp4",
            url: externalResolver ? `${externalResolver.replace(/\/+$/, "")}/stream?url=${encodeURIComponent(directRaw)}` : directRaw,
            rawUrl: directRaw,
          };
        }
        return s;
      });
      return Response.json(
        { ok: true, postTitle: cached.postTitle, streams: formattedCachedStreams, fromCache: true },
        {
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "public, max-age=900, s-maxage=3600",
          },
        }
      );
    }

    // Deduplicate concurrent upstream scrapes for the exact same title/episode
    const runResolve = async () => {

    // 1. Resolve title & year from TMDB if not provided
    const tmdbApiKey = process.env.TMDB_API_KEY;
    if ((!title || !year) && tmdbId && tmdbApiKey) {
      try {
        const tmdbRes = await fetch(
          `https://api.themoviedb.org/3/${type === "tv" ? "tv" : "movie"}/${tmdbId}?api_key=${encodeURIComponent(tmdbApiKey)}`,
          { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(6000) }
        );
        if (tmdbRes.ok) {
          const data = await tmdbRes.json();
          if (!title) title = data.title || data.name || "";
          if (!year) {
            const dateStr = data.release_date || data.first_air_date || "";
            year = dateStr.split("-")[0];
          }
        }
      } catch {
        /* proceed with existing title */
      }
    }

    if (!title) {
      return Response.json({ ok: false, error: "Media title could not be resolved", streams: [] }, { status: 200 });
    }

    const streams = [];
    let postTitle = title;

    // 1. Primary Provider: NetMirror (Multi-Audio HLS - Netflix, Prime, Hotstar)
    try {
      const nm = await resolveNetMirror({ title, year, type, season, episode });
      if (nm && nm.video_link) {
        postTitle = nm.title || title;
        const proxyMasterUrl = `/api/hls-proxy?url=${encodeURIComponent(nm.video_link)}&referer=https%3A%2F%2Fnet52.cc`;

        let audioTracks = [];
        let subTracks = [];
        try {
          const mRes = await fetch(nm.video_link, {
            headers: { Referer: "https://net52.cc", "User-Agent": UA },
            signal: AbortSignal.timeout(4000),
          });
          if (mRes.ok) {
            const mText = await mRes.text();
            audioTracks = [...mText.matchAll(/#EXT-X-MEDIA:TYPE=AUDIO.*?LANGUAGE="([^"]+)".*?NAME="([^"]+)".*?URI="([^"]+)"/g)]
              .map((m) => ({ lang: m[1].toLowerCase(), name: m[2], uri: m[3] }));
            subTracks = [...mText.matchAll(/#EXT-X-MEDIA:TYPE=SUBTITLES.*?NAME="([^"]+)".*?LANGUAGE="([^"]+)".*?URI="([^"]+)"/g)]
              .map((m) => ({ label: m[1], lang: m[2].toLowerCase(), url: `/api/hls-proxy?url=${encodeURIComponent(m[3])}&referer=https%3A%2F%2Fnet52.cc` }));
          }
        } catch {
          /* proceed */
        }

        const primaryLangDesc = audioTracks.length
          ? audioTracks.map((a) => a.name.replace(/^\d+\.\s*/, "").replace(/^\[\d+\]\s*/, "")).slice(0, 3).join(", ")
          : "Multi-Audio";

        streams.push({
          id: "netmirror-auto",
          name: `MOON [${nm.label}] · 1080p`,
          server: "MOON",
          language: "hi",
          languageName: `Multi-Audio (${primaryLangDesc})`,
          quality: "1080p",
          url: proxyMasterUrl,
          rawUrl: nm.video_link,
          type: "hls",
          format: "hls",
          subtitles: subTracks,
        });

        for (const a of audioTracks) {
          const cleanName = a.name.replace(/^\d+\.\s*/, "").replace(/^\[\d+\]\s*/, "");
          const langCode = a.lang.slice(0, 2);
          streams.push({
            id: `netmirror-${a.lang}`,
            name: `MOON [${cleanName}] · 1080p`,
            server: "MOON",
            language: langCode,
            languageName: cleanName,
            quality: "1080p",
            url: `${proxyMasterUrl}&audio=${encodeURIComponent(a.lang)}`,
            rawUrl: a.uri,
            type: "hls",
            format: "hls",
            subtitles: subTracks,
          });
        }
      }
    } catch {
      /* proceed to OneTouch / HubCloud */
    }

    // 2. Secondary Provider: OneTouchTV
    if (!streams.length) {
      try {
        const ot = await resolveOneTouch({ title, type, season, episode, year });
        if (ot && ot.sources && ot.sources.length > 0) {
          const mainSource = ot.sources.find((s) => s.url) || ot.sources[0];
          if (mainSource?.url && !mainSource.url.includes("hitv.ltd")) {
            postTitle = ot.title || title;
            const proxyUrl = `/api/hls-proxy?url=${encodeURIComponent(mainSource.url)}`;

            const subTracks = (ot.track || [])
              .filter((t) => t.file)
              .map((t) => ({
                label: t.name || t.code || "Subtitle",
                lang: (t.code || "en").toLowerCase(),
                url: `/api/hls-proxy?url=${encodeURIComponent(t.file)}`,
              }));

            const hasHindi = subTracks.some((s) => s.lang === "hi");
            const hasEng = subTracks.some((s) => s.lang === "en");
            const langBadge = hasHindi && hasEng ? "Hindi Subs + Multi-Lang" : (hasHindi ? "Hindi Subs" : "Multi-Subtitles");

            streams.push({
              id: "onetouch-hls",
              name: `MOON Direct Stream · 1080p`,
              server: "MOON",
              language: hasHindi ? "hi" : "en",
              languageName: langBadge,
              quality: "1080p",
              url: proxyUrl,
              rawUrl: mainSource.url,
              type: "hls",
              format: "hls",
              subtitles: subTracks,
            });
          }
        }
      } catch {
        /* proceed to fallbacks */
      }
    }

    // 4. HubCloud 4K UHD & Direct Video Scraper
    const debugLogs = [];
    try {
      const fourKStreams = await resolve4kHubStreams({ title, year, type, season, episode, debugLogs, probeGm: searchParams.get("debug") === "1" });
      if (fourKStreams && fourKStreams.length > 0) {
        // Place true 4K direct streams at top priority
        streams.unshift(...fourKStreams);
      }
    } catch (err) {
      debugLogs.push({ step: "outer_catch", error: err?.message || String(err) });
    }

    // 5. Direct Multi-Audio Fallback Provider: Castle Multi-Audio
    if (!streams.length) {
      try {
        const castleStreams = await getCastleStreams({
          tmdbId,
          type,
          season,
          episode,
          title,
          year,
        });
        if (castleStreams && castleStreams.length > 0) {
          for (const cs of castleStreams) {
            streams.push({
              ...cs,
              name: cs.name.replace(/^Castle\s*/, "Multi-Audio "),
            });
          }
        }
      } catch {
        /* continue */
      }
    }

    if (!streams.length) {
      setStreamCache(cacheKey, { at: Date.now(), postTitle: "", streams: [], miss: true });
      return { ok: false, error: "No direct streams resolved", streams: [], ...(searchParams.get("debug") === "1" ? { debugLogs } : {}) };
    }

    setStreamCache(cacheKey, { at: Date.now(), postTitle, streams });
    return { ok: true, postTitle, streams, ...(searchParams.get("debug") === "1" ? { debugLogs } : {}) };
    }; // end runResolve

    let payload;
    if (!isFresh && inFlightHubcloud.has(cacheKey)) {
      payload = await inFlightHubcloud.get(cacheKey);
    } else {
      const p = runResolve().finally(() => {
        if (inFlightHubcloud.get(cacheKey) === p) inFlightHubcloud.delete(cacheKey);
      });
      if (!isFresh) inFlightHubcloud.set(cacheKey, p);
      payload = await p;
    }

    if (!payload.ok) {
      return Response.json(payload, { status: 200, headers: { "Access-Control-Allow-Origin": "*" } });
    }
    return Response.json(payload, {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "public, max-age=900, s-maxage=3600, stale-while-revalidate=1800",
      },
    });
  } catch (err) {
    return Response.json({ ok: false, error: err?.message || "Internal error" }, { status: 500, headers: { "Access-Control-Allow-Origin": "*" } });
  }
}
