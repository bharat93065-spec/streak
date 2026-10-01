'use client'
import { useEffect } from 'react'
import Footer from './Footer'

export default function Loading({ time }) {
  useEffect(() => {
    const ms = time || 700
    const t = setTimeout(() => {
      const el = document.querySelector('.Loader')
      if (!el) return
      el.style.opacity = '0'
      el.style.zIndex = '-1'
      el.style.pointerEvents = 'none'
    }, ms)
    return () => clearTimeout(t)
  }, [time])

  return (
    <div className="Loader">
      <span className="spin" role="status" aria-label="Loading" />
      <Footer style={{ bottom: 0, position: 'fixed' }} />
    </div>
  )
}
