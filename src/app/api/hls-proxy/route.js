export const runtime = "edge";
export const dynamic = "force-dynamic";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

const LANG_MAP = {
  hi: "hin", en: "eng", ta: "tam", te: "tel",
  ml: "mal", kn: "kan", bn: "ben", mr: "mar",
  pa: "pan", es: "spa", fr: "fra", de: "deu",
  it: "ita", pt: "por", ru: "rus", ja: "jpn",
  ko: "kor", zh: "zho", ar: "ara", tr: "tur",
  ost: "eng", und: "und", original: "eng",
};

function mpegTsCrc32(data, start, end) {
  let crc = 0xffffffff;
  for (let i = start; i < end; i++) {
    const byte = data[i];
    for (let j = 0; j < 8; j++) {
      const bit = ((byte >> (7 - j)) & 1) === 1;
      const c31 = ((crc >> 31) & 1) === 1;
      crc = (crc << 1) >>> 0;
      if (c31 ^ bit) {
        crc = (crc ^ 0x04c11db7) >>> 0;
      }
    }
  }
  return crc;
}

function selectAudioTrackInTs(data, targetLang, targetAudioIndex = null) {
  if (data.length < 188 * 2) return data;
  const target3 = targetLang ? (LANG_MAP[targetLang.toLowerCase()] || targetLang.toLowerCase()).slice(0, 3) : null;
  const numIndex = targetAudioIndex != null && !isNaN(Number(targetAudioIndex)) ? Number(targetAudioIndex) : null;

  let pmtPid = null;
  const searchLimit = Math.min(data.length, 188 * 40);
  for (let i = 0; i < searchLimit; i += 188) {
    if (data[i] !== 0x47) continue;
    const pid = ((data[i + 1] & 0x1f) << 8) | data[i + 2];
    if (pid === 0) {
      let offset = i + 4;
      if ((data[i + 1] & 0x40) !== 0) offset += data[offset] + 1;
      if (offset + 12 <= i + 188) {
        pmtPid = ((data[offset + 10] & 0x1f) << 8) | data[offset + 11];
      }
      break;
    }
  }
  if (!pmtPid) return data;

  for (let i = 0; i < searchLimit; i += 188) {
    if (data[i] !== 0x47) continue;
    const pid = ((data[i + 1] & 0x1f) << 8) | data[i + 2];
    if (pid === pmtPid) {
      let offset = i + 4;
      if ((data[i + 1] & 0x40) !== 0) offset += data[offset] + 1;
      if (offset + 12 > i + 188) break;
      const sectionLength = ((data[offset + 1] & 0x0f) << 8) | data[offset + 2];
      const progInfoLen = ((data[offset + 10] & 0x0f) << 8) | data[offset + 11];
      const esStart = offset + 12 + progInfoLen;
      const tableEnd = offset + 3 + sectionLength - 4;
      if (tableEnd > i + 188 || esStart >= tableEnd) break;

      const streams = [];
      let cur = esStart;
      while (cur < tableEnd) {
        const type = data[cur];
        const esPid = ((data[cur + 1] & 0x1f) << 8) | data[cur + 2];
        const esInfoLen = ((data[cur + 3] & 0x0f) << 8) | data[cur + 4];
        const totalLen = 5 + esInfoLen;
        if (cur + totalLen > tableEnd) break;

        let lang = "";
        for (let d = cur + 5; d < cur + totalLen; ) {
          const tag = data[d];
          const len = data[d + 1];
          if (tag === 0x0a && len >= 4) {
            lang = String.fromCharCode(data[d + 2], data[d + 3], data[d + 4]).toLowerCase();
          }
          d += 2 + len;
        }
        const isAudio = type === 0x0f || type === 0x03 || type === 0x04 || type === 0x81 || type === 0x87 || type === 0x11;
        streams.push({ type, esPid, lang, isAudio, bytes: data.slice(cur, cur + totalLen) });
        cur += totalLen;
      }

      const audioStreams = streams.filter((s) => s.isAudio);
      if (audioStreams.length <= 1) break;

      let targetAudio = null;
      if (target3) {
        targetAudio = audioStreams.find((s) => s.lang === target3 || s.lang.startsWith(target3.slice(0, 2)));
      }
      if (!targetAudio && numIndex != null && numIndex >= 0 && numIndex < audioStreams.length) {
        targetAudio = audioStreams[numIndex];
      }
      if (!targetAudio) break;

      const nonAudio = streams.filter((s) => !s.isAudio);
      const otherAudios = audioStreams.filter((s) => s !== targetAudio);

      // Mask other audio streams as private data (0x06) so demuxers only detect and decode targetAudio
      for (const s of otherAudios) {
        s.bytes[0] = 0x06;
      }

      const reordered = [...nonAudio, targetAudio, ...otherAudios];

      let writePos = esStart;
      for (const s of reordered) {
        data.set(s.bytes, writePos);
        writePos += s.bytes.length;
      }

      const newCrc = mpegTsCrc32(data, offset, tableEnd);
      data[tableEnd] = (newCrc >>> 24) & 0xff;
      data[tableEnd + 1] = (newCrc >>> 16) & 0xff;
      data[tableEnd + 2] = (newCrc >>> 8) & 0xff;
      data[tableEnd + 3] = newCrc & 0xff;
      break;
    }
  }
  return data;
}

function proxyUrl(abs, audio, referer, audioIndex) {
  if (!abs) return abs;
  const audioParam = audio ? `&audio=${encodeURIComponent(audio)}` : "";
  const refererParam = referer ? `&referer=${encodeURIComponent(referer)}` : "";
  const idxParam = audioIndex != null && audioIndex !== "" ? `&audioIndex=${encodeURIComponent(audioIndex)}` : "";
  if (abs.startsWith('/api/hls-proxy') || abs.includes('/api/hls-proxy?')) {
    let res = abs;
    if (audio && !res.includes('&audio=')) res += audioParam;
    if (referer && !res.includes('&referer=')) res += refererParam;
    if (audioIndex != null && audioIndex !== "" && !res.includes('&audioIndex=')) res += idxParam;
    return res;
  }
  return `/api/hls-proxy?url=${encodeURIComponent(abs)}${audioParam}${refererParam}${idxParam}`;
}

function rewriteUri(raw, base, audio, referer, audioIndex) {
  try {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return raw;
    if (trimmed.startsWith('/api/hls-proxy') || trimmed.includes('/api/hls-proxy?')) {
      const audioParam = audio ? `&audio=${encodeURIComponent(audio)}` : "";
      const refererParam = referer ? `&referer=${encodeURIComponent(referer)}` : "";
      const idxParam = audioIndex != null && audioIndex !== "" ? `&audioIndex=${encodeURIComponent(audioIndex)}` : "";
      let res = trimmed;
      if (audio && !res.includes('&audio=')) res += audioParam;
      if (referer && !res.includes('&referer=')) res += refererParam;
      if (audioIndex != null && audioIndex !== "" && !res.includes('&audioIndex=')) res += idxParam;
      return res;
    }
    const u = new URL(trimmed, base);
    // Inherit auth tokens if the segment URL has none but parent playlist does
    if (!u.search && base.search) {
      u.search = base.search;
    }
    return proxyUrl(u.href, audio, referer, audioIndex);
  } catch {
    return raw;
  }
}

function rewritePlaylist(text, sourceUrl, audio, referer, audioIndex) {
  const base = new URL(sourceUrl);
  let defaultAudioAssigned = false;
  return text
    .split(/\r?\n/)
    .map((line) => {
      if (!line) return line;
      if (line.startsWith("#EXT-X-MEDIA:TYPE=AUDIO")) {
        // Enforce single default audio track to eliminate overlapping audio
        if (audio) {
          const target3 = (LANG_MAP[audio.toLowerCase()] || audio.toLowerCase()).slice(0, 3);
          const langMatch = line.match(/LANGUAGE="([^"]+)"/i);
          const isTarget = langMatch && langMatch[1].toLowerCase().startsWith(target3.slice(0, 2));
          if (isTarget) {
            line = line.replace(/DEFAULT=(YES|NO)/i, 'DEFAULT=YES').replace(/AUTOSELECT=(YES|NO)/i, 'AUTOSELECT=YES');
            defaultAudioAssigned = true;
          } else {
            line = line.replace(/DEFAULT=(YES|NO)/i, 'DEFAULT=NO').replace(/AUTOSELECT=(YES|NO)/i, 'AUTOSELECT=NO');
          }
        } else {
          // If no specific audio requested, ensure ONLY ONE audio track has DEFAULT=YES
          if (/DEFAULT=YES/i.test(line)) {
            if (!defaultAudioAssigned) {
              defaultAudioAssigned = true;
            } else {
              line = line.replace(/DEFAULT=YES/i, 'DEFAULT=NO');
            }
          }
        }
        return line.replace(/URI=("([^"]+)"|'([^']+)'|([^,\s]+))/g, (full, _a, d, s, u) => {
          const val = d || s || u;
          const q = d != null ? '"' : s != null ? "'" : "";
          return `URI=${q}${rewriteUri(val, base, audio, referer, audioIndex)}${q}`;
        });
      }
      if (line.startsWith("#")) {
        return line.replace(/URI=("([^"]+)"|'([^']+)'|([^,\s]+))/g, (full, _a, d, s, u) => {
          const val = d || s || u;
          const q = d != null ? '"' : s != null ? "'" : "";
          return `URI=${q}${rewriteUri(val, base, audio, referer, audioIndex)}${q}`;
        });
      }
      return rewriteUri(line, base, audio, referer, audioIndex);
    })
    .join("\n");
}

async function fetchUpstream(url, extra = {}) {
  const origin = new URL(url).origin;
  const isNoRefererTarget =
    url.includes("hitv") ||
    url.includes("akm-cdn") ||
    url.includes("devcorp") ||
    url.includes("googleusercontent.com") ||
    url.includes("cryptonewz.online");
  const referers = isNoRefererTarget
    ? ["", extra.referer].filter((r) => r !== undefined)
    : [
        extra.referer,
        "https://vidrock.net/",
        "https://stellarconductornexus.com/",
        "https://onetouchtv.xyz/",
        "",
        "https://net52.cc/",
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
        ...(!extra.range ? { cf: { cacheTtl: 3600, cacheEverything: true } } : {}),
      });
      if (last.ok || last.status === 206) return last;
    } catch {
      /* continue */
    }
  }
  return last;
}

const DEFAULT_WORKER_URLS = [
  "https://steep-hill-8c96.bharatbansal584.workers.dev",
];

const rateLimitMap = new Map();
let lastCleanup = Date.now();

function checkRateLimit(key, limit = 180, windowMs = 60000) {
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
  const ip =
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "127.0.0.1";

  // Rate Limiting: 180 requests/min per IP
  const rate = checkRateLimit(`${ip}:api-hls`, 180, 60000);
  if (!rate.allowed) {
    return new Response("Too Many Requests", {
      status: 429,
      headers: {
        "Retry-After": String(rate.reset),
        "X-RateLimit-Limit": "180",
        "X-RateLimit-Remaining": "0",
      },
    });
  }

  const { searchParams } = new URL(request.url);
  const target = searchParams.get("url");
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

  // Prevent open proxy abuse: verify target resembles streaming media
  const targetLower = target.toLowerCase();
  const isMedia =
    targetLower.includes(".m3u8") ||
    targetLower.includes(".ts") ||
    targetLower.includes(".mp4") ||
    targetLower.includes(".mkv") ||
    targetLower.includes(".vtt") ||
    targetLower.includes("/hls") ||
    targetLower.includes("/m3u8") ||
    targetLower.includes("/anime/") ||
    targetLower.includes("bakayaro") ||
    targetLower.includes("nexabloom") ||
    targetLower.includes("crystaldrift") ||
    targetLower.includes("mysubsplay") ||
    targetLower.includes("/pl/") ||
    targetLower.includes("/content/") ||
    targetLower.includes("video") ||
    targetLower.includes("media") ||
    targetLower.includes("stream") ||
    targetLower.includes(".space") ||
    targetLower.includes("stellarconductornexus") ||
    targetLower.includes("cinepro") ||
    targetLower.includes("vidsrc") ||
    targetLower.includes("generate.php") ||
    targetLower.includes("wasm.php") ||
    targetLower.includes(".wasm") ||
    targetLower.includes("hitv") ||
    targetLower.includes("devcorp") ||
    targetLower.includes("onetouch") ||
    targetLower.includes("flixcloud") ||
    targetLower.includes("aoneroom") ||
    targetLower.includes("imgcdn") ||
    targetLower.includes("hscow.com") ||
    targetLower.includes("fcxmb.com") ||
    targetLower.includes("planetaryodyssey") ||
    targetLower.includes("xin-cdn") ||
    targetLower.includes("sssrr.org") ||
    targetLower.includes("/sora/") ||
    targetLower.includes("workers.dev") ||
    targetLower.includes("r2.dev") ||
    targetLower.includes("/download/") ||
    targetLower.includes("cdn");
  if (!isMedia) {
    return new Response("Forbidden target", { status: 403 });
  }

  // Prevent forwarding token-locked / IP-bound hosts (CinePro / .space / Hitv / CB / Direct) to external workers
  const isTokenLocked =
    targetLower.includes("hitv") ||
    targetLower.includes("devcorp") ||
    targetLower.includes("onetouch") ||
    targetLower.includes("akm-cdn") ||
    targetLower.includes("hakunaymatata") ||
    targetLower.includes("netmirror") ||
    targetLower.includes("aoneroom") ||
    targetLower.includes("imgcdn") ||
    targetLower.includes("hscow.com") ||
    targetLower.includes("fcxmb.com") ||
    targetLower.includes("planetaryodyssey") ||
    targetLower.includes("flixcloud") ||
    targetLower.includes("xin-cdn") ||
    targetLower.includes("sssrr.org") ||
    targetLower.includes("bcdnxw") ||
    targetLower.includes(".space") ||
    targetLower.includes("stellarconductornexus") ||
    targetLower.includes("generate.php") ||
    targetLower.includes("wasm.php") ||
    targetLower.includes("/pl/") ||
    targetLower.includes("/content/") ||
    targetLower.includes("googleusercontent.com") ||
    targetLower.includes("cryptonewz") ||
    targetLower.includes("pixeldrain") ||
    targetLower.includes("hubcloud") ||
    targetLower.includes("bakayaro") ||
    targetLower.includes("nexabloom") ||
    targetLower.includes("crystaldrift") ||
    targetLower.includes("mysubsplay");

  // Optional: proxy to multiple backends / external workers with load balancing & failover
  const backendsRaw = process.env.BACKEND_URL || process.env.WORKER_STREAM_PROXY_URL || "";
  let backends = backendsRaw
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  if (backends.length === 0) {
    backends = DEFAULT_WORKER_URLS;
  }

  const workerKey = process.env.WORKER_API_KEY || "streak_stream_secret_2026";

  if (backends.length > 0 && !isTokenLocked) {
    const ordered = backends;
    for (const backend of ordered) {
      try {
        const pathname = backend.includes("workers.dev") ? "/hls-proxy" : "/api/hls-proxy";
        const url = new URL(pathname, backend);
        searchParams.forEach((v, k) => url.searchParams.set(k, v));
        if (workerKey && !url.searchParams.has("key")) {
          url.searchParams.set("key", workerKey);
        }
        const fwdHeaders = {
          ...(request.headers.get("range") ? { Range: request.headers.get("range") } : {}),
          ...(workerKey ? { "X-API-Key": workerKey } : {}),
        };
        const res = await fetch(url.href, {
          headers: fwdHeaders,
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok || res.status === 206) {
          const ct = res.headers.get("content-type") || "";
          const targetUrl = searchParams.get("url") || "";
          const isPlaylist = targetUrl.includes(".m3u8") || ct.includes("mpegurl");
          const audio = searchParams.get("audio");
          const audioIndex = searchParams.get("audioIndex");
          if ((audio || audioIndex != null) && !isPlaylist) {
            const arrBuf = await res.arrayBuffer();
            const u8 = new Uint8Array(arrBuf);
            if (u8.length >= 188 && u8[0] === 0x47) {
              selectAudioTrackInTs(u8, audio, audioIndex);
            }
            return new Response(u8, { status: res.status, headers: res.headers });
          }
          return new Response(res.body, { status: res.status, headers: res.headers });
        }
      } catch {}
    }
  }

  const audio = searchParams.get("audio");
  const audioIndex = searchParams.get("audioIndex");

  const rangeHeader = request.headers.get("range");
  const upstream = await fetchUpstream(parsed.href, {
    referer: searchParams.get("referer"),
    range: rangeHeader || undefined,
  });

  if (!upstream || (!upstream.ok && upstream.status !== 206)) {
    return new Response(`Upstream ${upstream?.status || 502}`, {
      status: upstream?.status || 502,
    });
  }

  const ct = upstream.headers.get("content-type") || "";
  const isPlaylist =
    parsed.pathname.endsWith(".m3u8") ||
    target.includes(".m3u8") ||
    parsed.pathname.includes("/m3u8") ||
    parsed.pathname.includes("/pl/") ||
    target.includes("/pl/") ||
    ct.includes("mpegurl") ||
    ct.includes("application/x-mpegurl");
  const isVtt = parsed.pathname.endsWith(".vtt") || target.includes(".vtt") || ct.includes("text/vtt");
  const isSrt = parsed.pathname.endsWith(".srt") || target.includes(".srt");

  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges",
    "Accept-Ranges": "bytes",
  };

  const refererParam = searchParams.get("referer") || "";

  if (isPlaylist) {
    const text = await upstream.text();
    headers["Content-Type"] = "application/vnd.apple.mpegurl";
    headers["Cache-Control"] = "public, max-age=60, s-maxage=300, stale-while-revalidate=600";
    return new Response(rewritePlaylist(text, parsed.href, audio, refererParam, audioIndex), { headers });
  }

  if (isVtt || isSrt) {
    headers["Content-Type"] = isSrt ? "application/x-subrip" : "text/vtt; charset=utf-8";
    headers["Cache-Control"] = "public, max-age=86400, s-maxage=604800";
    return new Response(upstream.body, { headers });
  }

  // Media segment: stream directly to player with edge caching
  const upCt = (upstream.headers.get("content-type") || "").toLowerCase();
  const isMp4 = parsed.pathname.endsWith(".mp4") || targetLower.includes(".mp4") || upCt.startsWith("video/mp4");
  const isMkv = parsed.pathname.endsWith(".mkv") || targetLower.includes(".mkv") || targetLower.includes("googleusercontent.com") || upCt.includes("matroska");
  const isWebm = parsed.pathname.endsWith(".webm") || targetLower.includes(".webm") || upCt.startsWith("video/webm");
  const isMpegTs = upCt.includes("mp2t") || parsed.pathname.endsWith(".ts") || targetLower.includes(".ts?");
  const clNum = Number(upstream.headers.get("content-length") || 0);
  const isDirectVideo =
    isMp4 ||
    isMkv ||
    isWebm ||
    !isMpegTs ||
    Boolean(rangeHeader) ||
    clNum > 15 * 1024 * 1024;
  headers["Content-Type"] = upstream.headers.get("content-type") || (isMp4 ? "video/mp4" : (isWebm ? "video/webm" : (isMkv ? "video/x-matroska" : "video/mp2t")));
  headers["Cache-Control"] = isDirectVideo
    ? "public, max-age=3600, s-maxage=3600"
    : "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400";

  // Only inspect PMT audio tracks on genuine MPEG-TS HLS segments (never buffer full MP4/MKV files)
  if ((audio || audioIndex != null) && !isDirectVideo && isMpegTs) {
    const arrBuf = await upstream.arrayBuffer();
    const u8 = new Uint8Array(arrBuf);
    selectAudioTrackInTs(u8, audio, audioIndex);
    if (upstream.status === 206) {
      const cr = upstream.headers.get("content-range");
      if (cr) headers["Content-Range"] = cr;
      const cl = upstream.headers.get("content-length");
      if (cl) headers["Content-Length"] = cl;
      return new Response(u8, { status: 206, headers });
    }
    return new Response(u8, { headers });
  }

  const cr = upstream.headers.get("content-range");
  if (cr) headers["Content-Range"] = cr;
  const cl = upstream.headers.get("content-length");
  if (cl) headers["Content-Length"] = cl;
  const cd = upstream.headers.get("content-disposition");
  if (cd) headers["Content-Disposition"] = cd;

  if (upstream.status === 206) {
    return new Response(upstream.body, { status: 206, headers });
  }

  return new Response(upstream.body, { status: upstream.status, headers });
}
