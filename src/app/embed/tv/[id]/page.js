import EmbedPlayer from '@/Components/EmbedPlayer';

export const runtime = 'edge';

export async function generateMetadata({ params }) {
  const { id } = await params;
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) return { title: 'TV Embed | 4movie' };
  try {
    const res = await fetch(`https://api.themoviedb.org/3/tv/${id}?api_key=${encodeURIComponent(apiKey)}`, {
      next: { revalidate: 86400 },
    });
    if (!res.ok) throw new Error('tmdb');
    const d = await res.json();
    const year = String(d.first_air_date || '').slice(0, 4);
    const title = `${d.name || d.title}${year ? ` (${year})` : ''} - Watch Free | 4movie Embed`;
    const desc = (d.overview || 'Watch now on 4movie.').slice(0, 160);
    const images = [d.backdrop_path, d.poster_path]
      .filter(Boolean)
      .map((p) => `https://image.tmdb.org/t/p/w1280${p}`);
    return {
      title,
      description: desc,
      alternates: { canonical: `/tv/${id}` },
      openGraph: { title, description: desc, images, type: 'video.tv_show' },
      twitter: { card: 'summary_large_image', title, description: desc, images },
    };
  } catch {
    return { title: 'TV Show Embed | 4movie' };
  }
}

export default async function TvEmbedPage({ params }) {
  const { id } = await params;
  return <EmbedPlayer kind="tv" id={id} />;
}
