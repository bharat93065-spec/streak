import Title from "@/views/Title";
import { fetchTitleSSR, buildTitleMetadata, buildTitleJsonLd } from "@/lib/tmdbServer";

export const runtime = "edge";

export async function generateMetadata({ params }) {
  const { id } = await params;
  const ssrData = await fetchTitleSSR("movie", id);
  return buildTitleMetadata({ kind: "movie", id, ssrData });
}

export default async function Page({ params }) {
  const { id } = await params;
  const ssrData = await fetchTitleSSR("movie", id);
  const jsonLd = buildTitleJsonLd({ kind: "movie", id, ssrData });

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      <Title kind="movie" id={id} initialData={ssrData} />
    </>
  );
}
