'use client'
import React, { useState } from 'react'

export default function Footer({ style, showCaughtUp = true }) {
  const [modal, setModal] = useState(null)

  return (
    <footer className="SiteFooter" style={style}>
      {showCaughtUp && (
        <div className="footerCaughtUp">
          <span>YOU&apos;RE ALL CAUGHT UP</span>
        </div>
      )}

      <div className="footerDivider" />

      <div className="footerContent">
        <div className="footerBrand">
          <span className="footerBrandNum">4</span>
          <span className="footerBrandWord">MOVIES</span>
        </div>

        <p className="footerDisclaimer">
          4Movies does not host, store, or distribute any media files. All content is sourced from third-party providers.
        </p>

        <a href="mailto:hashkeyalpha@proton.me" className="footerEmail">
          hashkeyalpha@proton.me
        </a>

        <div className="footerLinks">
          <button type="button" onClick={() => setModal('terms')}>TERMS</button>
          <button type="button" onClick={() => setModal('privacy')}>PRIVACY</button>
          <button type="button" onClick={() => setModal('dmca')}>DMCA</button>
        </div>

        <div className="footerBadge">
          <span className="footerPill">Freeform</span>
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
