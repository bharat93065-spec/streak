'use client'
import React from 'react'
import './Legal.css'
import Header from '../Components/Header'
import Footer from '../Components/Footer'

export default function DMCA() {
  return (
    <>
      <Header />
      <main className="legalContainer">
        <header className="legalHeader">
          <span className="legalBadge">Copyright Compliance</span>
          <h1 className="legalTitle">DMCA & Copyright Notice</h1>
          <div className="legalMeta">
            <span>Last Updated: October 31, 2026</span>
            <span>•</span>
            <span>17 U.S.C. § 512 Compliant</span>
          </div>
        </header>

        <div className="legalCallout">
          <strong>Digital Millennium Copyright Act Notice:</strong> 4Movie is an online information location tool and search aggregator. 4Movie does <strong>not</strong> host, upload, store, or stream any copyrighted video files on its servers. All streams are embedded from publicly accessible third-party providers.
        </div>

        <section className="legalSection">
          <h2>1. Safe Harbor and Service Provider Status</h2>
          <p>
            <strong>4Movie</strong> (4movie.sbs) respects the intellectual property rights of others and adheres strictly to the safe harbor provisions of the Digital Millennium Copyright Act (17 U.S.C. § 512), the European Union E-Commerce Directive (2000/31/EC), and equivalent international copyright legislation.
          </p>
          <p>
            Under 17 U.S.C. § 512(d), 4Movie qualifies as a provider of information location tools by referring or linking users to an online location containing material. 4Movie does not maintain servers that host, broadcast, or transmit video or audio files.
          </p>
        </section>

        <section className="legalSection">
          <h2>2. How Content is Indexed</h2>
          <p>
            The media metadata (posters, synopses, cast information, and release years) showcased on 4Movie is retrieved from public APIs including The Movie Database (TMDB). Video stream links and player embeds are aggregated automatically from external third-party hosts.
          </p>
          <p>
            Because we do not control or host these third-party files, removing a link from 4Movie removes it from our search index, but does not take down the underlying media file from the internet host.
          </p>
        </section>

        <section className="legalSection">
          <h2>3. Requirements for Filing a DMCA Notice</h2>
          <p>
            If you are a copyright owner or authorized legal agent representing an intellectual property holder and believe that indexed links on 4Movie infringe upon your copyright, please submit a formal written notice containing the following mandatory statutory elements:
          </p>
          <ul>
            <li>
              <strong>Physical or Electronic Signature:</strong> An authorized physical or electronic signature of the copyright owner or person authorized to act on their behalf.
            </li>
            <li>
              <strong>Identification of Copyrighted Work:</strong> Clear identification of the copyrighted work claimed to have been infringed, including title, registration number (if applicable), and URL to the official work.
            </li>
            <li>
              <strong>Exact Material Location:</strong> The specific URL(s) on 4movie.sbs where the disputed link or reference is located (e.g. <code>https://4movie.sbs/movie/12345</code>). Broad or vague domain-wide claims without specific URLs cannot be processed.
            </li>
            <li>
              <strong>Complainant Contact Information:</strong> Your full legal name, physical address, telephone number, and official corporate or personal email address.
            </li>
            <li>
              <strong>Good Faith Statement:</strong> A statement that: <em>&quot;I have a good faith belief that use of the material in the manner complained of is not authorized by the copyright owner, its agent, or the law.&quot;</em>
            </li>
            <li>
              <strong>Penalty of Perjury Statement:</strong> A statement made under penalty of perjury that: <em>&quot;The information in this notification is accurate, and I am the copyright owner or authorized to act on behalf of the owner of an exclusive right that is allegedly infringed.&quot;</em>
            </li>
          </ul>
        </section>

        <section className="legalSection">
          <h2>4. Designated Copyright Agent</h2>
          <p>
            All DMCA takedown requests must be sent directly via email to our designated copyright agent:
          </p>

          <div className="legalContactCard">
            <h3>Designated Copyright Agent</h3>
            <p>
              Email notifications to our designated compliance address for prompt resolution:
            </p>
            <p style={{ color: '#ffffff', fontSize: '1rem', fontWeight: 700, margin: '8px 0 16px' }}>
              dmca@4movie.in <span style={{ color: '#94a3b8', fontWeight: 400 }}>(secondary: 4movie567890@gmail.com)</span>
            </p>
            <a href="mailto:dmca@4movie.in?subject=DMCA%20Takedown%20Notice" className="legalContactBtn">
              Submit DMCA Notice (dmca@4movie.in)
            </a>
          </div>
          <p style={{ marginTop: '16px', color: '#94a3b8', fontSize: '0.9rem' }}>
            <em>Response Time: Properly formatted statutory notices are processed within 24 to 48 business hours, and matching index entries are expeditiously disabled or removed from our search index.</em>
          </p>
        </section>

        <section className="legalSection">
          <h2>5. Counter-Notification Procedure</h2>
          <p>
            If material you submitted or referenced has been removed or disabled as a result of a mistake or misidentification, you may submit a counter-notification pursuant to 17 U.S.C. § 512(g)(3). A valid counter-notification must include your signature, identification of the removed material, a statement under penalty of perjury of good faith mistake, and your consent to legal jurisdiction.
          </p>
        </section>

        <section className="legalSection">
          <h2>6. Direct Removal from Host Servers</h2>
          <p>
            Because 4Movie is purely an indexing service, removing an index entry from our website does not remove the file from the remote hosting server. For permanent removal from the web, we strongly advise copyright owners to direct complaints to the host server or network provider where the media file is physically stored.
          </p>
        </section>
      </main>
      <Footer showCaughtUp={false} />
    </>
  )
}
