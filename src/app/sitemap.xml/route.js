import { buildSitemapIndexXml, serveCachedXml } from '@/lib/sitemapXml'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export async function GET(request) {
  return serveCachedXml(request, 86400, async () => buildSitemapIndexXml())
}
