export const runtime = "edge";
export const dynamic = "force-dynamic";

// Cloudflare Pages cannot run Playwright/Chromium.
// This stub returns 501 so the frontend falls back to iframe embeds
// (see public/modules/community/vidsrc.js).
// If you run the full backend elsewhere (Vercel/VPS), set BACKEND_URL
// and this route will proxy to it.

export async function GET(request) {
  const backend = process.env.BACKEND_URL;
  if (backend) {
    const url = new URL("/api/extract", backend.replace(/\/$/, ""));
    const reqUrl = new URL(request.url);
    reqUrl.searchParams.forEach((v, k) => url.searchParams.set(k, v));
    const res = await fetch(url.href, { headers: { Accept: "application/json" } });
    const body = await res.text();
    return new Response(body, {
      status: res.status,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }
  return Response.json(
    {
      success: false,
      error: "extract disabled on Cloudflare Pages (no Chromium). Frontend uses iframe fallback. Run full backend on Vercel/VPS and set BACKEND_URL to enable HLS.",
      results: {},
    },
    { status: 501 }
  );
}
