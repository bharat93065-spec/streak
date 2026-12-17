const API = '/api/tmdb'

/**
 * Intelligent parsing of search terms:
 * Extracts year, cleans extraneous words ("season 1", "movie", "tv show", "episode 3", "full movie"),
 * and produces useful fallback variations (e.g. Roman numerals II <-> 2, stripped punctuation).
 */
export function parseSearchTerms(rawQuery) {
  const original = (rawQuery || '').trim()
  if (!original) {
    return { original: '', clean: '', year: null, variations: [] }
  }

  // 1. Extract 4-digit release year (e.g. 1999, 2024)
  let year = null
  const yearMatch = original.match(/\b(19\d\d|20\d\d)\b/)
  if (yearMatch) {
    year = yearMatch[1]
  }

  // 2. Remove season / episode indicators: "season 2", "s02", "s2", "ep 4", "episode 10"
  let clean = original
    .replace(/\b(?:season|series|s)\s*0*(\d{1,2})\b/gi, '')
    .replace(/\b(?:ep|episode)\s*0*(\d{1,3})\b/gi, '')
    // Remove year from clean query so TMDB string match doesn't fail
    .replace(/\b(19\d\d|20\d\d)\b/g, '')
    // Remove common search filler words
    .replace(/\b(?:full\s+movie|movie|film|tv\s+show|tv\s+series|show|series|anime)\b/gi, '')
    // Remove standalone '1' at end if preceded by title (e.g. "iron man 1" -> "iron man")
    .replace(/\s+0*1$/i, '')
    // Normalize special characters & redundant spaces
    .replace(/[^\w\s\u00C0-\u024F\u4E00-\u9FFF\u3040-\u30FF\u0600-\u06FF\u0900-\u097F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  const variations = []
  if (clean && clean.toLowerCase() !== original.toLowerCase()) {
    variations.push(clean)
  }

  // Roman numeral & number variations (e.g. "gladiator 2" -> "gladiator II")
  const numeralMap = [
    [/\b2\b/g, 'II'],
    [/\bii\b/gi, '2'],
    [/\b3\b/g, 'III'],
    [/\biii\b/gi, '3'],
    [/\b4\b/g, 'IV'],
    [/\biv\b/gi, '4'],
    [/\b5\b/g, 'V'],
    [/\bv\b/gi, '5'],
  ]

  for (const [pattern, repl] of numeralMap) {
    if (pattern.test(original)) {
      const v = original
        .replace(pattern, repl)
        .replace(/\b(19\d\d|20\d\d)\b/g, '')
        .replace(/\s+/g, ' ')
        .trim()
      if (v && v.toLowerCase() !== original.toLowerCase()) {
        variations.push(v)
      }
    }
  }

  // Clean punctuation version if original had dashes/colons/etc.
  const noPunct = original
    .replace(/[-_:.!?'"&]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (noPunct && noPunct.toLowerCase() !== original.toLowerCase()) {
    variations.push(noPunct)
  }

  return {
    original,
    clean: clean || original,
    year,
    variations: [...new Set(variations.filter((v) => v && v.length >= 2 && v.toLowerCase() !== original.toLowerCase()))],
  }
}

/**
 * Normalizes a TMDB raw result into a clean card object
 */
export function normalizeCard(r) {
  if (!r || r.adult) return null
  const isTV = r.media_type ? r.media_type === 'tv' : !(r.title || r.release_date)
  const poster = r.poster_path || r.backdrop_path || null
  const title = r.title || r.name || r.original_title || r.original_name || ''
  if (!title) return null

  return {
    id: r.id,
    img: poster,
    title,
    vote: r.vote_average != null ? Number(r.vote_average) : 0,
    show: isTV ? 'true' : 'false',
    type: isTV ? 'tv' : 'movie',
    year: String(r.release_date || r.first_air_date || '').slice(0, 4),
    releaseDate: r.release_date || r.first_air_date || '',
    overview: r.overview || '',
    popularity: r.popularity || 0,
  }
}

/**
 * Smart Search: queries primary search, and if needed runs fallback variations,
 * extracting movies, shows, and people with known_for items.
 */
export async function smartSearch(rawQuery, { signal, filter = 'all' } = {}) {
  const q = (rawQuery || '').trim()
  if (!q) return { results: [], people: [] }

  const terms = parseSearchTerms(q)

  // Determine TMDB search endpoints
  const searchKind = filter === 'movie' ? 'movie' : filter === 'tv' ? 'tv' : 'multi'

  const fetchPage = async (queryText, page = 1) => {
    try {
      const url = `${API}/search/${searchKind}?query=${encodeURIComponent(queryText)}&include_adult=false&page=${page}`
      const res = await fetch(url, { signal })
      if (!res.ok) return []
      const data = await res.json()
      return data.results || []
    } catch {
      return []
    }
  }

  // 1. Fetch primary search results (pages 1, 2, and 3 in parallel for rich results up to 60 titles)
  const primaryPromises = [
    fetchPage(terms.original, 1),
    fetchPage(terms.original, 2),
    fetchPage(terms.original, 3),
  ]
  const primaryResults = (await Promise.all(primaryPromises)).flat()

  let combined = [...primaryResults]

  // 2. If primary results are sparse (< 4) or empty, and we have variations (e.g. without "season 4" or without year):
  if (combined.length < 4 && terms.variations.length > 0) {
    const varPromises = terms.variations.slice(0, 2).map((v) => fetchPage(v, 1))
    const varResults = (await Promise.all(varPromises)).flat()
    combined.push(...varResults)
  }

  // Process results into titles and people
  const seenTitles = new Set()
  const seenPeople = new Set()
  const titles = []
  const people = []

  for (const item of combined) {
    if (!item || item.adult) continue

    // Handle person
    if (item.media_type === 'person') {
      if (!seenPeople.has(item.id)) {
        seenPeople.add(item.id)
        people.push({
          id: item.id,
          name: item.name,
          profile_path: item.profile_path,
          department: item.known_for_department || 'Artist',
          popularity: item.popularity || 0,
        })
      }
      // Extract known_for movies/shows into titles
      if (Array.isArray(item.known_for)) {
        for (const k of item.known_for) {
          const card = normalizeCard(k)
          if (card) {
            const key = `${card.type}-${card.id}`
            if (!seenTitles.has(key)) {
              seenTitles.add(key)
              titles.push(card)
            }
          }
        }
      }
      continue
    }

    // Handle movie or tv show
    const card = normalizeCard(item)
    if (card) {
      const key = `${card.type}-${card.id}`
      if (!seenTitles.has(key)) {
        seenTitles.add(key)
        titles.push(card)
      }
    }
  }

  // Sort/boost items:
  // 1. If user typed a specific year (e.g. "2024"), boost matching release year to the very top!
  // 2. Exact or prefix title match boost
  const queryLower = terms.clean.toLowerCase()
  titles.sort((a, b) => {
    if (terms.year) {
      const aMatchesYear = a.year === terms.year
      const bMatchesYear = b.year === terms.year
      if (aMatchesYear && !bMatchesYear) return -1
      if (!aMatchesYear && bMatchesYear) return 1
    }

    const aExact = a.title.toLowerCase() === queryLower
    const bExact = b.title.toLowerCase() === queryLower
    if (aExact && !bExact) return -1
    if (!aExact && bExact) return 1

    const aStarts = a.title.toLowerCase().startsWith(queryLower)
    const bStarts = b.title.toLowerCase().startsWith(queryLower)
    if (aStarts && !bStarts) return -1
    if (!aStarts && bStarts) return 1

    return (b.popularity || 0) - (a.popularity || 0)
  })

  // Sort people by popularity
  people.sort((a, b) => (b.popularity || 0) - (a.popularity || 0))

  return {
    results: titles,
    people: people.slice(0, 8),
  }
}
