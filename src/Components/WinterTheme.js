'use client'
import { useEffect, useMemo, useState } from 'react'
import { useWinterTheme } from '../lib/winterTheme'

const LIGHT_PALETTE = ['#fef3c7', '#bae6fd', '#fda4af', '#fde68a', '#e0f2fe']

// Deterministic soft bokeh flake layout so SSR/hydration stays deterministic and lightweight
function buildFlakes(count) {
  let seed = 42
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
  return Array.from({ length: count }, (_, i) => {
    const size = 2.5 + rnd() * 5.2
    return {
      id: i,
      size: size.toFixed(1),
      left: (rnd() * 98).toFixed(1),
      delay: (rnd() * 14).toFixed(2),
      duration: (11 + rnd() * 11).toFixed(2),
      opacity: (0.22 + rnd() * 0.44).toFixed(2),
      drift: ((rnd() - 0.5) * 46).toFixed(1),
    }
  })
}

export default function WinterTheme() {
  const enabled = useWinterTheme()
  const [isMobile, setIsMobile] = useState(false)

  useEffect(() => {
    document.documentElement.classList.toggle('winter-theme', enabled)
  }, [enabled])

  useEffect(() => {
    const mq = window.matchMedia?.('(max-width: 768px)')
    const sync = () => setIsMobile(Boolean(mq?.matches))
    sync()
    mq?.addEventListener?.('change', sync)
    return () => mq?.removeEventListener?.('change', sync)
  }, [])

  const flakes = useMemo(() => buildFlakes(isMobile ? 14 : 30), [isMobile])
  const bulbCount = isMobile ? 14 : 30

  if (!enabled) return null

  return (
    <>
      <div className="winterLightsBar" aria-hidden="true">
        <svg width="100%" height="20" viewBox="0 0 1000 20" preserveAspectRatio="none">
          <path
            d="M0,2 Q250,11 500,3 T1000,5"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="1"
            fill="none"
          />
        </svg>
        {Array.from({ length: bulbCount }, (_, i) => {
          const leftPct = (((i + 0.5) / bulbCount) * 100).toFixed(2)
          const topPx = i % 2 === 0 ? 5 : 8
          const col = LIGHT_PALETTE[i % LIGHT_PALETTE.length]
          return (
            <span
              key={i}
              className={`winterLightBulb winterBulbGroup is-alt-${i % 3}`}
              style={{
                left: `${leftPct}%`,
                top: `${topPx}px`,
                backgroundColor: col,
                boxShadow: `0 0 8px 2px ${col}`,
              }}
            />
          )
        })}
      </div>

      <div className="winterSnowLayer" aria-hidden="true">
        {flakes.map((f) => (
          <span
            key={f.id}
            className="winterFlake"
            style={{
              width: `${f.size}px`,
              height: `${f.size}px`,
              left: `${f.left}%`,
              opacity: f.opacity,
              animationDuration: `${f.duration}s`,
              animationDelay: `-${f.delay}s`,
              '--snow-drift': `${f.drift}px`,
            }}
          />
        ))}
      </div>
    </>
  )
}
