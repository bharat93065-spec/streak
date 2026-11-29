import EmbedPlayer from '@/Components/EmbedPlayer';

export const runtime = 'edge';

export async function generateMetadata({ params }) {
  const { id, season, episode } = await params;
  const apiKey = process.env.TMDB_API_KEY;
  const sNum = parseInt(season || '1', 10);
  const eNum = parseInt(episode || '1', 10);

  if (!apiKey) return { title: `S${sNum} E${eNum} | 4movie Embed` };
  try {
    const res = await fetch(`https://api.themoviedb.org/3/tv/${id}?api_key=${encodeURIComponent(apiKey)}`, {
      next: { revalidate: 86400 },
    });
    if (!res.ok) throw new Error('tmdb');
    const d = await res.json();
    const title = `${d.name || d.title} S${sNum} E${eNum} - Watch Free | 4movie Embed`;
    const desc = (d.overview || 'Watch now on 4movie.').slice(0, 160);
    const images = [d.backdrop_path, d.poster_path]
      .filter(Boolean)
      .map((p) => `https://image.tmdb.org/t/p/w1280${p}`);
    return {
      title,
      description: desc,
      alternates: { canonical: `/tv/${id}?s=${sNum}&e=${eNum}` },
      openGraph: { title, description: desc, images, type: 'video.tv_show' },
      twitter: { card: 'summary_large_image', title, description: desc, images },
    };
  } catch {
    return { title: `S${sNum} E${eNum} | 4movie Embed` };
  }
}

export default async function TvSeasonEpisodeEmbedPage({ params }) {
  const { id, season, episode } = await params;
  const sNum = parseInt(season || '1', 10);
  const eNum = parseInt(episode || '1', 10);

  return <EmbedPlayer kind="tv" id={id} initialSeason={sNum} initialEpisode={eNum} />;
}
