import TV from '@/views/TV'

export const runtime = "edge"

export const metadata = {
  title: 'TV Shows – 4movie',
  description: 'Stream trending, popular, and top-rated TV shows free in HD.',
}

export default function Page() {
  return <TV />
}
