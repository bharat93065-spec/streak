import TV from '@/views/TV'


export const metadata = {
  title: 'Watch TV Shows, Anime & K-Drama Free in HD',
  description:
    'Stream trending TV series, anime, K-dramas, and Hindi web shows free in HD on 4movie (4movie.sbs). Multi-audio dubs, subtitles, and zero sign up.',
  alternates: { canonical: 'https://4movie.sbs/shows' },
  openGraph: {
    title: 'Watch TV Shows, Anime & K-Drama Free in HD | 4movie',
    description:
      'Stream trending TV series, anime, K-dramas, and Hindi web shows free in HD on 4movie (4movie.sbs). Multi-audio dubs, subtitles, and zero sign up.',
    url: 'https://4movie.sbs/shows',
    siteName: '4movie',
    images: [{ url: 'https://4movie.sbs/icon-512.png', width: 512, height: 512 }],
  },
}

export default function Page() {
  return <TV />
}
