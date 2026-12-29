import Movies from '@/views/Movies'


export const metadata = {
  title: 'Watch Movies Free in HD & 4K',
  description:
    'Browse and stream trending, top-rated, and new 2026 movies free in HD and 4K UHD on 4movie (4movie.sbs). Multi-audio, subtitles, no sign up required.',
  alternates: { canonical: 'https://4movie.sbs/movies' },
  openGraph: {
    title: 'Watch Movies Free in HD & 4K | 4movie',
    description:
      'Browse and stream trending, top-rated, and new 2026 movies free in HD and 4K UHD on 4movie (4movie.sbs). Multi-audio, subtitles, no sign up required.',
    url: 'https://4movie.sbs/movies',
    siteName: '4movie',
    images: [{ url: 'https://4movie.sbs/icon-512.png', width: 512, height: 512 }],
  },
}

export default function Page() {
  return <Movies />
}
