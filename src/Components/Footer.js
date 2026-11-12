'use client'
import React, { useState } from 'react'
import Link from 'next/link'
import BrandLogo from './BrandLogo'

export default function Footer({ style, showCaughtUp = true }) {
  const [modal, setModal] = useState(null)

  const scrollToTop = () => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  return (
    <footer className="SiteFooter" style={style}>
      {showCaughtUp && (
        <div className="footerCaughtUp">
          <div className="footerCaughtUpTrack">
            <span className="footerCaughtUpLine" />
            <div className="footerCaughtUpBadge">
              <svg
                className="footerCaughtUpCheck"
                viewBox="0 0 24 24"
                width="13"
                height="13"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <span>YOU&apos;RE ALL CAUGHT UP</span>
            </div>
            <span className="footerCaughtUpLine" />
          </div>
        </div>
      )}

      <div className="footerInner">
        <div className="footerBrandSection">
          <Link href="/" className="footerBrandLink" aria-label="4Movie Home">
            <BrandLogo className="footerBrandLogo" />
          </Link>
          <p className="footerTagline">Stream unlimited movies &amp; TV series free in HD</p>
        </div>

        <nav className="footerNav" aria-label="Footer Navigation">
          <div className="footerNavRow">
            <Link href="/" className="footerNavLink">Home</Link>
            <span className="footerNavDot" aria-hidden="true">•</span>
            <Link href="/movie" className="footerNavLink">Movies</Link>
            <span className="footerNavDot" aria-hidden="true">•</span>
            <Link href="/tv" className="footerNavLink">TV Shows</Link>
            <span className="footerNavDot" aria-hidden="true">•</span>
            <Link href="/discover" className="footerNavLink">Discover</Link>
            <span className="footerNavDot" aria-hidden="true">•</span>
            <Link href="/list" className="footerNavLink">My List</Link>
            <span className="footerNavDot" aria-hidden="true">•</span>
            <Link href="/search" className="footerNavLink">Search</Link>
          </div>
          <div className="footerLegalRow">
            <Link href="/terms" className="footerLegalLink">Terms of Service</Link>
            <span className="footerNavDot" aria-hidden="true">•</span>
            <Link href="/privacy" className="footerLegalLink">Privacy Policy</Link>
            <span className="footerNavDot" aria-hidden="true">•</span>
            <Link href="/dmca" className="footerLegalLink">DMCA Notice</Link>
          </div>
        </nav>

        <div className="footerDisclaimerBox">
          <p className="footerDisclaimer">
            4Movie does not host, store, or distribute any media files. All streams are aggregated from independent third-party sources.
          </p>
        </div>

        <div className="footerBottom">
          <span className="footerCopyright">© {new Date().getFullYear()} 4Movie. All rights reserved.</span>
          <button
            type="button"
            onClick={scrollToTop}
            className="footerBackToTop"
            aria-label="Scroll back to top"
          >
            <span>Back to top</span>
            <svg
              viewBox="0 0 24 24"
              width="13"
              height="13"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="18 15 12 9 6 15" />
            </svg>
          </button>
        </div>
      </div>

      {modal && (
        <div className="footerModalOverlay" onClick={() => setModal(null)} role="dialog" aria-modal="true">
          <div className="footerModal" onClick={(e) => e.stopPropagation()}>
            <div className="footerModalHead">
              <h3>
                {modal === 'terms' && 'Terms of Service'}
                {modal === 'privacy' && 'Privacy Policy'}
                {modal === 'dmca' && 'DMCA & Copyright Notice'}
              </h3>
              <button type="button" className="footerModalClose" onClick={() => setModal(null)} aria-label="Close">
                ✕
              </button>
            </div>
            <div className="footerModalBody">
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
                    If you are a copyright owner and wish to request the removal of indexed links, please email <strong>contact@4movie.in</strong> with the relevant title information.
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
