export const revalidate = 86400;

const BASE = "https://4movie.in";
const TMDB_API_KEY = process.env.TMDB_API_KEY || "84120436235fe71398e95a662f44db8b";

async function ids(endpoint) {
  try {
    const res = await fetch(`https://api.themoviedb.org/3/${endpoint}?api_key=${TMDB_API_KEY}&include_adult=false`, {
      next: { revalidate: 86400 },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.results || []).filter((r) => !r.adult).slice(0, 40).map((r) => r.id);
  } catch {
    return [];
  }
}

export default async function sitemap() {
  const now = new Date();
  const staticRoutes = ["", "/browse", "/list", "/settings", "/modules", "/terms", "/privacy", "/dmca"].map((p) => ({
    url: `${BASE}${p || "/"}`,
    lastModified: now,
    changeFrequency: "daily",
    priority: p === "" ? 1 : (p === "/terms" || p === "/privacy" || p === "/dmca" ? 0.4 : 0.6),
  }));
  const [movies, shows] = await Promise.all([
    ids("trending/movie/week"),
    ids("trending/tv/week"),
  ]);
  const titles = [
    ...movies.map((id) => ({
      url: `${BASE}/movie/${id}`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
    })),
    ...shows.map((id) => ({
      url: `${BASE}/tv/${id}`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
    })),
  ];
  return [...staticRoutes, ...titles];
}
