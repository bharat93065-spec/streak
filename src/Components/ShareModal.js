'use client'
import { useState, useEffect, useRef } from 'react'
import Icon from './Icon'

export default function ShareModal({
  isOpen,
  onClose,
  title = '',
  kind = 'movie',
  id = '',
  season = null,
  episode = null,
  poster = null,
  year = '',
  vote = '',
  genres = [],
}) {
  const [copied, setCopied] = useState(false)
  const [copiedEmbed, setCopiedEmbed] = useState(false)
  const [tab, setTab] = useState('qr') // 'qr' | 'link' | 'embed'
  const [includeProgress, setIncludeProgress] = useState(true)
  const [url, setUrl] = useState('')
  const [embedCode, setEmbedCode] = useState('')

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const base = window.location.origin
      let path = `/${kind}/${id}`
      let embPath = `/embed/${kind}/${id}`
      if (includeProgress && kind === 'tv' && season && episode) {
        path += `?s=${season}&e=${episode}&play=1`
        embPath = `/embed/tv/${id}/${season}/${episode}`
      } else if (includeProgress && kind === 'movie' && season && episode) {
        path += `?play=1`
      }
      setUrl(`${base}${path}`)
      setEmbedCode(`<iframe src="${base}${embPath}" width="100%" height="100%" frameborder="0" allowfullscreen allow="autoplay; fullscreen; encrypted-media"></iframe>`)
    }
  }, [isOpen, kind, id, season, episode, includeProgress])

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2200)
    } catch {
      // Fallback
      const input = document.createElement('input')
      input.value = url
      document.body.appendChild(input)
      input.select()
      document.execCommand('copy')
      document.body.removeChild(input)
      setCopied(true)
      setTimeout(() => setCopied(false), 2200)
    }
  }

  const copyEmbedToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(embedCode)
      setCopiedEmbed(true)
      setTimeout(() => setCopiedEmbed(false), 2200)
    } catch {
      const input = document.createElement('textarea')
      input.value = embedCode
      document.body.appendChild(input)
      input.select()
      document.execCommand('copy')
      document.body.removeChild(input)
      setCopiedEmbed(true)
      setTimeout(() => setCopiedEmbed(false), 2200)
    }
  }

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${title} on 4movie.sbs`,
          text: `Watch ${title} in HD on 4movie.sbs`,
          url: url,
        })
      } catch (err) {
        if (err.name !== 'AbortError') {
          copyToClipboard()
        }
      }
    } else {
      copyToClipboard()
    }
  }

  // Generate QR Code URL via high-performance fast SVG endpoint
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(url)}&color=ffffff&bgcolor=14141c&margin=2`

  const shareText = encodeURIComponent(`Watch "${title}" (${year || ''}) free in HD on 4movie.sbs: ${url}`)
  const whatsappUrl = `https://api.whatsapp.com/send?text=${shareText}`
  const telegramUrl = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(`Watch "${title}" on 4movie.sbs`)}`
  const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(`Watching "${title}" on 4movie.sbs`)}&url=${encodeURIComponent(url)}`

  return (
    <div className="shareModalOverlay" onClick={onClose} role="dialog" aria-modal="true">
      <div className="shareModalCard" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="shareModalHeader">
          <div className="shareModalTitleGroup">
            <span className="shareModalBadge">
              <Icon name="share" />
              <span>Share & Beam</span>
            </span>
            <h3>{title}</h3>
          </div>
          <button
            type="button"
            className="shareModalClose"
            onClick={onClose}
            aria-label="Close modal"
          >
            <Icon name="x" />
          </button>
        </div>

        {/* Media Preview Pill */}
        <div className="shareMediaPreview">
          {poster && (
            <img
              src={`https://image.tmdb.org/t/p/w185${poster}`}
              alt=""
              className="sharePreviewPoster"
            />
          )}
          <div className="sharePreviewInfo">
            <h4 className="sharePreviewTitle">{title}</h4>
            <div className="sharePreviewMeta">
              <span className="sharePreviewType">{kind === 'tv' ? 'TV Show' : 'Movie'}</span>
              {year && <span>{year}</span>}
              {vote && (
                <span className="sharePreviewVote">
                  <Icon name="star" /> {vote}
                </span>
              )}
              {season && episode && (
                <span className="sharePreviewEp">
                  S{season}:E{episode}
                </span>
              )}
            </div>
            {genres && genres.length > 0 && (
              <div className="sharePreviewGenres">
                {genres.slice(0, 3).map((g) => (
                  <span key={g.name || g} className="shareGenreTag">
                    {g.name || g}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div className="shareModalTabs">
          <button
            type="button"
            className={`shareTabBtn ${tab === 'qr' ? 'is-active' : ''}`}
            onClick={() => setTab('qr')}
          >
            <Icon name="smartphone" />
            <span>Beam (QR)</span>
          </button>
          <button
            type="button"
            className={`shareTabBtn ${tab === 'link' ? 'is-active' : ''}`}
            onClick={() => setTab('link')}
          >
            <Icon name="copy" />
            <span>Share Link</span>
          </button>
          <button
            type="button"
            className={`shareTabBtn ${tab === 'embed' ? 'is-active' : ''}`}
            onClick={() => setTab('embed')}
          >
            <Icon name="code" />
            <span>Embed Code</span>
          </button>
        </div>

        {/* Body Content */}
        <div className="shareModalBody">
          {tab === 'qr' ? (
            <div className="shareQrView">
              <div className="shareQrBox">
                <img
                  src={qrUrl}
                  alt={`QR code for ${title}`}
                  className="shareQrImage"
                  width={200}
                  height={200}
                />
              </div>
              <p className="shareQrHint">
                Scan with your phone or tablet camera to instantly beam this {kind === 'tv' ? 'show' : 'movie'} and start watching.
              </p>
            </div>
          ) : tab === 'embed' ? (
            <div className="shareLinkView">
              <p style={{ margin: '0 0 10px 0', fontSize: '0.85rem', color: '#94a3b8' }}>
                Copy and paste this HTML code onto your website or blog to embed the clean 4movie player:
              </p>
              <div className="shareInputRow" style={{ alignItems: 'flex-start' }}>
                <textarea
                  readOnly
                  rows={3}
                  value={embedCode}
                  className="shareUrlInput"
                  style={{ resize: 'none', height: '72px', fontSize: '0.78rem', lineHeight: '1.4', fontFamily: 'monospace' }}
                  onClick={(e) => e.target.select()}
                />
                <button
                  type="button"
                  className={`shareCopyBtn ${copiedEmbed ? 'is-copied' : ''}`}
                  onClick={copyEmbedToClipboard}
                  style={{ height: '72px' }}
                >
                  <Icon name={copiedEmbed ? 'check' : 'copy'} />
                  <span>{copiedEmbed ? 'Copied!' : 'Copy'}</span>
                </button>
              </div>
              <p style={{ margin: '8px 0 0 0', fontSize: '0.75rem', color: '#64748b' }}>
                Embed includes multi-server auto-failover, dual audio tracks, and full responsiveness.
              </p>
            </div>
          ) : (
            <div className="shareLinkView">
              <div className="shareInputRow">
                <input
                  type="text"
                  readOnly
                  value={url}
                  className="shareUrlInput"
                  onClick={(e) => e.target.select()}
                />
                <button
                  type="button"
                  className={`shareCopyBtn ${copied ? 'is-copied' : ''}`}
                  onClick={copyToClipboard}
                >
                  <Icon name={copied ? 'check' : 'copy'} />
                  <span>{copied ? 'Copied!' : 'Copy'}</span>
                </button>
              </div>

              {/* Social share actions */}
              <div className="shareSocialGrid">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shareSocialBtn is-whatsapp"
                >
                  <span className="shareSocialIcon">💬</span>
                  <span>WhatsApp</span>
                </a>
                <a
                  href={telegramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shareSocialBtn is-telegram"
                >
                  <span className="shareSocialIcon">✈️</span>
                  <span>Telegram</span>
                </a>
                <a
                  href={twitterUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shareSocialBtn is-twitter"
                >
                  <span className="shareSocialIcon">𝕏</span>
                  <span>Twitter / X</span>
                </a>
                <button
                  type="button"
                  className="shareSocialBtn is-native"
                  onClick={handleNativeShare}
                >
                  <Icon name="share" />
                  <span>More…</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer info */}
        <div className="shareModalFooter">
          {kind === 'tv' && season && episode && (
            <label className="shareEpisodeCheckbox">
              <input
                type="checkbox"
                checked={includeProgress}
                onChange={(e) => setIncludeProgress(e.target.checked)}
              />
              <span>Include current episode (S{season} E{episode})</span>
            </label>
          )}
        </div>
      </div>
    </div>
  )
}
