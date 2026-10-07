'use client'
import { useEffect } from 'react'

const SELECTOR = '.homeRail, .titleBlock, .browseGrid, .titleEp, .homeHeroCopy, .browseHead'
const ROW_SELECTOR = '.trendingScroll'


function attachRowDrag(el) {
  if (el.dataset.drag === '1') return
  el.dataset.drag = '1'

  let isDown = false
  let startX = 0
  let scrollLeft = 0
  let hasMoved = false
  let pointerId = null

  el.addEventListener('pointerdown', (e) => {
    // Only handle mouse drag. Touch/pen devices use native smooth scrolling.
    if (e.pointerType === 'touch' || e.pointerType === 'pen' || e.button !== 0) return
    isDown = true
    hasMoved = false
    pointerId = e.pointerId
    startX = e.clientX
    scrollLeft = el.scrollLeft
    // Do NOT call setPointerCapture here: capturing pointer on pointerdown redirects
    // pointerup and click events to the row element, preventing child links and cards
    // from ever receiving click events on desktop PC/Mac.
  })

  el.addEventListener('pointermove', (e) => {
    if (!isDown || e.pointerId !== pointerId) return
    const dx = e.clientX - startX
    if (!hasMoved && Math.abs(dx) > 6) {
      hasMoved = true
      el.classList.add('row-drag')
      try {
        el.setPointerCapture(pointerId)
      } catch {}
    }
    if (hasMoved) {
      el.scrollLeft = scrollLeft - dx
    }
  })

  const endDrag = () => {
    if (!isDown) return
    if (pointerId != null) {
      try {
        if (el.hasPointerCapture?.(pointerId)) {
          el.releasePointerCapture(pointerId)
        }
      } catch {}
    }
    const didMove = hasMoved
    isDown = false
    pointerId = null
    el.classList.remove('row-drag')
    if (didMove) {
      el.dataset.ate = '1'
      setTimeout(() => {
        el.dataset.ate = ''
      }, 150)
    }
  }

  el.addEventListener('pointerup', endDrag)
  el.addEventListener('pointercancel', endDrag)

  el.addEventListener(
    'click',
    (e) => {
      if (el.dataset.ate === '1') {
        e.preventDefault()
        e.stopPropagation()
        el.dataset.ate = ''
      }
    },
    true
  )
}

function attachRowFade(el) {
  if (el.dataset.fade === '1') return
  el.dataset.fade = '1'
  const upd = () => {
    try {
      const max = el.scrollWidth - el.clientWidth
      el.classList.toggle('is-scrollable', max > 24)
      el.classList.toggle('is-end', el.scrollLeft >= max - 24)
    } catch {
      /* ignore */
    }
  }
  el.addEventListener('scroll', upd, { passive: true })
  try {
    new ResizeObserver(upd).observe(el)
  } catch {
    /* ignore */
  }
  upd()
}

export default function ScrollReveal() {
  useEffect(() => {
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
      io.observe(el)
    }

    io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('rv-on')
            io.unobserve(e.target)
          }
        })
      },
      { threshold: 0.08, rootMargin: '0px 0px -4% 0px' }
    )

    let rafId = null
    const scan = () => {
      document.querySelectorAll(SELECTOR).forEach(reveal)
      document.querySelectorAll(ROW_SELECTOR).forEach((row) => {
        attachRowDrag(row)
        attachRowFade(row)
      })
    }
    const debouncedScan = () => {
      if (rafId) cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(scan)
    }
    scan()

    const mo = new MutationObserver(debouncedScan)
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
