import EmbedPlayer from '@/Components/EmbedPlayer';

export const runtime = 'edge';

export async function generateMetadata({ params }) {
  const { id } = await params;
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) return { title: 'Movie Embed | 4movie' };
  try {
    const res = await fetch(`https://api.themoviedb.org/3/movie/${id}?api_key=${encodeURIComponent(apiKey)}`, {
      next: { revalidate: 86400 },
    });
    if (!res.ok) throw new Error('tmdb');
    const d = await res.json();
    const year = String(d.release_date || '').slice(0, 4);
    const title = `${d.title}${year ? ` (${year})` : ''} - Watch Free | 4movie Embed`;
    const desc = (d.overview || 'Watch now on 4movie.').slice(0, 160);
    const images = [d.backdrop_path, d.poster_path]
      .filter(Boolean)
      .map((p) => `https://image.tmdb.org/t/p/w1280${p}`);
    return {
      title,
      description: desc,
      alternates: { canonical: `/movie/${id}` },
      openGraph: { title, description: desc, images, type: 'video.movie' },
      twitter: { card: 'summary_large_image', title, description: desc, images },
    };
  } catch {
    return { title: 'Movie Embed | 4movie' };
  }
}

export default async function MovieEmbedPage({ params }) {
  const { id } = await params;
  return <EmbedPlayer kind="movie" id={id} />;
}
