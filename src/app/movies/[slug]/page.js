import { notFound } from 'next/navigation'
import CollectionPage from '@/views/CollectionPage'
import {
  buildCollectionJsonLd,
  buildCollectionMetadata,
  fetchCollectionSSR,
  getCollectionConfig,
  getSiblingCollections,
} from '@/lib/seoCollections'

export const runtime = 'edge'

export async function generateMetadata({ params }) {
  const { slug } = await params
  const collection = getCollectionConfig('movie', slug)
  if (!collection) return { title: 'Collection Not Found' }
  return buildCollectionMetadata(collection)
}

export default async function MovieCollectionRoute({ params }) {
  const { slug } = await params
  const collection = getCollectionConfig('movie', slug)
  if (!collection) notFound()

  const { cards, totalResults, totalPages } = await fetchCollectionSSR(collection)
  const jsonLd = buildCollectionJsonLd(collection, cards)
  const siblings = getSiblingCollections('movie')

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      <CollectionPage
        collection={collection}
        siblings={siblings}
        initialCards={cards}
        totalResults={totalResults}
        totalPages={totalPages}
      />
    </>
  )
}
