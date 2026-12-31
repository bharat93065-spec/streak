const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

export function normalizeCaptions(rawCaptions) {
  if (!Array.isArray(rawCaptions)) return [];
  const captions = [];
  const seenUrls = new Set();

  for (const sub of rawCaptions) {
    const subUrl = sub?.url || sub?.file || "";
    if (!subUrl || seenUrls.has(subUrl)) continue;
    seenUrls.add(subUrl);

    const name = sub.name || sub.label || sub.language || "English";
    let language = name;
    let lang = sub.lang || sub.code || "en";

    if (/рус/i.test(name) || /russian/i.test(name)) {
      language = "Russian";
      lang = "ru";
    } else if (/укр/i.test(name) || /ukrainian/i.test(name)) {
      language = "Ukrainian";
      lang = "uk";
    } else if (/eng/i.test(name) || /english/i.test(name)) {
      language = "English";
      lang = "en";
    } else if (/spa|esp/i.test(name) || /spanish/i.test(name)) {
      language = "Spanish";
      lang = "es";
    } else if (/fre|fra/i.test(name) || /french/i.test(name)) {
      language = "French";
      lang = "fr";
    } else if (/ger|deu/i.test(name) || /german/i.test(name)) {
      language = "German";
      lang = "de";
    } else if (/hin/i.test(name) || /hindi/i.test(name)) {
      language = "Hindi";
      lang = "hi";
    } else if (/ita/i.test(name) || /italian/i.test(name)) {
      language = "Italian";
      lang = "it";
    } else if (/por/i.test(name) || /portuguese/i.test(name)) {
      language = "Portuguese";
      lang = "pt";
    } else if (/ara/i.test(name) || /arabic/i.test(name)) {
      language = "Arabic";
      lang = "ar";
    } else if (/chi|zho|中文/i.test(name) || /chinese/i.test(name)) {
      language = name.includes("繁") ? "Traditional Chinese" : "Chinese";
      lang = "zh";
    } else if (/jpn|japanese/i.test(name)) {
      language = "Japanese";
      lang = "ja";
    } else if (/kor|korean/i.test(name)) {
      language = "Korean";
      lang = "ko";
    } else if (/ind|indonesia/i.test(name)) {
      language = "Indonesian";
      lang = "id";
    } else if (/may|ms|melayu/i.test(name)) {
      language = "Malay";
      lang = "ms";
    } else if (/tha|thai/i.test(name)) {
      language = "Thai";
      lang = "th";
    } else if (/vie|vietnamese/i.test(name)) {
      language = "Vietnamese";
      lang = "vi";
    } else if (/tur|turkish/i.test(name)) {
      language = "Turkish";
      lang = "tr";
    } else if (/fil|tagalog|filipino/i.test(name)) {
      language = "Filipino";
      lang = "tl";
    } else {
      language = name;
      lang = sub.lang || sub.code || "und";
    }

    if (name.includes("SDH")) language += " [SDH]";
    else if (name.includes("forced") || name.includes("форсир")) language += " [Forced]";

    captions.push({
      id: subUrl,
      url: subUrl,
      language,
      lang,
      type: subUrl.endsWith(".srt") ? "srt" : "vtt",
      hasCorsRestrictions: false,
    });
  }

  return captions;
}

/**
 * Decrypts ChaCha20 encrypted stream URLs using CinePro/VidSrc WebAssembly module
 */
export async function decryptWasmStreams(wasmUrl, encB64) {
  try {
    const isBrowser = typeof window !== "undefined";
    const wasmFetchUrl = isBrowser
      ? `/api/hls-proxy?url=${encodeURIComponent(wasmUrl)}&referer=${encodeURIComponent("https://stellarconductornexus.com/")}`
      : wasmUrl;
    const headers = isBrowser ? {} : { "User-Agent": UA, Referer: "https://stellarconductornexus.com/" };

    const wasmRes = await fetch(wasmFetchUrl, {
      headers,
      signal: AbortSignal.timeout(6000),
    });
    if (!wasmRes.ok) return [];

    const wasmBytes = await wasmRes.arrayBuffer();
    const mod = await WebAssembly.compile(wasmBytes);
    const inst = await WebAssembly.instantiate(mod, {});
    const ex = inst.exports;

    let encBuf;
    if (typeof Buffer !== "undefined") {
      encBuf = Buffer.from(encB64, "base64");
    } else {
      const bin = atob(encB64);
      encBuf = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) encBuf[i] = bin.charCodeAt(i);
    }

    const ptr = ex.alloc(encBuf.length);
    new Uint8Array(ex.memory.buffer, ptr, encBuf.length).set(encBuf);
    const outLen = ex.decrypt(ptr, encBuf.length);
    const decrypted = new TextDecoder().decode(new Uint8Array(ex.memory.buffer, ptr + 12, outLen));
    return decrypted.split("\n").map((s) => s.trim()).filter((s) => s.startsWith("http"));
  } catch (e) {
    console.warn("[Jupiter] WASM decrypt error:", e?.message);
    return [];
  }
}

/**
 * Resolves envelope from API or direct into playable streams
 */
async function resolveEnvelopeToStreams(envelope) {
  const { encB64, wasmUrl, apiToken, subtitles = [], tmdbId, type = "movie", season = 1, episode = 1 } = envelope;
  if (!encB64 || !wasmUrl) return [];

  const rawUrls = await decryptWasmStreams(wasmUrl, encB64);
  if (!rawUrls.length) return [];

  const streams = [];
  const isBrowser = typeof window !== "undefined";

  for (let i = 0; i < rawUrls.length; i++) {
    const rawUrl = rawUrls[i];
    let playUrl = rawUrl;

    if (apiToken) {
      try {
        const origin = new URL(rawUrl).origin;
        const targetGenUrl = `${origin}/generate.php?api_token=${encodeURIComponent(apiToken)}`;
        const genFetchUrl = isBrowser
          ? `/api/hls-proxy?url=${encodeURIComponent(targetGenUrl)}&referer=${encodeURIComponent("https://stellarconductornexus.com/")}`
          : targetGenUrl;
        const genRes = await fetch(genFetchUrl, {
          headers: isBrowser ? {} : { "User-Agent": UA, Referer: "https://stellarconductornexus.com/" },
          signal: AbortSignal.timeout(4000),
        });
        if (genRes.ok) {
          const token = (await genRes.text()).trim();
          if (token && !token.includes("<html") && !token.includes("invalid")) {
            playUrl = rawUrl + (rawUrl.includes("?") ? "&" : "?") + "token=" + encodeURIComponent(token);
          }
        }
      } catch {}
    }

    const proxiedUrl = `/api/hls-proxy?url=${encodeURIComponent(playUrl)}&referer=${encodeURIComponent("https://stellarconductornexus.com/")}`;

    streams.push({
      id: `jupiter_vidsrc_${tmdbId}_${type === "tv" ? `s${season}e${episode}` : "movie"}_${i}`,
      name: `JUPITER [HD] · Direct Stream ${i + 1}`,
      server: "JUPITER",
      language: "en",
      languageName: "English",
      quality: "1080p",
      url: proxiedUrl,
      rawUrl: playUrl,
      type: "hls",
      format: "hls",
      subtitles,
      audioTracks: ["English"],
    });
  }

  return streams;
}

/**
 * Main export: Resolves all JUPITER streams with API route and hybrid client decryption
 */
export async function fetchJupiterDirect({ tmdbId, type, season = 1, episode = 1, title, year }) {
  if (!tmdbId && !title) return [];

  try {
    const q = new URLSearchParams({
      id: String(tmdbId || ""),
      type: type || "movie",
      season: String(season || 1),
      episode: String(episode || 1),
    });
    if (title) q.set("title", title);
    if (year) q.set("year", String(year));

    const isBrowser = typeof window !== "undefined";
    const apiEndpoint = isBrowser ? `/api/jupiter?${q.toString()}` : `https://4movie.sbs/api/jupiter?${q.toString()}`;

    const res = await fetch(apiEndpoint, {
      signal: AbortSignal.timeout(6000),
    });

    if (res.ok) {
      const data = await res.json();
      if (data?.ok && Array.isArray(data.streams) && data.streams.length > 0) {
        return data.streams;
      }
      if (data?.ok && data.encrypted && data.envelope) {
        const decryptedStreams = await resolveEnvelopeToStreams(data.envelope);
        if (decryptedStreams.length > 0) return decryptedStreams;
      }
    }

    return [];
  } catch (err) {
    console.warn("[Jupiter] fetchJupiterDirect error:", err?.message);
    return [];
  }
}
