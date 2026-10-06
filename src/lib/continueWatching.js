'use client'

const STORAGE_KEY = 'streak:continue-watching'
const MAX_ITEMS = 20

export function getContinueWatching() {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const list = JSON.parse(raw)
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

export function saveContinueWatching(item) {
  if (typeof window === 'undefined' || !item?.id || !item?.kind) return
  try {
    const list = getContinueWatching()
    const key = `${item.kind}:${item.id}`
    const existingIdx = list.findIndex((x) => `${x.kind}:${x.id}` === key)

    const updated = {
      id: String(item.id),
      kind: item.kind,
      title: item.title || '',
      backdrop: item.backdrop || item.poster || '',
      season: item.season || 1,
      episode: item.episode || 1,
      current: Math.round(item.current || 0),
      duration: Math.round(item.duration || 0),
      pct: item.duration > 0 ? Math.min(100, Math.max(5, Math.round((item.current / item.duration) * 100))) : 15,
      updatedAt: Date.now(),
    }

    let nextList = list.filter((_, idx) => idx !== existingIdx)
    nextList.unshift(updated)
    if (nextList.length > MAX_ITEMS) {
      nextList = nextList.slice(0, MAX_ITEMS)
    }

    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextList))
    // Dispatch custom event for real-time sync across components
    window.dispatchEvent(new CustomEvent('streak:continue-watching-updated', { detail: nextList }))
  } catch {
    /* ignore storage quota */
  }
}

export function removeContinueWatching(kind, id) {
  if (typeof window === 'undefined') return
  try {
    const list = getContinueWatching()
    const nextList = list.filter((x) => !(x.kind === kind && String(x.id) === String(id)))
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextList))
    window.dispatchEvent(new CustomEvent('streak:continue-watching-updated', { detail: nextList }))
  } catch {
    /* ignore */
  }
}
