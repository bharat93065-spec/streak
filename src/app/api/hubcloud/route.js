export const runtime = "edge";
export const dynamic = "force-dynamic";

import { getCastleStreams } from "@/lib/castle";

const TMDB_API_KEY = process.env.TMDB_API_KEY || "84120436235fe71398e95a662f44db8b";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const FOURK_HOST = "https://4khdhub.one";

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
const CACHE_TTL_HIT = 2 * 3600 * 1000; // 2 hours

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

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const tmdbId = searchParams.get("tmdb") || searchParams.get("id");
    const type = searchParams.get("type") === "tv" ? "tv" : "movie";
    const season = parseInt(searchParams.get("season") || "1", 10);
    const episode = parseInt(searchParams.get("episode") || "1", 10);
    let title = (searchParams.get("title") || "").trim();
    let year = searchParams.get("year");

    if (!tmdbId && !title) {
      return Response.json({ ok: false, error: "Missing tmdb id or title" }, { status: 400 });
    }

    const cacheKey = `${type}:${tmdbId || title}:${season}:${episode}`;
    const cached = streamCache.get(cacheKey);
    if (cached && Date.now() - cached.at < CACHE_TTL_HIT && cached.streams?.length) {
      return Response.json(
        { ok: true, postTitle: cached.postTitle, streams: cached.streams, fromCache: true },
        {
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "public, max-age=900, s-maxage=3600",
          },
        }
      );
    }

    // 1. Resolve title & year from TMDB if not provided
    if ((!title || !year) && tmdbId) {
      try {
        const tmdbRes = await fetch(
          `https://api.themoviedb.org/3/${type === "tv" ? "tv" : "movie"}/${tmdbId}?api_key=${TMDB_API_KEY}`,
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

    // 4. Tertiary Provider: HubCloud (Dual Audio CDN Links)
    if (!streams.length) {
      try {
        const cleanTitle = title.replace(/[:!?\-]/g, " ").replace(/\s+/g, " ").trim();
        const search4kUrl = `${FOURK_HOST}/?s=${encodeURIComponent(cleanTitle)}`;
        const search4kRes = await fetch(search4kUrl, {
          headers: { "User-Agent": UA },
          signal: AbortSignal.timeout(5000),
        });
        if (search4kRes.ok) {
          const searchHtml = await search4kRes.text();
          const linkMatches = [...searchHtml.matchAll(/<a\s+[^>]*href=["']([^"']+)["'][^>]*>(.*?)<\/a>/gis)]
            .map((m) => ({
              href: m[1],
              text: m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
            }))
            .filter((l) =>
              (type === "tv" ? l.href.includes("series") : l.href.includes("movie")) &&
              !l.href.includes("/category/") &&
              !l.href.includes("/tag/")
            );

          if (linkMatches.length) {
            let matched = linkMatches[0];
            if (year) {
              const yMatch = linkMatches.find((l) => l.text.includes(String(year)));
              if (yMatch) matched = yMatch;
            }
            const postUrl = matched.href.startsWith("http") ? matched.href : `${FOURK_HOST}${matched.href}`;

            const postRes = await fetch(postUrl, {
              headers: { "User-Agent": UA },
              signal: AbortSignal.timeout(6000),
            });
            if (postRes.ok) {
              const postHtml = await postRes.text();
              let targetRedirectUrl = null;

              if (type === "tv") {
                const epNum = String(episode).padStart(2, "0");
                const patterns = [`Episode-${epNum}`, `Episode-${episode}`, `Episode ${epNum}`, `Episode ${episode}`];
                for (const pat of patterns) {
                  const idx = postHtml.indexOf(pat);
                  if (idx !== -1) {
                    const chunk = postHtml.substring(idx, idx + 1400);
                    const m =
                      chunk.match(/href=["'](https?:\/\/[^"']*greenmotors[^"']*)["']/i) ||
                      chunk.match(/href=["'](https?:\/\/[^"']*hubcloud[^"']*)["']/i);
                    if (m) {
                      targetRedirectUrl = m[1];
                      break;
                    }
                  }
                }
              }

              if (!targetRedirectUrl) {
                const allLinks = [...postHtml.matchAll(/<a\s+[^>]*href=["']([^"']+)["'][^>]*>(.*?)<\/a>/gis)]
                  .map((m) => ({ href: m[1], text: m[2].replace(/<[^>]+>/g, "").trim() }))
                  .filter((l) => l.href && (l.href.includes("greenmotors") || l.href.includes("hubcloud")));
                targetRedirectUrl = allLinks[0]?.href;
              }

              if (targetRedirectUrl) {
                let hubCloudDriveUrl = targetRedirectUrl;
                if (targetRedirectUrl.includes("greenmotors")) {
                  const redRes = await fetch(targetRedirectUrl, {
                    headers: { "User-Agent": UA },
                    signal: AbortSignal.timeout(5000),
                  });
                  if (redRes.ok) {
                    const redHtml = await redRes.text();
                    const target = resolveRedirectUrl(redHtml);
                    if (target) hubCloudDriveUrl = target;
                  }
                }

                if (hubCloudDriveUrl.includes("hubcloud.") && hubCloudDriveUrl.includes("/drive/")) {
                  const hcRes = await fetch(hubCloudDriveUrl, {
                    headers: { "User-Agent": UA },
                    signal: AbortSignal.timeout(5000),
                  });
                  if (hcRes.ok) {
                    const hcHtml = await hcRes.text();
                    const phpMatch = hcHtml.match(/var\s+url\s*=\s*['"]([^'"]*hubcloud\.php[^'"]*)['"]/i);
                    if (phpMatch) {
                      const phpRes = await fetch(phpMatch[1], {
                        headers: { Referer: hubCloudDriveUrl, "User-Agent": UA },
                        signal: AbortSignal.timeout(6000),
                      });
                      if (phpRes.ok) {
                        const phpHtml = await phpRes.text();
                        const genLinks = [...phpHtml.matchAll(/<a\s+[^>]*href=["']([^"']+)["'][^>]*>(.*?)<\/a>/gis)].map((m) => ({
                          href: m[1],
                          text: m[2].replace(/<[^>]+>/g, "").trim(),
                        }));

                        const workerDirect = genLinks.find(
                          (l) => l.href.includes(".workers.dev") && (l.href.includes(".mkv") || l.href.includes(".mp4"))
                        );
                        if (workerDirect) {
                          streams.push({
                            id: "hubcloud-worker",
                            name: "HubCloud [Dual Audio] · Direct CDN",
                            language: "hi",
                            languageName: "Hindi + English Dual",
                            quality: "1080p",
                            url: workerDirect.href,
                            rawUrl: workerDirect.href,
                            type: "video",
                            format: "video",
                            subtitles: [],
                          });
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      } catch {
        /* continue */
      }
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
      return Response.json({ ok: false, error: "No direct streams resolved", streams: [] }, { status: 200 });
    }

    streamCache.set(cacheKey, { at: Date.now(), postTitle, streams });

    return Response.json(
      { ok: true, postTitle, streams },
      {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "public, max-age=900, s-maxage=3600, stale-while-revalidate=1800",
        },
      }
    );
  } catch (err) {
    return Response.json({ ok: false, error: err?.message || "Internal error" }, { status: 500 });
  }
}
