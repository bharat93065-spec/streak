export const runtime = "edge";
export const dynamic = "force-dynamic";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

const LANG_MAP = {
  hi: "hin", en: "eng", ta: "tam", te: "tel",
  ml: "mal", kn: "kan", bn: "ben", mr: "mar",
  pa: "pan", es: "spa", fr: "fra", de: "deu",
  it: "ita", pt: "por", ru: "rus", ja: "jpn",
  ko: "kor", zh: "zho", ar: "ara", tr: "tur"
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

function selectAudioTrackInTs(data, targetLang) {
  if (!targetLang || data.length < 188 * 2) return data;
  const target3 = (LANG_MAP[targetLang.toLowerCase()] || targetLang.toLowerCase()).slice(0, 3);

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
        streams.push({ type, esPid, lang, bytes: data.slice(cur, cur + totalLen) });
        cur += totalLen;
      }

      const targetAudio = streams.find((s) => s.type === 0x0f && s.lang === target3);
      if (!targetAudio) break;

      const nonAudio = streams.filter((s) => s.type !== 0x0f);
      const otherAudios = streams.filter((s) => s.type === 0x0f && s !== targetAudio);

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

function proxyUrl(abs, audio, referer) {
  if (!abs) return abs;
  const audioParam = audio ? `&audio=${encodeURIComponent(audio)}` : "";
  const refererParam = referer ? `&referer=${encodeURIComponent(referer)}` : "";
  if (abs.startsWith('/api/hls-proxy') || abs.includes('/api/hls-proxy?')) {
    let res = abs;
    if (audio && !res.includes('&audio=')) res += audioParam;
    if (referer && !res.includes('&referer=')) res += refererParam;
    return res;
  }
  return `/api/hls-proxy?url=${encodeURIComponent(abs)}${audioParam}${refererParam}`;
}

function rewriteUri(raw, base, audio, referer) {
  try {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return raw;
    if (trimmed.startsWith('/api/hls-proxy') || trimmed.includes('/api/hls-proxy?')) {
      const audioParam = audio ? `&audio=${encodeURIComponent(audio)}` : "";
      const refererParam = referer ? `&referer=${encodeURIComponent(referer)}` : "";
      let res = trimmed;
      if (audio && !res.includes('&audio=')) res += audioParam;
      if (referer && !res.includes('&referer=')) res += refererParam;
      return res;
    }
    const u = new URL(trimmed, base);
    // Inherit auth tokens if the segment URL has none but parent playlist does
    if (!u.search && base.search) {
      u.search = base.search;
    }
    return proxyUrl(u.href, audio, referer);
  } catch {
    return raw;
  }
}

function rewritePlaylist(text, sourceUrl, audio, referer) {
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
          return `URI=${q}${rewriteUri(val, base, audio, referer)}${q}`;
        });
      }
      if (line.startsWith("#")) {
        return line.replace(/URI=("([^"]+)"|'([^']+)'|([^,\s]+))/g, (full, _a, d, s, u) => {
          const val = d || s || u;
          const q = d != null ? '"' : s != null ? "'" : "";
          return `URI=${q}${rewriteUri(val, base, audio, referer)}${q}`;
        });
      }
      return rewriteUri(line, base, audio, referer);
    })
    .join("\n");
}

async function fetchUpstream(url, extra = {}) {
  const origin = new URL(url).origin;
  const referers = [
    "",
    extra.referer,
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
        cf: { cacheTtl: 86400, cacheEverything: true },
      });
      if (last.ok || last.status === 206) return last;
    } catch {
      /* continue */
    }
  }
  return last;
}

const DEFAULT_WORKER_URLS = [
  "https://stream-proxy-2.bharatbansal583.workers.dev",
  "https://streak-stream-proxy.bharat93065.workers.dev",
];

export async function GET(request) {
  // Optional: proxy to multiple backends / external workers with load balancing & failover
  const backendsRaw = process.env.BACKEND_URL || process.env.WORKER_STREAM_PROXY_URL || "";
  let backends = backendsRaw
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  if (backends.length === 0) {
    backends = DEFAULT_WORKER_URLS;
  }

  if (backends.length > 0) {
    const shuffled = [...backends].sort(() => Math.random() - 0.5);
    for (const backend of shuffled) {
      try {
        const pathname = backend.includes("workers.dev") ? "/hls-proxy" : "/api/hls-proxy";
        const url = new URL(pathname, backend);
        request.nextUrl.searchParams.forEach((v, k) => url.searchParams.set(k, v));
        const res = await fetch(url.href, {
          headers: request.headers.get("range") ? { Range: request.headers.get("range") } : {},
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok || res.status === 206) {
          return new Response(res.body, { status: res.status, headers: res.headers });
        }
      } catch {}
    }
  }

  const target = request.nextUrl.searchParams.get("url");
  const audio = request.nextUrl.searchParams.get("audio");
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

  const refererParam = request.nextUrl.searchParams.get("referer") || "";

  if (isPlaylist) {
    const text = await upstream.text();
    headers["Content-Type"] = "application/vnd.apple.mpegurl";
    headers["Cache-Control"] = "public, max-age=60, s-maxage=300, stale-while-revalidate=600";
    return new Response(rewritePlaylist(text, parsed.href, audio, refererParam), { headers });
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

  // If a specific audio track language is requested and segment is MPEG-TS, prioritize it in the PMT table
  if (audio && !isMp4) {
    const arrBuf = await upstream.arrayBuffer();
    const u8 = new Uint8Array(arrBuf);
    selectAudioTrackInTs(u8, audio);
    if (upstream.status === 206) {
      const cr = upstream.headers.get("content-range");
      if (cr) headers["Content-Range"] = cr;
      const cl = upstream.headers.get("content-length");
      if (cl) headers["Content-Length"] = cl;
      return new Response(u8, { status: 206, headers });
    }
    return new Response(u8, { headers });
  }

  if (upstream.status === 206) {
    const cr = upstream.headers.get("content-range");
    if (cr) headers["Content-Range"] = cr;
    const cl = upstream.headers.get("content-length");
    if (cl) headers["Content-Length"] = cl;
    return new Response(upstream.body, { status: 206, headers });
  }

  return new Response(upstream.body, { headers });
}
