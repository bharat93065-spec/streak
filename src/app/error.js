'use client'

import { useEffect } from 'react'

export default function Error({ error, reset }) {
  useEffect(() => {
    if (error?.message && /loading chunk|chunkloaderror/i.test(error.message)) {
      try {
        if (!sessionStorage.getItem('streak_chunk_reload')) {
          sessionStorage.setItem('streak_chunk_reload', '1')
          window.location.reload()
        }
      } catch {
        window.location.reload()
      }
    }
  }, [error])

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '80vh',
        padding: '24px',
        textAlign: 'center',
        color: '#ffffff',
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}
    >
      <h2 style={{ fontSize: '1.4rem', fontWeight: 700, marginBottom: '10px', color: '#f8fafc' }}>
        Playback Interrupted
      </h2>
      <p style={{ color: '#94a3b8', fontSize: '0.95rem', maxWidth: '400px', lineHeight: 1.5, marginBottom: '22px' }}>
        An unexpected issue occurred while rendering. Click below to reload cleanly.
      </p>
      <div style={{ display: 'flex', gap: '12px' }}>
        <button
          onClick={() => (reset ? reset() : window.location.reload())}
          style={{
            padding: '10px 22px',
            background: '#e50914',
            color: '#fff',
            border: 'none',
            borderRadius: '8px',
            fontSize: '0.9rem',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Try Again
        </button>
        <button
          onClick={() => (window.location.href = '/')}
          style={{
            padding: '10px 20px',
            background: 'rgba(255, 255, 255, 0.08)',
            color: '#cbd5e1',
            border: '1px solid rgba(255, 255, 255, 0.15)',
            borderRadius: '8px',
            fontSize: '0.9rem',
            fontWeight: 500,
            cursor: 'pointer',
          }}
        >
          Back Home
        </button>
      </div>
    </div>
  )
}
