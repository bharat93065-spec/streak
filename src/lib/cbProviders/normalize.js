// Shared normalization, filtering, proxy wrapping, and ranking for SA7ANI/cb-providers

const BLOCKED_NON_VIDEO_RE = /preview|greenmotors\.club|play4u\.org|sssrr\.org|vercetti\.org|ngcloud\.app/i;

export function inferQuality(raw) {
  const urlStr = String(raw?.url || "").toLowerCase();
  if (/\/2160\/|(?:^|[/._-])(?:2160p|4k)(?:$|[/._-])/i.test(urlStr)) return "4K";
  if (/\/1080\/|(?:^|[/._-])1080p(?:$|[/._-])/i.test(urlStr)) return "1080p";
  if (/\/720\/|(?:^|[/._-])720p(?:$|[/._-])/i.test(urlStr)) return "720p";
  if (/\/480\/|(?:^|[/._-])480p(?:$|[/._-])/i.test(urlStr)) return "480p";
  if (/\/360\/|(?:^|[/._-])360p(?:$|[/._-])/i.test(urlStr)) return "360p";
  const txt = `${raw?.quality || ""} ${raw?.name || ""} ${raw?.title || ""}`.toLowerCase();
  if (/2160p|4k|uhd/.test(txt)) return "4K";
  if (/1080p|fhd/.test(txt)) return "1080p";
  if (/720p|hd/.test(txt)) return "720p";
  if (/480p/.test(txt)) return "480p";
  if (/360p/.test(txt)) return "360p";
  return "1080p";
}

const LANGUAGE_RULES = [
  { re: /\bhindi|\bhin\b|🇮🇳/i, code: "hi", name: "Hindi" },
  { re: /\btamil|\btam\b/i, code: "ta", name: "Tamil" },
  { re: /\btelugu|\btel\b/i, code: "te", name: "Telugu" },
  { re: /\bmalayalam|\bmal\b/i, code: "ml", name: "Malayalam" },
  { re: /\bkannada|\bkan\b/i, code: "kn", name: "Kannada" },
  { re: /\bbengali|\bbeng?\b/i, code: "bn", name: "Bengali" },
  { re: /\bmarathi|\bmar\b/i, code: "mr", name: "Marathi" },
  { re: /\benglish|\beng\b|🇬🇧|🇺🇸/i, code: "en", name: "English" },
  { re: /\bjapanese|\bjap\b|\bjpn\b|🇯🇵/i, code: "ja", name: "Japanese" },
  { re: /\bkorean|\bkor\b|🇰🇷/i, code: "ko", name: "Korean" },
  { re: /\bspanish|\bspa\b|\besp\b/i, code: "es", name: "Spanish" },
  { re: /\bfrench|\bfra\b/i, code: "fr", name: "French" },
  { re: /\bgerman|\bger\b|\bdeu\b/i, code: "de", name: "German" },
  { re: /\bchinese|\bmandarin|\bchi\b/i, code: "zh", name: "Chinese" },
];

export function inferLanguage(raw) {
  const explicitLang = String(raw?.language || "").trim();
  const txt = `${explicitLang} ${raw?.name || ""} ${raw?.title || ""}`.toLowerCase();
  const isDual = /dual[- ]?audio|multi[- ]?audio|multi audio/.test(txt);
  const hasHindi = /\bhindi|\bhin\b|🇮🇳/.test(txt);
  const hasEng = /\benglish|\beng\b|🇬🇧/.test(txt);
  const hasJap = /\bjapanese|\bjap\b|\bjpn\b|🇯🇵/.test(txt);
  const isSub = /\[\s*japanese\s*sub\s*\]|\[sub\]|\(sub\)|sub\s*&\s*dub/i.test(txt);

  if (hasHindi && (hasEng || isDual)) return { language: "hi", languageName: "Hindi · Dual Audio" };
  if (hasJap && isSub) {
    return { language: "ja", languageName: hasEng ? "Sub & Dub (Anime)" : "Japanese (Sub)" };
  }
  for (const rule of LANGUAGE_RULES) {
    if (rule.re.test(txt)) return { language: rule.code, languageName: rule.name };
  }
  if (/multi/.test(txt)) return { language: "multi", languageName: "Multi-Audio" };
  if (explicitLang) return { language: explicitLang.slice(0, 8).toLowerCase(), languageName: explicitLang };
  return { language: "und", languageName: "Original Audio" };
}

export function needsProxy(url, headers = {}) {
  if (!url) return false;
  const u = url.toLowerCase();
  // hscow.com and fcxmb.com serve Access-Control-Allow-Origin: * without checking Referer;
  // streaming them directly from browser avoids single-origin proxy hops and rate limits.
  if (u.includes("hscow.com") || u.includes("fcxmb.com")) return false;
  if (headers?.Referer || headers?.referer || headers?.Origin || headers?.origin) return true;
  return (
    u.includes(".m3u8") ||
    u.includes("imgcdn") ||
    u.includes("planetaryodyssey") ||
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
  const urlLower = rawUrl.toLowerCase();
  const isM3u8 =
    /\.m3u8(\?|$)/i.test(rawUrl) ||
    urlLower.includes("/hls") ||
    urlLower.includes("/m3u8") ||
    raw?.type === "m3u8" ||
    raw?.format === "m3u8";
  const isMkv = /\.mkv(\?|$)/i.test(rawUrl) || urlLower.includes("flixcloud.cc");
  const quality = inferQuality(raw);
  const { language, languageName } = inferLanguage(raw);
  const labelQuality = quality === "4K" && !isMkv ? "4K" : quality;
  const playUrl = buildPlayUrl(rawUrl, headers);

  const safeTitle = String(raw.name || raw.title || "")
    .replace(/\s+/g, " ")
    .trim();
  const is4kMkv = quality === "4K" && isMkv;
  const isHevcMkv = isMkv && /\b(?:x265|hevc|h\.?265|10-?bit)\b/i.test(safeTitle);
  const isAvc = /\b(?:x264|avc|h\.?264)\b/i.test(safeTitle);
  const normalizedSubs = Array.isArray(raw.subtitles)
    ? raw.subtitles
        .map((sub) => {
          const sUrl = sub?.url || sub?.file || "";
          if (!sUrl) return null;
          const sName = sub?.name || sub?.label || sub?.language || "Subtitle";
          return {
            ...sub,
            url: sUrl,
            name: sName,
            label: sName,
            language: sub?.language || "en",
          };
        })
        .filter(Boolean)
    : [];

  return {
    id: `cb_${providerId}_${idx}`,
    name: `STAR [${providerLabel} · ${labelQuality}] · ${languageName}`,
    detail: safeTitle,
    server: "STAR",
    provider: providerId,
    language,
    languageName,
    quality: labelQuality,
    url: playUrl,
    rawUrl,
    type: is4kMkv ? "fmp4" : isM3u8 ? "hls" : "video",
    format: is4kMkv ? "fmp4" : isM3u8 ? "hls" : "video",
    subtitles: normalizedSubs,
    audioTracks: [languageName],
    _score:
      (isM3u8 ? 60 : 0) +
      (isHevcMkv ? -40 : isAvc ? 12 : 0) +
      (providerId === "anikage" ? 42 : 0) +
      (providerId === "anizen" ? 40 : 0) +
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
