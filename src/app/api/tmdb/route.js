export const runtime = "edge";
export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({
    ok: true,
    service: "4movie TMDB Proxy",
    timestamp: Date.now(),
  });
}
