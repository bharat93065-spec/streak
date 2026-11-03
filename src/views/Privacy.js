'use client'
import React from 'react'
import Link from 'next/link'
import Header from '../Components/Header'
import Footer from '../Components/Footer'

export default function Privacy() {
  return (
    <>
      <Header />
      <main className="legalContainer">
        <header className="legalHeader">
          <span className="legalBadge">Data & Privacy</span>
          <h1 className="legalTitle">Privacy Policy</h1>
          <div className="legalMeta">
            <span>Last Updated: October 31, 2026</span>
            <span>•</span>
            <span>Privacy-By-Design</span>
          </div>
        </header>

        <div className="legalCallout">
          <strong>Privacy-First Guarantee:</strong> 4Movie does not require registration, does not collect personal identities, and does not sell or harvest user data. Your watchlist, streaming progress, and playback preferences are stored exclusively on your own device in client-side storage.
        </div>

        <section className="legalSection">
          <h2>1. Our Privacy Philosophy</h2>
          <p>
            At <strong>4Movie</strong> (4movie.in), your privacy is fundamental. Unlike traditional streaming portals that mandate account creation, credit cards, or persistent identity trackers, 4Movie is engineered as a stateless, privacy-preserving media discovery directory.
          </p>
          <p>
            You can browse, search, and watch without ever providing an email address, phone number, password, or real name.
          </p>
        </section>

        <section className="legalSection">
          <h2>2. Information We Do NOT Collect</h2>
          <p>
            We adhere strictly to data minimization principles:
          </p>
          <ul>
            <li><strong>No User Accounts:</strong> We do not operate user registration databases.</li>
            <li><strong>No Payment Details:</strong> The service is completely free; we do not request or process credit cards, bank accounts, or crypto wallets.</li>
            <li><strong>No Browsing Profiles:</strong> We do not track or compile personal viewing dossiers across the internet.</li>
            <li><strong>No Tracking Beacons or Invasive Ad Trackers:</strong> We do not inject behavioral surveillance scripts like Facebook Pixel or cross-site tracking pixels.</li>
          </ul>
        </section>

        <section className="legalSection">
          <h2>3. Client-Side Browser Storage (Local Storage)</h2>
          <p>
            To deliver modern media streaming capabilities (such as resume-watching and custom servers), 4Movie utilizes your browser&apos;s standard HTML5 <code>localStorage</code>. This data never leaves your device:
          </p>
          <ul>
            <li><strong>Watchlist (&quot;My List&quot;):</strong> Stores titles you bookmark for future viewing.</li>
            <li><strong>Continue Watching:</strong> Saves playback timestamps so you can resume movies and episodes where you left off.</li>
            <li><strong>Playback Preferences:</strong> Remembers your preferred default server (e.g. Earth, Moon, Mars), preferred audio language (e.g. English, Hindi), and auto-skip preferences.</li>
            <li><strong>Ad Suppression State:</strong> Stores whether you have enabled the built-in ad blocker toggle.</li>
            <li><strong>Local Source Telemetry:</strong> Stores client-measured latency and mirror success rates to automatically select the fastest, most reliable streaming mirror for your device.</li>
          </ul>
          <p>
            You retain 100% control over this data. You can inspect or erase it at any moment in your browser settings or via the <strong>Settings</strong> page on 4Movie.
          </p>
        </section>

        <section className="legalSection">
          <h2>4. Third-Party Embeds and Cookies</h2>
          <p>
            When playing media via embed mirrors (e.g. Avalon, Excalibur, Apollo, Olympius, Valhalla, Titan), video playback occurs inside a sandboxed <code>&lt;iframe&gt;</code> element hosted by third-party services.
          </p>
          <p>
            These external hosts may independently place their own cookies, utilize web beacons, or deliver advertising networks according to their respective privacy policies. 4Movie employs built-in anti-popunder defenses and click-interception barriers when ads are toggled off, but we encourage users to review third-party policies when interacting with external embed frames.
          </p>
        </section>

        <section className="legalSection">
          <h2>5. Edge Caching and Anonymous Network Logs</h2>
          <p>
            To defend against DDoS attacks, automated abuse, and brute-force scraping, incoming HTTP requests pass through Cloudflare Edge security proxies.
          </p>
          <p>
            Temporary server memory maintains short-lived rate-limiting counters (e.g. 30 requests/minute per IP) to prevent server exhaustion. These temporary counters automatically expire and reset after 60 seconds and are never tied to user identities.
          </p>
        </section>

        <section className="legalSection">
          <h2>6. Children&apos;s Online Privacy</h2>
          <p>
            4Movie does not knowingly solicit or collect information from children under the age of 13. The service contains filters to exclude adult content from metadata searches by default.
          </p>
        </section>

        <section className="legalSection">
          <h2>7. Updates to this Policy</h2>
          <p>
            We may occasionally update this Privacy Policy to reflect technical optimizations or regulatory changes. Any modifications will be posted directly to this URL with a revised &quot;Last Updated&quot; date.
          </p>
        </section>

        <div className="legalContactCard">
          <h3>Privacy Inquiries</h3>
          <p>
            If you have questions, feedback, or inquiries regarding your data privacy while using 4Movie, please contact our team:
          </p>
          <a href="mailto:privacy@4movie.in" className="legalContactBtn">
            Email Privacy Team (privacy@4movie.in)
          </a>
        </div>
      </main>
      <Footer showCaughtUp={false} />
    </>
  )
}
