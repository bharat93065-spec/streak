import Movies from '@/views/Movies'

export const runtime = "edge"

export const metadata = {
  title: 'Movies – 4movie',
  description: 'Watch trending and popular movies online free in HD.',
}

export default function Page() {
  return <Movies />
}
