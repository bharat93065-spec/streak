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
  const staticConfig = [
    { path: "", priority: 1.0, freq: "daily" },
    { path: "/movies", priority: 0.9, freq: "daily" },
    { path: "/shows", priority: 0.9, freq: "daily" },
    { path: "/tv", priority: 0.8, freq: "daily" },
    { path: "/discover", priority: 0.8, freq: "daily" },
    { path: "/search", priority: 0.7, freq: "daily" },
    { path: "/browse", priority: 0.7, freq: "daily" },
    { path: "/list", priority: 0.6, freq: "weekly" },
    { path: "/settings", priority: 0.5, freq: "monthly" },
    { path: "/modules", priority: 0.5, freq: "monthly" },
    { path: "/terms", priority: 0.3, freq: "monthly" },
    { path: "/privacy", priority: 0.3, freq: "monthly" },
    { path: "/dmca", priority: 0.3, freq: "monthly" },
  ];

  const staticRoutes = staticConfig.map((item) => ({
    url: `${BASE}${item.path || "/"}`,
    lastModified: now,
    changeFrequency: item.freq,
    priority: item.priority,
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
