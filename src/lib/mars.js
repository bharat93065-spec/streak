const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const INSERTUNIT_BASE = "https://api.insertunit.ws";

function getServerTmdbKey() {
  return typeof window === "undefined" ? (process.env.TMDB_API_KEY || "") : "";
}

function parseBalancedJson(text, startKeyword) {
  const idx = text.indexOf(startKeyword);
  if (idx === -1) return null;
  const startChar = text[idx + startKeyword.length - 1]; // '[' or '{'
  const endChar = startChar === "[" ? "]" : "}";
  const start = idx + startKeyword.length - 1;
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === startChar) depth++;
    else if (text[i] === endChar) {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(text.slice(start, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

export function normalizeCaptions(rawCaptions) {
  if (!Array.isArray(rawCaptions)) return [];
  const captions = [];
  const seenUrls = new Set();

  for (const sub of rawCaptions) {
    if (!sub?.url || seenUrls.has(sub.url)) continue;
    seenUrls.add(sub.url);

    const name = sub.name || "";
    let language = "English";
    let lang = "en";

    if (name.includes("Рус") || /russian/i.test(name)) {
      language = "Russian";
      lang = "ru";
    } else if (name.includes("Укр") || /ukrainian/i.test(name)) {
      language = "Ukrainian";
      lang = "uk";
    } else if (name.includes("Eng") || /english/i.test(name)) {
      language = "English";
      lang = "en";
    } else if (name.includes("Spa") || /spanish/i.test(name)) {
      language = "Spanish";
      lang = "es";
    } else if (name.includes("Fre") || /french/i.test(name)) {
      language = "French";
      lang = "fr";
    } else if (name.includes("Ger") || /german/i.test(name)) {
      language = "German";
      lang = "de";
    } else if (name.includes("Hin") || /hindi/i.test(name)) {
      language = "Hindi";
      lang = "hi";
    } else {
      language = name || "Subtitles";
      lang = "en";
    }

    if (name.includes("SDH")) language += " [SDH]";
    else if (name.includes("forced") || name.includes("форсир")) language += " [Forced]";

    captions.push({
      id: sub.url,
      url: sub.url,
      language,
      lang,
      type: "vtt",
      hasCorsRestrictions: false,
    });
  }

  return captions;
}

export async function resolveImdbId({ tmdbId, type, title, year }) {
  if (tmdbId && String(tmdbId).startsWith("tt")) {
    return String(tmdbId);
  }

  const isBrowser = typeof window !== "undefined";
  const serverKey = isBrowser ? "" : getServerTmdbKey();
  const mediaType = type === "tv" ? "tv" : "movie";

  // 1. Try TMDB external_ids by tmdbId
  if (tmdbId && /^\d+$/.test(String(tmdbId))) {
    try {
      if (!isBrowser && !serverKey) return null;
      const extUrl = isBrowser
        ? `/api/tmdb/${mediaType}/${tmdbId}/external_ids`
        : `https://api.themoviedb.org/3/${mediaType}/${tmdbId}/external_ids?api_key=${encodeURIComponent(serverKey)}`;
      const headers = isBrowser ? {} : { "User-Agent": UA };
      const extRes = await fetch(extUrl, { headers, signal: AbortSignal.timeout(5000) });
      if (extRes.ok) {
        const ext = await extRes.json();
        if (ext?.imdb_id) return ext.imdb_id;
      }
    } catch {}
  }

  // 2. Search TMDB by title and year if needed
  if (title) {
    try {
      if (!isBrowser && !serverKey) return null;
      const q = new URLSearchParams();
      if (!isBrowser) {
        q.set("api_key", serverKey);
      }
      q.set("query", title);
      if (year && type !== "tv") q.set("year", String(year));
      if (year && type === "tv") q.set("first_air_date_year", String(year));

      const searchUrl = isBrowser
        ? `/api/tmdb/search/${mediaType}?${q.toString()}`
        : `https://api.themoviedb.org/3/search/${mediaType}?${q.toString()}`;
      const headers = isBrowser ? {} : { "User-Agent": UA };

      const sRes = await fetch(searchUrl, { headers, signal: AbortSignal.timeout(5000) });
      if (sRes.ok) {
        const sData = await sRes.json();
        const first = sData?.results?.[0];
        if (first?.id) {
          const extUrl = isBrowser
            ? `/api/tmdb/${mediaType}/${first.id}/external_ids`
            : `https://api.themoviedb.org/3/${mediaType}/${first.id}/external_ids?api_key=${encodeURIComponent(serverKey)}`;
          const extRes = await fetch(extUrl, { headers, signal: AbortSignal.timeout(5000) });
          if (extRes.ok) {
            const ext = await extRes.json();
            if (ext?.imdb_id) return ext.imdb_id;
          }
        }
      }
    } catch {}
  }

  return null;
}

export function parseMarsHtml(html, { imdbId, type, season = 1, episode = 1 }) {
  const streams = [];

  if (type === "tv") {
    const seasonsData = parseBalancedJson(html, "seasons:[");
    if (Array.isArray(seasonsData)) {
      const curSeason = seasonsData.find((s) => Number(s.season) === Number(season));
      if (curSeason && Array.isArray(curSeason.episodes)) {
        const curEp = curSeason.episodes.find((e) => Number(e.episode) === Number(episode));
        if (curEp && curEp.hls) {
          const captions = normalizeCaptions(curEp.cc);
          const audioNames = curEp.audio?.names || [];
          const isMultiAudio = audioNames.length > 1;

          streams.push({
            id: `mars_${imdbId}_s${season}e${episode}`,
            name: `MARS [${isMultiAudio ? "Multi-Audio" : "Direct"}] · 1080p`,
            server: "MARS",
            language: "en",
            languageName: isMultiAudio ? "Multi-Audio" : "English",
            quality: "1080p",
            url: curEp.hls,
            rawUrl: curEp.hls,
            type: "hls",
            format: "hls",
            subtitles: captions,
            audioTracks: audioNames,
          });
        }
      }
    }
  } else {
    // Movie scraping
    const hlsMatch = html.match(/hls:\s*"([^"]+)"/);
    if (hlsMatch && hlsMatch[1]) {
      const hlsUrl = hlsMatch[1];
      let captions = [];
      const ccMatch = html.match(/cc:\s*(\[[^\]]*\])/);
      if (ccMatch) {
        try {
          captions = normalizeCaptions(JSON.parse(ccMatch[1]));
        } catch {}
      }

      let audioNames = [];
      const audioMatch = html.match(/"names":\s*(\[[^\]]*\])/);
      if (audioMatch) {
        try {
          audioNames = JSON.parse(audioMatch[1]);
        } catch {}
      }

      const isMultiAudio = audioNames.length > 1;

      streams.push({
        id: `mars_${imdbId}_movie`,
        name: `MARS [${isMultiAudio ? "Multi-Audio" : "Direct"}] · 1080p`,
        server: "MARS",
        language: "en",
        languageName: isMultiAudio ? "Multi-Audio" : "English",
        quality: "1080p",
        url: hlsUrl,
        rawUrl: hlsUrl,
        type: "hls",
        format: "hls",
        subtitles: captions,
        audioTracks: audioNames,
      });
    }
  }

  return streams;
}

export async function fetchMarsDirect({ tmdbId, type, season = 1, episode = 1, title, year }) {
  try {
    const imdbId = await resolveImdbId({ tmdbId, type, title, year });
    if (!imdbId) return [];

    const res = await fetch(`${INSERTUNIT_BASE}/embed/imdb/${imdbId}`, {
      headers: {
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) return [];
    const html = await res.text();
    return parseMarsHtml(html, { imdbId, type, season, episode });
  } catch {
    return [];
  }
}
