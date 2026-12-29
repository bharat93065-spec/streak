import EmbedPlayer from '@/Components/EmbedPlayer';

export const runtime = 'edge';

export const metadata = {
  title: 'Embed Player | 4movie',
  description: 'Stream movies and TV shows free with 4movie embed player.',
};

export default async function GenericEmbedPage({ searchParams }) {
  const sp = await searchParams;
  const rawId = sp?.id || sp?.tmdb || '';
  const type = sp?.type === 'tv' || sp?.kind === 'tv' ? 'tv' : 'movie';
  const season = parseInt(sp?.season || sp?.s || '1', 10) || 1;
  const episode = parseInt(sp?.episode || sp?.e || '1', 10) || 1;

  if (!rawId) {
    return (
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        width: '100vw',
        height: '100vh',
        background: '#090a0f',
        color: '#f8fafc',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        textAlign: 'center',
        padding: '24px',
      }}>
        <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: '0 0 12px 0', color: '#e50914' }}>
          4movie Embed API
        </h1>
        <p style={{ color: '#94a3b8', fontSize: '0.95rem', maxWidth: '480px', lineHeight: 1.6, margin: '0 0 24px 0' }}>
          Usage instructions for webmasters and third-party developers:
        </p>
        <div style={{
          textAlign: 'left',
          background: 'rgba(255, 255, 255, 0.05)',
          padding: '16px 20px',
          borderRadius: '12px',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          fontSize: '0.88rem',
          color: '#cbd5e1',
          maxWidth: '540px',
          width: '100%',
        }}>
          <p style={{ margin: '0 0 8px 0' }}><strong>Movie Embed:</strong></p>
          <code style={{ display: 'block', background: '#000', padding: '8px 12px', borderRadius: '6px', color: '#38bdf8', marginBottom: '16px' }}>
            https://4movie.sbs/embed/movie/[tmdb_id]
          </code>
          <p style={{ margin: '0 0 8px 0' }}><strong>TV Show Embed:</strong></p>
          <code style={{ display: 'block', background: '#000', padding: '8px 12px', borderRadius: '6px', color: '#38bdf8', marginBottom: '8px' }}>
            https://4movie.sbs/embed/tv/[tmdb_id]/[season]/[episode]
          </code>
          <code style={{ display: 'block', background: '#000', padding: '8px 12px', borderRadius: '6px', color: '#38bdf8' }}>
            https://4movie.sbs/embed?tmdb=[id]&type=tv&s=1&e=1
          </code>
        </div>
      </div>
    );
  }

  return (
    <EmbedPlayer
      kind={type}
      id={rawId}
      initialSeason={season}
      initialEpisode={episode}
    />
  );
}
