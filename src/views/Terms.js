'use client'
import React from 'react'
import Link from 'next/link'
import Header from '../Components/Header'
import Footer from '../Components/Footer'

export default function Terms() {
  return (
    <>
      <Header />
      <main className="legalContainer">
        <header className="legalHeader">
          <span className="legalBadge">Legal Agreement</span>
          <h1 className="legalTitle">Terms of Service</h1>
          <div className="legalMeta">
            <span>Last Updated: October 31, 2026</span>
            <span>•</span>
            <span>Effective Immediately</span>
          </div>
        </header>

        <div className="legalCallout">
          <strong>Important Notice:</strong> 4Movie is a non-commercial web directory and media search aggregator. 4Movie does <strong>not</strong> host, upload, store, encode, or distribute any media files or video streams on its own servers. All streams are embedded from publicly accessible third-party providers.
        </div>

        <section className="legalSection">
          <h2>1. Acceptance of Terms</h2>
          <p>
            By accessing or using <strong>4Movie</strong> (accessible via 4movie.in and its subdomains), you acknowledge that you have read, understood, and agreed to be bound by these Terms of Service (&quot;Terms&quot;), along with our <Link href="/privacy" style={{ color: '#ff4d5a', textDecoration: 'underline' }}>Privacy Policy</Link> and <Link href="/dmca" style={{ color: '#ff4d5a', textDecoration: 'underline' }}>DMCA Notice</Link>.
          </p>
          <p>
            If you do not agree with any part of these Terms, you must immediately discontinue your use of the service.
          </p>
        </section>

        <section className="legalSection">
          <h2>2. Nature of the Service</h2>
          <p>
            4Movie functions solely as an indexing platform and interface aggregator designed to organize publicly available multimedia metadata and links. The service provides search querying capabilities for title metadata (synopses, release years, cast listings, and posters) powered by open metadata databases including The Movie Database (TMDB).
          </p>
          <p>
            4Movie operates strictly as a conduit. We do not exercise editorial control over, nor do we host or manage, the external media servers that provide video streams.
          </p>
        </section>

        <section className="legalSection">
          <h2>3. Non-Hosting & Third-Party Streaming Disclaimer</h2>
          <p>
            You explicitly acknowledge and agree that:
          </p>
          <ul>
            <li>None of the video content accessible through 4Movie is hosted, uploaded, or transmitted by 4Movie servers or infrastructure.</li>
            <li>All streaming sources (including direct HLS proxies and embed mirrors) originate from independent third-party hosts over which 4Movie has no ownership, affiliation, or control.</li>
            <li>4Movie does not claim ownership of any copyrights, trademarks, or intellectual property associated with films, series, or video media indexed on this platform.</li>
          </ul>
        </section>

        <section className="legalSection">
          <h2>4. User Conduct and Responsibilities</h2>
          <p>
            By accessing this platform, you agree to:
          </p>
          <ul>
            <li>Use the service solely for lawful, personal, and non-commercial informational purposes.</li>
            <li>Comply with all domestic and international intellectual property laws applicable in your jurisdiction.</li>
            <li>Refrain from attempting to decompile, reverse-engineer, exploit, or conduct denial-of-service attacks against 4Movie infrastructure.</li>
            <li>Refrain from utilizing automated scrapers, bots, or harvesting mechanisms that impose an unreasonable load on our caching proxies.</li>
          </ul>
        </section>

        <section className="legalSection">
          <h2>5. Intellectual Property & Trademarks</h2>
          <p>
            All title names, images, posters, character names, and trademarks displayed on 4Movie are the sole property of their respective copyright and trademark owners. The display of metadata is conducted under standard fair dealing and indexation practices for identifying artistic works.
          </p>
          <p>
            If you are a copyright holder and believe indexed links reference infringing material, please consult our <Link href="/dmca" style={{ color: '#ff4d5a', textDecoration: 'underline' }}>DMCA Notice</Link> for swift resolution.
          </p>
        </section>

        <section className="legalSection">
          <h2>6. Third-Party Embeds and External Ads</h2>
          <p>
            Certain third-party embed mirrors (e.g. Avalon, Excalibur, Apollo, Olympius, Valhalla, Titan) may independently serve external advertisements, popups, or cookies. 4Movie provides built-in ad suppression toggles, but does not endorse, control, or accept liability for any content, products, or services promoted by external third-party advertisers.
          </p>
        </section>

        <section className="legalSection">
          <h2>7. Disclaimer of Warranties</h2>
          <p>
            THE SERVICE IS PROVIDED ON AN &quot;AS IS&quot; AND &quot;AS AVAILABLE&quot; BASIS WITHOUT WARRANTIES OF ANY KIND, WHETHER EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO IMPLIED WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, OR NON-INFRINGEMENT.
          </p>
          <p>
            4Movie makes no warranty that stream availability will be uninterrupted, error-free, continuous, or that third-party video hosts will maintain uptime.
          </p>
        </section>

        <section className="legalSection">
          <h2>8. Limitation of Liability</h2>
          <p>
            IN NO EVENT SHALL 4MOVIE, ITS OPERATORS, CONTRIBUTORS, OR AFFILIATES BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES ARISING OUT OF YOUR USE OF OR INABILITY TO USE THE SERVICE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGES.
          </p>
        </section>

        <section className="legalSection">
          <h2>9. Modifications to Terms</h2>
          <p>
            We reserve the right to revise or replace these Terms at any time. Updated terms take effect immediately upon posting to this URL. Continued use of 4Movie following any updates constitutes acceptance of the amended terms.
          </p>
        </section>

        <div className="legalContactCard">
          <h3>Questions Regarding These Terms?</h3>
          <p>
            If you have questions, inquiries, or legal communications regarding these Terms of Service, please reach out directly:
          </p>
          <a href="mailto:4movie567890@gmail.com" className="legalContactBtn">
            Contact Support & Legal (4movie567890@gmail.com)
          </a>
        </div>
      </main>
      <Footer showCaughtUp={false} />
    </>
  )
}
