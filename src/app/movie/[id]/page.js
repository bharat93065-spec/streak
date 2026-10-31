import Title from "@/views/Title";

export const runtime = "edge";

const TMDB_API_KEY = process.env.TMDB_API_KEY || "84120436235fe71398e95a662f44db8b";

export async function generateMetadata({ params }) {
  const { id } = await params;
  try {
    const res = await fetch(`https://api.themoviedb.org/3/movie/${id}?api_key=${TMDB_API_KEY}`, {
      next: { revalidate: 86400 },
    });
    if (!res.ok) throw new Error("tmdb");
    const d = await res.json();
    const year = String(d.release_date || "").slice(0, 4);
    const title = `${d.title}${year ? ` (${year})` : ''}`;
    const desc = (d.overview || "Watch now on 4movie.").slice(0, 160);
    const images = [d.backdrop_path, d.poster_path]
      .filter(Boolean)
      .map((p) => `https://image.tmdb.org/t/p/w1280${p}`);
    return {
      title,
      description: desc,
      alternates: { canonical: `/movie/${id}` },
      openGraph: { title, description: desc, images, type: "video.movie" },
      twitter: { card: "summary_large_image", title, description: desc, images },
    };
  } catch {
    return { title: "Movie | 4movie" };
  }
}

export default function Page() {
  return <Title kind="movie" />;
}
