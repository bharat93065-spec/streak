'use client'
import { useEffect } from 'react'

const SELECTOR = '.homeRail, .titleBlock, .browseGrid, .titleEp, .homeHeroCopy, .browseHead'
const ROW_SELECTOR = '.trendingScroll'


function attachRowDrag(el) {
  // Let native browser scrolling handle all touch and wheel events naturally without any e.preventDefault()
  // This guarantees 100% smooth vertical page scrolling without glitches or freezes.
}

function attachRowFade(el) {
  // No-op: avoid scroll listeners and ResizeObservers that cause synchronous reflows
}

export default function ScrollReveal() {
  useEffect(() => {
    // On mobile devices, reveal all elements immediately without IntersectionObserver or translateY animations for fluid 60fps scrolling
    if (typeof window !== 'undefined' && window.innerWidth <= 768) {
      document.querySelectorAll(SELECTOR).forEach((el) => {
        el.classList.add('rv-on')
      })
      return
    }

    let io = null

    const reveal = (el) => {
      if (el.dataset.rv === '1') return
      el.dataset.rv = '1'
      el.classList.add('rv')
      // subtle stagger among siblings
      try {
        const sibs = [...el.parentElement.children].filter((c) =>
          c.matches(SELECTOR)
        )
        const i = Math.max(0, sibs.indexOf(el))
        el.style.transitionDelay = `${Math.min(i, 8) * 45}ms`
      } catch {
        /* ignore */
      }
      io?.observe(el)
    }

    io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('rv-on')
            io?.unobserve(e.target)
          }
        })
      },
      { threshold: 0.08, rootMargin: '0px 0px -4% 0px' }
    )

    const pendingNodes = new Set()
    let rafId = null
    const flushReveal = () => {
      rafId = null
      pendingNodes.forEach((node) => {
        if (!node.isConnected) return
        if (node.matches?.(SELECTOR)) reveal(node)
        node.querySelectorAll?.(SELECTOR).forEach(reveal)
      })
      pendingNodes.clear()
    }
    const queueScan = (mutations) => {
      let hasNew = false
      for (const m of mutations) {
        for (const n of m.addedNodes) {
          if (n.nodeType === 1) {
            pendingNodes.add(n)
            hasNew = true
          }
        }
      }
      if (!hasNew || rafId) return
      rafId = requestAnimationFrame(flushReveal)
    }

    document.querySelectorAll(SELECTOR).forEach(reveal)

    const mo = new MutationObserver(queueScan)
    mo.observe(document.body, { childList: true, subtree: true })

    // Temporary field diagnostic: visit ?scrolldbg to overlay live row
    // metrics (scrollWidth vs clientWidth, touch-action, UA). Remove after
    // the Android stuck-rows issue is resolved.
    let dbgTimer = 0
    try {
      if (/[?&]scrolldbg/.test(window.location.search)) {
        const box = document.createElement('div')
        box.id = 'scrolldbg'
        box.style.cssText =
          'position:fixed;left:8px;right:8px;bottom:8px;z-index:99999999;background:#000e;color:#0f0;font:11px/1.5 monospace;white-space:pre-wrap;padding:10px;border-radius:8px;max-height:45vh;overflow:auto;pointer-events:none;'
        document.body.appendChild(box)
        const paint = () => {
          const rows = [...document.querySelectorAll('.trendingScroll')]
          const lines = [
            `UA: ${navigator.userAgent.slice(0, 90)}`,
            `viewport: ${window.innerWidth}x${window.innerHeight} bodySW: ${document.body.scrollWidth} maxTouch: ${navigator.maxTouchPoints}`,
          ]
          rows.slice(0, 6).forEach((el, i) => {
            const cs = getComputedStyle(el)
            lines.push(
              `row${i}: sw=${el.scrollWidth} cw=${el.clientWidth} sl=${Math.round(el.scrollLeft)} ox=${cs.overflowX} ta=${cs.touchAction} kids=${el.children.length} drag=${el.dataset.drag || '-'}`
            )
          })
          box.textContent = lines.join('\n')
        }
        dbgTimer = window.setInterval(paint, 1000)
        paint()
      }
    } catch {
      /* ignore */
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId)
      io.disconnect()
      mo.disconnect()
      if (dbgTimer) window.clearInterval(dbgTimer)
    }
  }, [])

  return null
}
