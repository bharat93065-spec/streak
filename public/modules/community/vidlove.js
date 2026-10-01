/**
 * Streak community module — VidLove
 * Client iframe only. No host API needed (works on Cloudflare Pages).
 * Install: /modules/community/vidlove.js
 */

function url(kind, id, season, episode) {
  const host = 'https://player.vidlove.cc/embed';
  return kind === 'tv'
    ? `${host}/tv/${id}/${season}/${episode}`
    : `${host}/movie/${id}`;
}

const MODULE = {
  id: 'vidlove',
  name: 'VidLove',
  author: 'Streak',
  version: '1.0.0',
  icon: '/icon.png',
  labels: ['community', 'iframe', 'movies', 'tv'],
  description: 'VidLove iframe embed (TMDB id)',

  async getMovieStream(id, ctx) {
    ctx?.onProgress?.({ message: 'Opening VidLove…', pct: 70 });
    return { type: 'iframe', url: url('movie', id) };
  },

  async getTvStream(id, season, episode, ctx) {
    ctx?.onProgress?.({ message: 'Opening VidLove…', pct: 70 });
    return { type: 'iframe', url: url('tv', id, season, episode) };
  },
};

return MODULE
