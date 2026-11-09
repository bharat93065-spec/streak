'use client'
import { useEffect, useRef, useState } from 'react'

export default function IframeWithFallback({
  src: initialSrc,
  kind,
  id,
  season,
  episode,
  onFallback,
  onLoad,
}) {
  const [src, setSrc] = useState(initialSrc)
  const iframeRef = useRef(null)

  useEffect(() => {
    setSrc(initialSrc)
  }, [initialSrc])

  useEffect(() => {
    const iframe = iframeRef.current
    if (!iframe) return

    const handleLoad = () => {
      onLoad?.()
    }

    iframe.addEventListener('load', handleLoad)
    return () => {
      iframe.removeEventListener('load', handleLoad)
    }
  }, [src, onLoad])

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', background: '#000' }}>
      <iframe
        ref={iframeRef}
        src={src}
        title="stream"
        loading="eager"
        fetchPriority="high"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
        allowFullScreen
        style={{ width: '100%', height: '100%', border: 'none' }}
      />
    </div>
  )
}