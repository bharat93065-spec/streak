/**
 * vidsrc-bypass stream extraction engine (Server 4: JUPITER)
 * Based on heyitswit/vidsrc-bypass multi-provider bypassers:
 * - Embed.su (Hash reverse decode + HLS direct extraction)
 * - VidLink.pro (AES-256-CBC encrypted API extraction)
 * - VidSrc.rip (XOR / VRF signed stream extraction)
 */

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const TMDB_API_KEY = typeof window === "undefined"
  ? (process.env.TMDB_API_KEY || "84120436235fe71398e95a662f44db8b")
  : "";

const EMBED_SU_BASE = "https://embed.su";
const VIDLINK_BASE = "https://vidlink.pro/api/b";
const VIDLINK_KEY_HEX = "2de6e6ea13a9df9503b11a6117fd7e51941e04a0c223dfeacfe8a1dbb6c52783";
const VIDSRC_RIP_BASE = "https://vidsrc.rip";

export function normalizeSubtitles(rawList) {
  if (!Array.isArray(rawList)) return [];
  const subs = [];
  const seen = new Set();

  for (const item of rawList) {
    const file = item?.file || item?.url || item?.src;
    if (!file || seen.has(file)) continue;
    seen.add(file);

    const label = item?.label || item?.language || item?.name || "Subtitles";
    const lower = label.toLowerCase();
    let lang = "en";

    if (lower.includes("eng")) lang = "en";
    else if (lower.includes("hin")) lang = "hi";
    else if (lower.includes("spa")) lang = "es";
    else if (lower.includes("fre") || lower.includes("fra")) lang = "fr";
    else if (lower.includes("ger") || lower.includes("deu")) lang = "de";
    else if (lower.includes("ita")) lang = "it";
    else if (lower.includes("por") || lower.includes("pt")) lang = "pt";
    else if (lower.includes("ara")) lang = "ar";
    else if (lower.includes("jap") || lower.includes("ja")) lang = "ja";
    else if (lower.includes("kor") || lower.includes("ko")) lang = "ko";
    else if (lower.includes("rus") || lower.includes("ru")) lang = "ru";

    subs.push({
      id: file,
      url: file,
      language: label,
      lang,
      type: "vtt",
      hasCorsRestrictions: Boolean(item?.hasCorsRestrictions),
    });
  }

  return subs;
}

// ----------------------------------------------------
// 1. EMBED.SU EXTRACTOR (heyitswit/vidsrc-bypass)
// ----------------------------------------------------
export async function getEmbedSuVideo(tmdbId, season, episode) {
  try {
    const url = season !== undefined && episode !== undefined
      ? `${EMBED_SU_BASE}/embed/tv/${tmdbId}/${season}/${episode}`
      : `${EMBED_SU_BASE}/embed/movie/${tmdbId}`;

    const res = await fetch(url, {
      headers: {
        "User-Agent": UA,
        "Referer": "https://embed.su/",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
      signal: AbortSignal.timeout(2000),
    });

    if (!res.ok) return null;
    const html = await res.text();
    const match = html.match(/window\.vConfig\s*=\s*JSON\.parse\(atob\(`(.+?)`\)\)/);
    if (!match || !match[1]) return null;

    const decodedStr = typeof atob === "function" ? atob(match[1]) : Buffer.from(match[1], "base64").toString();
    const decodedData = JSON.parse(decodedStr);

    if (!decodedData?.hash) return null;

    const rawHash = typeof atob === "function" ? atob(decodedData.hash) : Buffer.from(decodedData.hash, "base64").toString();
    const firstDecode = rawHash.split(".").map((part) => part.split("").reverse().join(""));
    const joinedFirst = firstDecode.join("").split("").reverse().join("");
    const secondRaw = typeof atob === "function" ? atob(joinedFirst) : Buffer.from(joinedFirst, "base64").toString();
    const secondDecode = JSON.parse(secondRaw);

    const servers = secondDecode.map((s) => ({ name: s.name, hash: s.hash }));
    return {
      ...decodedData,
      servers,
    };
  } catch (err) {
    return null;
  }
}

export async function getEmbedSuStreamUrl(hash) {
  try {
    const url = `${EMBED_SU_BASE}/api/e/${hash}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": UA,
        "Referer": "https://embed.su/",
        "Accept": "application/json, text/plain, */*",
      },
      signal: AbortSignal.timeout(2000),
    });

    if (!res.ok) return null;
    const data = await res.json();
    return {
      source: data.source,
      subtitles: normalizeSubtitles(data.subtitles),
      format: data.format || "hls",
    };
  } catch {
    return null;
  }
}

// ----------------------------------------------------
// 2. VIDLINK.PRO EXTRACTOR (heyitswit/vidsrc-bypass)
// ----------------------------------------------------
async function encryptVidLink(data) {
  try {
    const keyBytes = new Uint8Array(VIDLINK_KEY_HEX.match(/.{1,2}/g).map((b) => parseInt(b, 16)));
    const key = await crypto.subtle.importKey("raw", keyBytes, { name: "AES-CBC" }, false, ["encrypt"]);
    const iv = crypto.getRandomValues(new Uint8Array(16));
    const encodedData = new TextEncoder().encode(String(data));

    const encrypted = await crypto.subtle.encrypt({ name: "AES-CBC", iv }, key, encodedData);
    const ivHex = Array.from(iv).map((b) => b.toString(16).padStart(2, "0")).join("");
    const encHex = Array.from(new Uint8Array(encrypted)).map((b) => b.toString(16).padStart(2, "0")).join("");
    const combined = `${ivHex}:${encHex}`;

    return typeof btoa === "function" ? btoa(combined) : Buffer.from(combined).toString("base64");
  } catch {
    return null;
  }
}

async function decryptVidLink(text) {
  try {
    if (!text || !text.includes(":")) return null;
    const [ivHex, encHex] = text.trim().split(":");
    if (!ivHex || !encHex) return null;

    const keyBytes = new Uint8Array(VIDLINK_KEY_HEX.match(/.{1,2}/g).map((b) => parseInt(b, 16)));
    const key = await crypto.subtle.importKey("raw", keyBytes, { name: "AES-CBC" }, false, ["decrypt"]);
    const iv = new Uint8Array(ivHex.match(/.{1,2}/g).map((b) => parseInt(b, 16)));
    const encBytes = new Uint8Array(encHex.match(/.{1,2}/g).map((b) => parseInt(b, 16)));

    const decrypted = await crypto.subtle.decrypt({ name: "AES-CBC", iv }, key, encBytes);
    const decodedStr = new TextDecoder().decode(decrypted);
    return JSON.parse(decodedStr);
  } catch {
    return null;
  }
}

export async function getVidLinkVideo({ id, type, season, episode }) {
  try {
    const encodedId = await encryptVidLink(id);
    if (!encodedId) return null;

    let url = `${VIDLINK_BASE}/movie/${encodedId}`;
    if (type === "tv" && season && episode) {
      url = `${VIDLINK_BASE}/tv/${encodedId}/${season}/${episode}`;
    }

    const res = await fetch(url, {
      headers: {
        "User-Agent": UA,
        "Referer": `https://vidlink.pro/${type === "tv" ? "tv" : "movie"}/${id}`,
      },
      signal: AbortSignal.timeout(2000),
    });

    if (!res.ok) return null;
    const text = await res.text();
    return await decryptVidLink(text);
  } catch {
    return null;
  }
}

// ----------------------------------------------------
// 3. VIDSRC.RIP EXTRACTOR (heyitswit/vidsrc-bypass)
// ----------------------------------------------------
function xorEncryptDecrypt(key, message) {
  const keyCodes = Array.from(key, (char) => char.charCodeAt(0));
  const messageCodes = Array.from(message, (char) => char.charCodeAt(0));
  const result = [];
  for (let i = 0; i < messageCodes.length; i++) {
    result.push(messageCodes[i] ^ keyCodes[i % keyCodes.length]);
  }
  return String.fromCharCode.apply(null, result);
}

function generateVRF(key, encodedMessage) {
  const decodedMessage = decodeURIComponent(encodedMessage);
  const xorResult = xorEncryptDecrypt(key, decodedMessage);
  const base64 = typeof btoa === "function" ? btoa(xorResult) : Buffer.from(xorResult).toString("base64");
  return encodeURIComponent(base64);
}

export async function getVidSrcRipStream(id, season, episode) {
  try {
    const url = season !== undefined && episode !== undefined
      ? `${VIDSRC_RIP_BASE}/embed/tv/${id}/${season}/${episode}`
      : `${VIDSRC_RIP_BASE}/embed/movie/${id}`;

    const res = await fetch(url, {
      headers: {
        "User-Agent": UA,
        "Referer": "https://vidsrc.rip/",
      },
      signal: AbortSignal.timeout(2000),
    });

    if (!res.ok) return null;
    const html = await res.text();
    const match = html.match(/window\.config\s*=\s*(\{.*?\});/s);
    if (!match || !match[1]) return null;

    const configStr = match[1];
    let servers = ["flixhq"];
    const serverMatch = configStr.match(/servers:\s*\[([^\]]+)\]/);
    if (serverMatch && serverMatch[1]) {
      servers = serverMatch[1].replace(/['"]/g, "").split(",").map((s) => s.trim()).filter(Boolean);
    }

    const keyRes = await fetch(`${VIDSRC_RIP_BASE}/images/skip-button.png`, {
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(2000),
    });
    if (!keyRes.ok) return null;
    const key = await keyRes.text();

    for (const srv of servers) {
      try {
        const path = `/api/source/${srv}/${id}`;
        const vrf = generateVRF(key, path);
        let sUrl = `${VIDSRC_RIP_BASE}${path}?vrf=${vrf}`;
        if (season !== undefined && episode !== undefined) {
          sUrl += `&s=${season}&e=${episode}`;
        }
        const sRes = await fetch(sUrl, {
          headers: { "User-Agent": UA, "Referer": "https://vidsrc.rip/" },
          signal: AbortSignal.timeout(2000),
        });
        if (sRes.ok) {
          const data = await sRes.json();
          if (data?.sources && Array.isArray(data.sources) && data.sources.length > 0) {
            return data.sources;
          }
        }
      } catch {}
    }
  } catch {
    return null;
  }
  return null;
}

// ----------------------------------------------------
// 4. MASTER RESOLVER: SERVER 4 (JUPITER / VIDSRC-BYPASS)
// ----------------------------------------------------
export async function fetchVidsrcBypassStreams({ tmdbId, type, season, episode, title, year }) {
  const streams = [];
  const sNum = season ? Number(season) : undefined;
  const eNum = episode ? Number(episode) : undefined;

  // 1. Try Embed.su
  try {
    const embedSuData = await getEmbedSuVideo(tmdbId, sNum, eNum);
    if (embedSuData?.servers && embedSuData.servers.length > 0) {
      for (const server of embedSuData.servers) {
        if (!server?.hash) continue;
        const details = await getEmbedSuStreamUrl(server.hash);
        if (details?.source) {
          streams.push({
            id: `vidsrc_embedsu_${tmdbId}_${server.name || "default"}`,
            name: `JUPITER (Embed.su - ${server.name || "Direct"}) · 1080p`,
            server: "JUPITER",
            provider: "embed.su",
            language: "en",
            languageName: "English",
            quality: "1080p",
            url: details.source,
            rawUrl: details.source,
            type: "hls",
            format: details.format || "hls",
            subtitles: details.subtitles || [],
          });
          break; // Primary server hash succeeded
        }
      }
      if (streams.length > 0) return streams;
    }
  } catch {}

  // 2. Try VidLink.pro
  try {
    const vidLinkData = await getVidLinkVideo({ id: tmdbId, type, season: sNum, episode: eNum });
    if (vidLinkData?.stream?.playlist) {
      const captions = normalizeSubtitles(vidLinkData.stream.captions || []);
      streams.push({
        id: `vidsrc_vidlink_${tmdbId}`,
        name: `JUPITER (VidLink Direct) · 1080p`,
        server: "JUPITER",
        provider: "vidlink.pro",
        language: "en",
        languageName: "English",
        quality: "1080p",
        url: vidLinkData.stream.playlist,
        rawUrl: vidLinkData.stream.playlist,
        type: "hls",
        format: "hls",
        subtitles: captions,
      });
      return streams;
    }
  } catch {}

  // 3. Try VidSrc.rip
  try {
    const ripSources = await getVidSrcRipStream(tmdbId, sNum, eNum);
    if (Array.isArray(ripSources) && ripSources.length > 0) {
      for (let i = 0; i < ripSources.length; i++) {
        const src = ripSources[i];
        if (src?.file) {
          streams.push({
            id: `vidsrc_rip_${tmdbId}_${i}`,
            name: `JUPITER (VidSrc.rip - ${src.label || "Direct"}) · 1080p`,
            server: "JUPITER",
            provider: "vidsrc.rip",
            language: "en",
            languageName: "English",
            quality: src.label?.includes("720") ? "720p" : "1080p",
            url: src.file,
            rawUrl: src.file,
            type: "hls",
            format: "hls",
            subtitles: [],
          });
        }
      }
      if (streams.length > 0) return streams;
    }
  } catch {}

  return streams;
}
