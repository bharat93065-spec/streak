'use client'
import React, { useState } from 'react'
import Link from 'next/link'

export default function Footer({ style }) {
  const [modal, setModal] = useState(null)

  const scrollToTop = () => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  return (
    <footer className="SiteFooter" style={style}>
      <div className="footerDivider" />

      <div className="footerContainer">
        {/* Left Side: Legal disclaimer */}
        <div className="footerLeft">
          <p className="footerDisclaimer">
            4Movie does not host, upload, or store any files. Titles shown here are indexed automatically from public sources and third-party services. The media stays on those platforms — we only provide links.
          </p>
        </div>

        {/* Right Side: Version/Copyright + Links + Back to top button */}
        <div className="footerRight">
          <div className="footerRightContent">
            <div className="footerCopyright">
              © {new Date().getFullYear()} 4Movie · v2.0.0
            </div>
            <div className="footerLinksRow">
              <button
                type="button"
                className="footerLinkBtn"
                onClick={() => setModal('help')}
              >
                Get help
              </button>
              <a
                href="https://t.me/fourmovie_update"
                target="_blank"
                rel="noopener noreferrer"
                data-allow-external="true"
                className="footerLink"
              >
                Telegram
              </a>
              <a
                href="https://t.me/fourmoviesearch_bot"
                target="_blank"
                rel="noopener noreferrer"
                data-allow-external="true"
                className="footerLink"
              >
                Search Bot
              </a>
              <a
                href="https://discord.gg/Q8VuMF5xKk"
                target="_blank"
                rel="noopener noreferrer"
                data-allow-external="true"
                className="footerLink"
              >
                Discord
              </a>
              <Link href="/terms" className="footerLink" onClick={(e) => { e.preventDefault(); setModal('terms') }}>
                Terms
              </Link>
              <Link href="/privacy" className="footerLink" onClick={(e) => { e.preventDefault(); setModal('privacy') }}>
                Privacy
              </Link>
              <Link href="/dmca" className="footerLink" onClick={(e) => { e.preventDefault(); setModal('dmca') }}>
                DMCA
              </Link>
              <button
                type="button"
                className="footerLinkBtn"
                onClick={() => setModal('domains')}
              >
                Official domains
              </button>
            </div>
          </div>

          {/* Circular Back to top button */}
          <button
            type="button"
            onClick={scrollToTop}
            className="footerScrollTopBtn"
            aria-label="Back to top"
            title="Back to top"
          >
            <svg
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="12" y1="19" x2="12" y2="5" />
              <polyline points="5 12 12 5 19 12" />
            </svg>
          </button>
        </div>
      </div>

      {modal && (
        <div className="footerModalOverlay" onClick={() => setModal(null)} role="dialog" aria-modal="true">
          <div className="footerModal" onClick={(e) => e.stopPropagation()}>
            <div className="footerModalHead">
              <h3>
                {modal === 'help' && 'Need Help?'}
                {modal === 'terms' && 'Terms of Service'}
                {modal === 'privacy' && 'Privacy Policy'}
                {modal === 'dmca' && 'DMCA & Copyright Notice'}
                {modal === 'domains' && 'Official Domains'}
              </h3>
              <button type="button" className="footerModalClose" onClick={() => setModal(null)} aria-label="Close">
                ✕
              </button>
            </div>
            <div className="footerModalBody">
              {modal === 'help' && (
                <div>
                  <p>
                    Having trouble with streaming or playback? Try switching between servers (EARTH, MOON, MARS, JUPITER) using the server selector in the player.
                  </p>
                  <p style={{ marginTop: '12px' }}>
                    Join our Telegram channel for daily 4K/HD movie drops, or search anytime via our bot:
                  </p>
                  <p style={{ marginTop: '8px', display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
                    <a href="https://t.me/fourmovie_update" target="_blank" rel="noopener noreferrer" data-allow-external="true" style={{ color: '#38bdf8', fontWeight: '600', textDecoration: 'underline' }}>
                      @fourmovie_update
                    </a>
                    <a href="https://t.me/fourmoviesearch_bot" target="_blank" rel="noopener noreferrer" data-allow-external="true" style={{ color: '#38bdf8', fontWeight: '600', textDecoration: 'underline' }}>
                      @fourmoviesearch_bot
                    </a>
                  </p>
                  <p style={{ marginTop: '12px' }}>
                    Join our Discord community for instant updates, movie requests, and broken link reports:
                  </p>
                  <p style={{ marginTop: '8px' }}>
                    <a href="https://discord.gg/Q8VuMF5xKk" target="_blank" rel="noopener noreferrer" style={{ color: '#5865F2', fontWeight: '600', textDecoration: 'underline' }}>
                      discord.gg/Q8VuMF5xKk
                    </a>
                  </p>
                  <p style={{ marginTop: '12px' }}>
                    For email inquiries:
                  </p>
                  <p style={{ marginTop: '8px' }}>
                    <a href="mailto:4movie567890@gmail.com" style={{ color: '#ff4d5a', fontWeight: '600', textDecoration: 'underline' }}>
                      4movie567890@gmail.com
                    </a>
                  </p>
                </div>
              )}
              {modal === 'terms' && (
                <p>
                  4movie.in is a non-commercial web directory and search indexing platform. By using this service, you acknowledge that 4movie does not host, upload, or encode any video media files on its servers. All streams are embedded from publicly accessible third-party providers.
                </p>
              )}
              {modal === 'privacy' && (
                <p>
                  We are committed to user privacy. 4movie does not require account creation, does not track personal browsing habits, and does not store personal data. Your watchlist, saved settings, and history remain strictly on your own device in client-side storage.
                </p>
              )}
              {modal === 'dmca' && (
                <div>
                  <p>
                    4movie.in operates in compliance with standard digital copyright guidelines. We act as an index of content hosted on third-party video sharing servers.
                  </p>
                  <p style={{ marginTop: '10px' }}>
                    If you are a copyright owner and wish to request the removal of indexed links, please email <strong>4movie567890@gmail.com</strong> with the relevant title information.
                  </p>
                </div>
              )}
              {modal === 'domains' && (
                <div>
                  <p>Always make sure you are accessing the verified, official mirrors of 4Movie:</p>
                  <ul style={{ marginTop: '10px', paddingLeft: '20px', lineHeight: '1.8' }}>
                    <li><strong>https://4movie.sbs</strong> (Official Domain)</li>
                    <li><strong>https://4movie.in</strong> (Mirror Domain)</li>
                    <li><strong>https://www.4movie.in</strong> (Secondary Mirror)</li>
                    <li><strong>https://streak-app.pages.dev</strong> (Cloudflare Direct Mirror)</li>
                    <li><strong><a href="https://t.me/fourmovie_update" target="_blank" rel="noopener noreferrer" data-allow-external="true" style={{ color: '#38bdf8' }}>t.me/fourmovie_update</a></strong> (Telegram Channel for Domain & Drop Alerts)</li>
                  </ul>
                  <p style={{ marginTop: '10px', color: '#9ca3af', fontSize: '0.85rem' }}>
                    Beware of unofficial clones or phishing mirrors asking for credentials or payments.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </footer>
  )
}
