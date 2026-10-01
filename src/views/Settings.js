'use client'
import Link from 'next/link'
import Icon from '../Components/Icon'
import { useRouter } from 'next/navigation'
import Loading from '../Components/Loading'
import Header from '../Components/Header'
import Footer from '../Components/Footer'
import ModulesSettings from '../Components/ModulesSettings'

export default function Settings() {
  const router = useRouter()

  function clearLibrary() {
    if (!window.confirm('Remove every title from My List?')) return
    localStorage.setItem('library', JSON.stringify([]))
  }

  return (
    <>
      <Loading />
      <main className="settingsPage">
      <Header />
        <div style={{ padding: '12px var(--gutter) 0' }}>
          <button type="button" className="titleBarBtn" onClick={() => router.back()} aria-label="Back">
            <Icon name="chevron-left" />
          </button>
        </div>
        <header className="settingsIdentity">
          <img src="/icon.png" alt="" />
          <div>
            <h1>Settings</h1>
            <p>Streak</p>
          </div>
        </header>

        <ModulesSettings />
        <p className="settingsLead">
          <Link href="/modules">How to write a module →</Link>
        </p>

        <section className="settingsBlock">
          <h2>Library</h2>
          <button type="button" className="settingsDanger" onClick={clearLibrary}>
            Clear My List
          </button>
        </section>

        <section className="settingsBlock">
          <h2>Credits</h2>
          <a href="https://www.themoviedb.org/" target="_blank" rel="noreferrer">
            TMDB — titles, posters, trending
          </a>
          <a href="https://artplayer.org/document/en" target="_blank" rel="noreferrer">
            ArtPlayer — HLS playback
          </a>
          <a href="https://sub.wyzie.io/" target="_blank" rel="noreferrer">
            Wyzie — Community Subs
          </a>
          <a href="https://www.opensubtitles.org/" target="_blank" rel="noreferrer">
            OpenSubtitles — Community Subs
          </a>
          <p className="settingsLegal">
            Streak does not host, store, or serve video or subtitle files. This app is for
            educational use. Modules only return links to third-party servers. Copyright claims
            go to those hosts. See <a href="/modules">the modules page</a> for the full notice.
          </p>
        </section>
      </main>
      <Footer />
    </>
  )
}
