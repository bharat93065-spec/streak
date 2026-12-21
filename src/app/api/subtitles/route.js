export const runtime = "edge";
export const dynamic = "force-dynamic";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

import { stripSubtitleAds } from '../../../lib/subtitleClean'

function srtToVtt(raw) {
  let text = String(raw || "").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").trim();
  if (!text) return "";
  if (text.startsWith("WEBVTT")) return stripSubtitleAds(text);
  text = text.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2");
  text = text.replace(/(\d{2}:\d{2}),(\d{3})/g, "00:$1.$2");
  return stripSubtitleAds(`WEBVTT\n\n${text}\n`);
}

function looksLikeSubs(text) {
  return (
    text.startsWith("WEBVTT") ||
    /\d{2}:\d{2}:\d{2}[.,]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[.,]\d{3}/.test(text)
  );
}

async function gunzip(bytes) {
  // Edge-compatible gzip decode via DecompressionStream
  const ds = new DecompressionStream("gzip");
  const stream = new Blob([bytes]).stream().pipeThrough(ds);
  const buf = await new Response(stream).arrayBuffer();
  return new Uint8Array(buf);
}

export async function GET(request) {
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

  const upstream = await fetch(parsed.href, {
    headers: { "User-Agent": UA, Accept: "text/vtt, text/plain, application/x-subrip, */*" },
    redirect: "follow",
    cache: "no-store",
  });

  if (!upstream.ok) {
    return new Response(`Upstream ${upstream.status}`, { status: upstream.status });
  }

  let buf = new Uint8Array(await upstream.arrayBuffer());
  if (buf[0] === 0x1f && buf[1] === 0x8b) {
    try {
      buf = await gunzip(buf);
    } catch {
      return new Response("Could not unzip subtitle", { status: 415 });
    }
  }
  if (buf[0] === 0x50 && buf[1] === 0x4b) {
    return new Response("Zip subtitles are not supported", { status: 415 });
  }

  let text = new TextDecoder("utf-8").decode(buf);
  if (!looksLikeSubs(text)) {
    try {
      text = new TextDecoder("latin1").decode(buf);
    } catch {
      /* keep utf8 */
    }
  }
  if (!looksLikeSubs(text)) {
    return new Response("Not a subtitle file", { status: 415 });
  }

  return new Response(srtToVtt(text), {
    headers: {
      "Content-Type": "text/vtt; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "no-store",
    },
  });
}
