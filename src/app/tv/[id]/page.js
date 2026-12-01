import Title from '@/views/Title'
import { fetchTitleSSR, buildTitleMetadata, buildTitleJsonLd } from '@/lib/tmdbServer'

export const runtime = 'edge'

export async function generateMetadata({ params }) {
  const { id } = await params
  const ssrData = await fetchTitleSSR('tv', id)
  return buildTitleMetadata({ kind: 'tv', id, ssrData })
}

export default async function Page({ params }) {
  const { id } = await params
  const ssrData = await fetchTitleSSR('tv', id)
  const jsonLd = buildTitleJsonLd({ kind: 'tv', id, ssrData })

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      <Title kind="tv" id={id} initialData={ssrData} />
    </>
  )
}
