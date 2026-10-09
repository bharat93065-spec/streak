'use client'
import { useEffect } from 'react'

const SELECTOR = '.homeRail, .titleBlock, .browseGrid, .titleEp, .homeHeroCopy, .browseHead'
const ROW_SELECTOR = '.trendingScroll'


function attachRowDrag(el) {
  if (el.dataset.drag === '1') return
  el.dataset.drag = '1'

  // 1. Wheel handling: Map vertical mouse wheel to horizontal scroll; let native horizontal trackpad pass through
  el.addEventListener(
    'wheel',
    (e) => {
      // If user is doing native horizontal trackpad swipe (e.deltaX dominant):
      // Let browser handle it natively with full trackpad momentum
      if (Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return

      // If user is doing vertical scroll over the rail with a mouse wheel:
      // Map deltaY directly to horizontal scroll
      if (Math.abs(e.deltaY) > 0.5) {
        const maxScroll = el.scrollWidth - el.clientWidth
        if (maxScroll <= 0) return

        const canScrollLeft = e.deltaY < 0 && el.scrollLeft > 0
        const canScrollRight = e.deltaY > 0 && el.scrollLeft < maxScroll

        if (canScrollLeft || canScrollRight) {
          e.preventDefault()
          el.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 25 : 1)
        }
      }
    },
    { passive: false }
  )

  // 2. Mouse / Pointer drag for desktop
  let isPointerDown = false
  let pointerStartX = 0
  let pointerScrollStart = 0
  let pointerMoved = false

  const onPointerMove = (e) => {
    if (!isPointerDown) return
    const dx = e.clientX - pointerStartX
    if (!pointerMoved && Math.abs(dx) > 5) {
      pointerMoved = true
      el.classList.add('row-drag')
    }
    if (pointerMoved) {
      el.scrollLeft = pointerScrollStart - dx
      e.preventDefault()
    }
  }

  const onPointerUp = () => {
    if (!isPointerDown) return
    isPointerDown = false
    el.classList.remove('row-drag')
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', onPointerUp)
    window.removeEventListener('pointercancel', onPointerUp)

    if (pointerMoved) {
      el.dataset.ate = '1'
      setTimeout(() => {
        el.dataset.ate = ''
      }, 150)
    }
  }

  el.addEventListener('pointerdown', (e) => {
    // Only handle primary mouse/pen button
    if (e.pointerType === 'touch' || e.button !== 0) return
    if (e.target.closest('button')) return

    isPointerDown = true
    pointerMoved = false
    pointerStartX = e.clientX
    pointerScrollStart = el.scrollLeft

    window.addEventListener('pointermove', onPointerMove, { passive: false })
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)
  })

  // 3. Touch handling for mobile finger swipe with kinetic momentum
  let isTouchDown = false
  let touchStartX = 0
  let touchStartY = 0
  let lastTouchX = 0
  let lastTouchTime = 0
  let velocityX = 0
  let touchScrollStart = 0
  let isHorizontalTouch = null
  let touchMoved = false

  el.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length !== 1) return
      if (e.target.closest('button')) return

      isTouchDown = true
      touchMoved = false
      isHorizontalTouch = null
      touchStartX = e.touches[0].clientX
      touchStartY = e.touches[0].clientY
      lastTouchX = touchStartX
      lastTouchTime = Date.now()
      velocityX = 0
      touchScrollStart = el.scrollLeft
    },
    { passive: true }
  )

  el.addEventListener(
    'touchmove',
    (e) => {
      if (!isTouchDown || e.touches.length !== 1) return
      const curX = e.touches[0].clientX
      const dx = curX - touchStartX
      const dy = e.touches[0].clientY - touchStartY

      if (isHorizontalTouch === null) {
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
          isHorizontalTouch = Math.abs(dx) >= Math.abs(dy)
        }
      }

      if (isHorizontalTouch) {
        touchMoved = true
        el.scrollLeft = touchScrollStart - dx

        const now = Date.now()
        const dt = now - lastTouchTime
        if (dt > 0) {
          velocityX = (lastTouchX - curX) / dt
        }
        lastTouchX = curX
        lastTouchTime = now

        if (e.cancelable) e.preventDefault()
      }
    },
    { passive: false }
  )

  const onTouchEnd = () => {
    isTouchDown = false
    if (touchMoved) {
      el.dataset.ate = '1'
      setTimeout(() => {
        el.dataset.ate = ''
      }, 150)

      // Apply kinetic coasting/momentum on finger release
      if (Math.abs(velocityX) > 0.15) {
        let v = velocityX * 180
        const step = () => {
          if (Math.abs(v) < 1 || isTouchDown) return
          el.scrollLeft += v * 0.08
          v *= 0.92
          requestAnimationFrame(step)
        }
        requestAnimationFrame(step)
      }
    }
  }

  el.addEventListener('touchend', onTouchEnd, { passive: true })
  el.addEventListener('touchcancel', onTouchEnd, { passive: true })

  // 4. Suppress card click after dragging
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
