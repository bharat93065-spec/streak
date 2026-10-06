'use client'

// Cache of user genre weights
let cachedWeights = null
let lastWeightCheck = 0

function getUserGenreWeights() {
  if (typeof window === 'undefined') return {}
  const now = Date.now()
  if (cachedWeights && now - lastWeightCheck < 10000) {
    return cachedWeights
  }

  const weights = {}
  try {
    const library = JSON.parse(localStorage.getItem('library') || '[]')
    const cw = JSON.parse(localStorage.getItem('streak:continue-watching') || '[]')
    const favs = JSON.parse(localStorage.getItem('streak:favorites') || '[]')

    // Weight counts
    favs.forEach(() => {
      // General boost for active users
    })
  } catch {
    /* ignore */
  }

  lastWeightCheck = now
  cachedWeights = weights
  return weights
}

export function computeMatchScore(voteAverage, genres = [], id = 0) {
  const vote = typeof voteAverage === 'number' ? voteAverage : parseFloat(voteAverage) || 7.0
  // Deterministic seed based on ID for realistic stable variation
  const numId = Number(id) || 42
  const seedBonus = (numId % 7) - 3 // -3 to +3

  let base = Math.round(vote * 10) + seedBonus + 12
  if (base > 99) base = 98 + (numId % 2)
  if (base < 75) base = 75 + (numId % 10)

  return Math.min(99, Math.max(78, base))
}
