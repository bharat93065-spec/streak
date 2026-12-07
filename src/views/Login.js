'use client'
import { useEffect, useState } from 'react'
import Footer from '../Components/Footer'
import { useRouter } from 'next/navigation'
import toast, { Toaster } from 'react-hot-toast'

const PROFILE_EMOJIS = [
  '🧑🏻‍🦱', '🎬', '🍿', '🦊', '🐱', '🦁',
  '🐼', '🐨', '🐸', '🦋', '🐉', '🦄',
  '🚀', '🌙', '⭐', '⚡', '🔥', '❄️',
  '🎮', '🎧', '👑', '💎', '🛸', '🥷',
]

export default function Login() {
  const navigate = useRouter()
  const [mounted, setMounted] = useState(false)
  const [hasPin, setHasPin] = useState(false)
  const [emoji, setEmoji] = useState('🧑🏻‍🦱')
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pin, setPin] = useState('')
  const [fieldError, setFieldError] = useState('')

  useEffect(() => {
    setMounted(true)
    try {
      const savedPin = localStorage.getItem('UserPIN')
      const savedEmoji = localStorage.getItem('UserEmoji')
      setHasPin(Boolean(savedPin))
      if (savedEmoji) setEmoji(savedEmoji)
    } catch {}
  }, [])

  function pickEmoji(em) {
    setEmoji(em)
    setPickerOpen(false)
    setFieldError('')
    try {
      localStorage.setItem('UserEmoji', em)
    } catch {}
  }

  function startWatching() {
    if (!emoji) {
      setFieldError('emoji')
      toast.error('Select your emoji.')
      return
    }
    if (pin.length !== 4) {
      setFieldError('pin')
      toast.error('Enter a 4-digit PIN for your profile.')
      return
    }
    setFieldError('')
    try {
      localStorage.setItem('UserEmoji', emoji)
      localStorage.setItem('UserPIN', pin)
      sessionStorage.setItem('L', 'true')
    } catch {}
    setTimeout(() => navigate.push('/'), 350)
  }

  function login() {
    let savedPin = ''
    try {
      savedPin = localStorage.getItem('UserPIN') || ''
    } catch {}
    if (pin === savedPin && emoji) {
      setFieldError('')
      try {
        sessionStorage.clear()
      } catch {}
      setTimeout(() => navigate.push('/'), 350)
    } else {
      setFieldError('pin')
      toast.error('Incorrect PIN, try again.')
    }
  }

  function resetProfile() {
    try {
      localStorage.clear()
      sessionStorage.clear()
    } catch {}
    window.location.reload()
  }

  if (!mounted) return null

  return (
    <div className="loginContainer">
      <Toaster position="top-center" />
      <div className="User">
        <p style={{ marginBottom: '5vh' }}>
          {hasPin ? 'Login to your profile' : 'Create Your Watching Profile'}
        </p>
        <h1
          className={hasPin ? undefined : 'trigger'}
          style={{
            cursor: hasPin ? 'default' : 'pointer',
            border: fieldError === 'emoji' ? '1px solid #ef4444' : undefined,
          }}
          onClick={() => { if (!hasPin) setPickerOpen((v) => !v) }}
          title={hasPin ? undefined : 'Choose avatar emoji'}
        >
          {emoji}
        </h1>
        {!hasPin && pickerOpen && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(6, 1fr)',
              gap: '6px',
              padding: '10px',
              marginBottom: '12px',
              background: 'rgba(18, 20, 28, 0.96)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
              borderRadius: '12px',
              maxWidth: '240px',
            }}
          >
            {PROFILE_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => pickEmoji(em)}
                style={{
                  fontSize: '20px',
                  background: emoji === em ? 'rgba(255,255,255,0.16)' : 'transparent',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '4px',
                  cursor: 'pointer',
                }}
              >
                {em}
              </button>
            ))}
          </div>
        )}
        <input
          type="password"
          maxLength={4}
          inputMode="numeric"
          value={pin}
          onChange={(e) => {
            setFieldError('')
            setPin(e.target.value.replace(/\D/g, '').slice(0, 4))
          }}
          placeholder={hasPin ? 'Your PIN' : '4 Digits Code'}
          id="pinCode"
          style={{ border: fieldError === 'pin' ? '1px solid #ef4444' : undefined }}
        />
        <button type="button" onClick={hasPin ? login : startWatching}>
          Start Watching
        </button>
        {hasPin && (
          <p id="createNewProfile" onClick={resetProfile} style={{ cursor: 'pointer' }}>
            Forgot PIN?
          </p>
        )}
      </div>
      <Footer style={{ position: 'fixed', bottom: 0 }} />
    </div>
  )
}
