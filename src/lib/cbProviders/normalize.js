// Shared normalization, filtering, proxy wrapping, and ranking for SA7ANI/cb-providers

const BLOCKED_NON_VIDEO_RE = /preview|greenmotors\.club|play4u\.org|sssrr\.org|vercetti\.org|ngcloud\.app/i;

export function inferQuality(raw) {
  const urlStr = String(raw?.url || "").toLowerCase();
  if (/\/2160\/|2160p|4k/i.test(urlStr)) return "4K";
  if (/\/1080\/|1080p/i.test(urlStr)) return "1080p";
  if (/\/720\/|720p/i.test(urlStr)) return "720p";
  if (/\/480\/|480p/i.test(urlStr)) return "480p";
  if (/\/360\/|360p/i.test(urlStr)) return "360p";
  const txt = `${raw?.quality || ""} ${raw?.name || ""} ${raw?.title || ""}`.toLowerCase();
  if (/2160p|4k|uhd/.test(txt)) return "4K";
  if (/1080p|fhd/.test(txt)) return "1080p";
  if (/720p|hd/.test(txt)) return "720p";
  if (/480p/.test(txt)) return "480p";
  if (/360p/.test(txt)) return "360p";
  return "1080p";
}

export function inferLanguage(raw) {
  const txt = `${raw?.name || ""} ${raw?.title || ""} ${raw?.language || ""}`.toLowerCase();
  const hasHindi = /hindi|\bhin\b|🇮🇳|dual audio|multi-audio|multi audio/.test(txt);
  const hasEng = /english|\beng\b|🇬🇧/.test(txt);
  const hasJap = /japanese|\bjpn\b|🇯🇵|sub & dub/.test(txt);

  if (hasHindi && hasEng) return { language: "hi", languageName: "Hindi · Dual Audio" };
  if (hasHindi) return { language: "hi", languageName: "Hindi" };
  if (hasJap && hasEng) return { language: "ja", languageName: "Sub & Dub (Anime)" };
  if (hasJap) return { language: "ja", languageName: "Japanese (Sub)" };
  if (/french|\bfra\b/.test(txt)) return { language: "fr", languageName: "French" };
  if (/multi/.test(txt)) return { language: "multi", languageName: "Multi-Audio" };
  return { language: "und", languageName: "Original Audio" };
}

export function needsProxy(url, headers = {}) {
  if (!url) return false;
  if (headers?.Referer || headers?.referer || headers?.Origin || headers?.origin) return true;
  const u = url.toLowerCase();
  return (
    u.includes(".m3u8") ||
    u.includes("imgcdn") ||
    u.includes("hscow.com") ||
    u.includes("fcxmb.com") ||
    u.includes("aoneroom") ||
    u.includes("hakunaymatata") ||
    u.includes("flixcloud") ||
    u.includes("xin-cdn") ||
    u.includes("workers.dev")
  );
}

export function buildPlayUrl(rawUrl, headers = {}) {
  if (!rawUrl || !rawUrl.startsWith("http")) return rawUrl;
  if (!needsProxy(rawUrl, headers)) return rawUrl;
  const ref = headers.Referer || headers.referer || headers.Origin || headers.origin || "";
  let proxied = `/api/hls-proxy?url=${encodeURIComponent(rawUrl)}`;
  if (ref) proxied += `&referer=${encodeURIComponent(ref)}`;
  return proxied;
}

export function normalizeCbStream(raw, providerId, providerLabel, idx) {
  const rawUrl = String(raw?.url || "").trim();
  if (!rawUrl.startsWith("http")) return null;
  if (/\.html?(\?|$)/i.test(rawUrl) || BLOCKED_NON_VIDEO_RE.test(rawUrl)) return null;

  const headers = raw.headers || {};
  const isM3u8 = /\.m3u8(\?|$)/i.test(rawUrl) || rawUrl.toLowerCase().includes("/hls");
  const isMkv = /\.mkv(\?|$)/i.test(rawUrl) || rawUrl.toLowerCase().includes("flixcloud.cc");
  const quality = inferQuality(raw);
  const { language, languageName } = inferLanguage(raw);
  const labelQuality = quality === "4K" && !isMkv ? "4K" : quality;
  const playUrl = buildPlayUrl(rawUrl, headers);

  const safeTitle = String(raw.name || raw.title || "")
    .replace(/\s+/g, " ")
    .trim();
  const is4kMkv = quality === "4K" && isMkv;

  return {
    id: `cb_${providerId}_${idx}`,
    name: `SATURN [${providerLabel} · ${labelQuality}] · ${languageName}`,
    detail: safeTitle,
    server: "SATURN",
    provider: providerId,
    language,
    languageName,
    quality: labelQuality,
    url: playUrl,
    rawUrl,
    type: is4kMkv ? "fmp4" : isM3u8 ? "hls" : "video",
    format: is4kMkv ? "fmp4" : isM3u8 ? "hls" : "video",
    subtitles: Array.isArray(raw.subtitles) ? raw.subtitles : [],
    audioTracks: [languageName],
    _score:
      (isM3u8 ? 60 : 0) +
      (providerId === "vidrock" ? 38 : 0) +
      (providerId === "anizone" ? 35 : 0) +
      (providerId === "netmirror" ? 32 : 0) +
      (providerId === "moviebox" ? 28 : 0) +
      (providerId === "reanime" ? 20 : 0) +
      (providerId === "4khdhub" ? 18 : 0) +
      (providerId === "animesalt" ? -10 : 0) +
      (quality === "1080p" ? 14 : quality === "720p" ? 10 : quality === "4K" && !isMkv ? 16 : 2) +
      (language === "hi" ? 6 : 0),
  };
}

export function dedupeAndSortStreams(list, limit = 24) {
  const seen = new Set();
  const out = [];
  for (const s of list) {
    if (!s?.rawUrl || seen.has(s.rawUrl)) continue;
    seen.add(s.rawUrl);
    out.push(s);
  }
  out.sort((a, b) => (b._score || 0) - (a._score || 0));
  return out.map(({ _score, ...rest }) => rest).slice(0, limit);
}
