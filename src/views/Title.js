'use client'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useParams, useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import MovieCard from '../Components/MovieCard'
import Icon from '../Components/Icon'
import Footer from '../Components/Footer'
import { Toaster, toast } from 'react-hot-toast'
import PlayerErrorBoundary from '../Components/PlayerErrorBoundary'

const WatchPlayer = dynamic(() => import('../Components/WatchPlayer'), { ssr: false })
const PersonModal = dynamic(() => import('../Components/PersonModal'), { ssr: false })
const ShareModal = dynamic(() => import('../Components/ShareModal'), { ssr: false })
import TheaterShell from '../Components/TheaterShell'
import BrandLogo from '../Components/BrandLogo'
import { setAmbientBackdrop } from '../Components/AmbientBackdrop'

const API = '/api/tmdb'
const IMG = 'https://image.tmdb.org/t/p/w500'
const STILL = 'https://image.tmdb.org/t/p/w300'
const ORIGINAL = 'https://image.tmdb.org/t/p/original'
const WIDE = 'https://image.tmdb.org/t/p/w1280'
const PROFILE_SM = 'https://image.tmdb.org/t/p/w185'

function posters(results) {
  return (results || [])
    .filter((r) => r.poster_path && !r.adult)
    .map((r) => ({
      img: r.poster_path,
      id: r.id,
      title: r.title || r.name || '',
      releaseDate: r.release_date || r.first_air_date || '',
    }))
}

export default function Title({ kind, id: propId, initialData = null }) {
  const isTv = kind === 'tv'
  const params = useParams()
  const rawId = propId || params?.id
  const id = rawId ? String(rawId).replace(/[^0-9]/g, '') : ''
  const router = useRouter()
  const hasInitial = Boolean(
    initialData?.info?.id &&
    String(initialData.info.id) === String(id) &&
    initialData.kind === kind
  )
  const [info, setInfo] = useState(() => (hasInitial ? initialData.info : null))
  const [recom, setRecom] = useState(() => (hasInitial ? initialData.recom || [] : []))
  const [similar, setSimilar] = useState(() => (hasInitial ? initialData.similar || [] : []))
  const [cast, setCast] = useState(() => (hasInitial ? initialData.cast || [] : []))
  const [season, setSeason] = useState(1)
  const [episodes, setEpisodes] = useState(() => (hasInitial ? initialData.episodes || [] : []))
  const [player, setPlayer] = useState(null)
  const [playerControls, setPlayerControls] = useState(null)
  const [fullWindow, setFullWindow] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const [logo, setLogo] = useState(() => (hasInitial ? initialData.logo || null : null))
  const [selectedPersonId, setSelectedPersonId] = useState(null)
  const [shareOpen, setShareOpen] = useState(false)
  const ssrHydratedKey = useRef(hasInitial ? `${kind}:${id}` : '')
  const ssrEpisodesSeason1 = useRef(hasInitial && isTv && (initialData.episodes?.length || 0) > 0)

  const path = `/${kind}/${id}`

  const handlePlayDirect = (s = 1, e = 1) => {
    setPlayer({ s: s || 1, e: e || 1, t: Date.now() })
  }

  const nudge = (dir) => (e) => {
    const sec = e.currentTarget.closest('section')
    const row = sec?.querySelector('.trendingScroll')
    if (row) row.scrollBy({ left: dir * Math.max(280, row.clientWidth * 0.8), behavior: 'smooth' })
  }

  useEffect(() => {
    const lib = JSON.parse(localStorage.getItem('library') || '[]')
    setSaved(lib.includes(path))
  }, [path])

  useEffect(() => {
    const bg = info?.backdrop_path || info?.poster_path
    if (bg) setAmbientBackdrop(bg)
  }, [info?.backdrop_path, info?.poster_path])

  // Deep-link autoplay: hero Play & Continue Watching land here with ?play=1 (and optional ?s= & ?e=) —
  // open the player immediately on that exact episode, then drop the param so refresh/back behave.
  useEffect(() => {
    try {
      const qs = new URLSearchParams(window.location.search)
      if (qs.get('play') === '1') {
        const s = Number(qs.get('s')) || 1
        const e = Number(qs.get('e')) || 1
        if (isTv && s > 0) setSeason(s)
        handlePlayDirect(s, e)
        const url = new URL(window.location.href)
        url.searchParams.delete('play')
        window.history.replaceState(null, '', url.pathname + url.search + url.hash)
      }
    } catch {
      /* ignore */
    }
  }, [])

  // Global key listener for search on title page
  useEffect(() => {
    const handleKeyDown = (e) => {
      const isInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        router.push('/search')
      } else if (e.key === '/' && !isInput) {
        e.preventDefault()
        router.push('/search')
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [router])

  useEffect(() => {
    const key = `${kind}:${id}`
    if (
      initialData?.info?.id &&
      String(initialData.info.id) === String(id) &&
      initialData.kind === kind
    ) {
      if (ssrHydratedKey.current !== key) {
        ssrHydratedKey.current = key
        ssrEpisodesSeason1.current = isTv && (initialData.episodes?.length || 0) > 0
        setError('')
        setInfo(initialData.info)
        setRecom(initialData.recom || [])
        setSimilar(initialData.similar || [])
        setCast(initialData.cast || [])
        setSeason(1)
        setEpisodes(initialData.episodes || [])
        setLogo(initialData.logo || null)
      }
      return
    }

    let cancelled = false
    ssrHydratedKey.current = ''
    ssrEpisodesSeason1.current = false
    async function load() {
      setError('')
      setInfo(null)
      setLogo(null)
      setSeason(1)
      setCast([])
      try {
        const [main, rec, sim, cred] = await Promise.all([
          fetch(`${API}/${kind}/${id}`),
          fetch(`${API}/${kind}/${id}/recommendations`),
          fetch(`${API}/${kind}/${id}/similar`),
          fetch(`${API}/${kind}/${id}/credits`),
        ])
        const data = await main.json()
        if (cancelled) return
        if (!main.ok || data.status_code || data.error || !data.id) {
          throw new Error(data.status_message || data.error || 'Failed to fetch title')
        }
        setInfo(data)
        document.title = `${data.title || data.name} | 4movie`
        const recData = await rec.json()
        const simData = await sim.json()
        const credData = await cred.json()
        if (cancelled) return
        setRecom(posters(recData.results))
        setSimilar(posters(simData.results))
        setCast((credData.cast || []).filter((c) => c.profile_path).slice(0, 16))

        fetch(`${API}/${kind}/${id}/images?include_image_language=en,null`)
          .then((r) => r.json())
          .then((img) => {
            if (cancelled) return
            const logos = img.logos || []
            const best = logos.find((l) => l.iso_639_1 === 'en') || logos[0]
            if (best) setLogo(best.file_path)
          })
          .catch(() => {})
      } catch {
        if (!cancelled) setError('Could not load this title.')
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [kind, id, isTv, initialData])

  useEffect(() => {
    if (!isTv || !info) return
    if (season === 1 && ssrEpisodesSeason1.current && initialData?.episodes?.length) {
      setEpisodes(initialData.episodes)
      return
    }
    let cancelled = false
    fetch(`${API}/tv/${id}/season/${season}`)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return
        setEpisodes(
          (data.episodes || []).map((ep) => ({
            n: ep.episode_number,
            title: ep.name,
            runtime: ep.runtime,
            vote: ep.vote_average,
            still: ep.still_path,
          }))
        )
      })
      .catch(() => {
        if (!cancelled) setEpisodes([])
      })
    return () => {
      cancelled = true
    }
  }, [isTv, id, season, info])

  function toggleLibrary() {
    const lib = JSON.parse(localStorage.getItem('library') || '[]')
    if (lib.includes(path)) {
      const next = lib.filter((x) => x !== path)
      localStorage.setItem('library', JSON.stringify(next))
      setSaved(false)
      toast('Removed from My List', { icon: '🗑️', position: 'bottom-center' })
    } else {
      localStorage.setItem('library', JSON.stringify([...lib, path]))
      setSaved(true)
      toast.success('Added to My List', { position: 'bottom-center' })
    }
  }

  const handleBack = () => {
    if (typeof window === 'undefined') {
      router.push('/')
      return
    }
    let sameOriginRef = false
    try {
      sameOriginRef = Boolean(document.referrer && new URL(document.referrer).origin === window.location.origin)
    } catch {}
    if ((window.__4movieCanGoBack || sameOriginRef) && window.history.length > 1) {
      router.back()
    } else {
      router.push('/')
    }
  }

  const bar = (
    <div className="titleBar">
      <button type="button" className="titleBarBtn" onClick={handleBack} aria-label="Back">
        <Icon name="chevron-left" />
      </button>
      <Link href="/" className="titleBarBrand" aria-label="4movie.sbs Home">
        <BrandLogo />
      </Link>
      <Link
        href="/search"
        className="titleBarBtn"
        aria-label="Search"
        title="Search"
      >
        <Icon name="search" />
      </Link>
    </div>
  )

  if (error) {
    return (
      <>
        {bar}
        <div className="titleErrorCard">
          <div className="titleErrorIcon">
            <Icon name="film" />
          </div>
          <h2>Unable to Load Title</h2>
          <p>{error || 'We had trouble connecting to the movie database. Please try again or browse other titles.'}</p>
          <div className="titleErrorActions">
            <button
              type="button"
              className="titleErrorBtn is-primary"
              onClick={() => {
                setError('')
                if (typeof window !== 'undefined') {
                  window.location.reload()
                }
              }}
            >
              Retry Connection
            </button>
            <Link href="/" className="titleErrorBtn is-secondary">
              Back to Home
            </Link>
          </div>
        </div>
        <Footer />
      </>
    )
  }

  const title = info?.title || info?.name || ''
  const year = String(info?.release_date || info?.first_air_date || '').slice(0, 4)
  const lang = info?.spoken_languages?.[0]?.english_name
  const vote = info?.vote_average != null ? String(info.vote_average).slice(0, 3) : ''
  const poster = info?.poster_path ? `${IMG}${info.poster_path}` : ''
  const backdrop = info?.backdrop_path ? `${WIDE}${info.backdrop_path}` : poster
  const logoSrc = logo ? `${ORIGINAL}${logo}` : ''
  const seasons = info?.number_of_seasons || 0
  const runtimeLabel = info?.runtime
    ? info.runtime >= 60
      ? `${Math.floor(info.runtime / 60)}h ${info.runtime % 60}m`
      : `${info.runtime}m`
    : ''
  const genresLabel = info?.genres?.length ? info.genres.slice(0, 3).map((g) => g.name).join(' · ') : ''

  function nextEpisode(s, e) {
    if (!isTv || !info) return null
    const list = (info.seasons || []).filter((x) => x.season_number > 0)
    const cur = list.find((x) => x.season_number === s)
    const count = cur?.episode_count || episodes.length
    if (e < count) return { s, e: e + 1 }
    const nxt = list.find((x) => x.season_number === s + 1)
    if (nxt?.episode_count) return { s: s + 1, e: 1 }
    if (!cur && e < episodes.length) return { s, e: e + 1 }
    return null
  }

  return (
    <>
      <Toaster />
      <main className="titlePage" aria-hidden={Boolean(player)} inert={player ? '' : undefined}>
        {bar}
        {info && (
          <section className="titleHero">
            {backdrop && <div className="titleHeroMedia" style={{ backgroundImage: `url(${backdrop})` }} aria-hidden="true" />}
            <div className="titleHeroScrim" />
            <div className="titleHeroScrimSide" />
            <div className="titleHeroScrimBottom" />

            <div className="titleHeroCopy">
              {logoSrc ? (
                <>
                  <h1 className="srOnly">Watch {title}{year ? ` (${year})` : ''} Free Online on 4movie</h1>
                  <img className="titleHeroLogo" src={logoSrc} alt={title} />
                </>
              ) : (
                <h1 className="titleHeroTitleFallback">{title}</h1>
              )}

              {info?.status && isTv && <p className="titleKicker">{info.status}</p>}
              {info?.tagline && <p className="titleTagline">{info.tagline}</p>}

              <div className="titleFacts">
                {vote && (
                  <span className="titleFactsScore">
                    <Icon name="star" className="ic-star" /> {vote}
                  </span>
                )}
                {year && <span>{year}</span>}
                {runtimeLabel && (
                  <>
                    <span className="titleFactDot" aria-hidden="true">·</span>
                    <span>{runtimeLabel}</span>
                  </>
                )}
                {isTv && seasons ? (
                  <>
                    <span className="titleFactDot" aria-hidden="true">·</span>
                    <span>{seasons} season{seasons > 1 ? 's' : ''}</span>
                  </>
                ) : null}
                {genresLabel && (
                  <>
                    <span className="titleFactDot" aria-hidden="true">·</span>
                    <span>{genresLabel}</span>
                  </>
                )}
                {lang && (
                  <>
                    <span className="titleFactDot" aria-hidden="true">·</span>
                    <span>{lang}</span>
                  </>
                )}
                <span className="titleSpecBadges">
                  <span className="titleSpecBadge">4K</span>
                  <span className="titleSpecBadge">CC</span>
                </span>
              </div>

              {info?.overview && <p className="titleOverview">{info.overview}</p>}

              <div className="titleActs">
                {isTv ? (
                  <button
                    type="button"
                    className="titlePlay"
                    onClick={() => handlePlayDirect(season || 1, 1)}
                  >
                    <Icon name="play" /> Play S{season || 1} E1
                  </button>
                ) : (
                  <button
                    type="button"
                    className="titlePlay"
                    onClick={() => handlePlayDirect(1, 1)}
                  >
                    <Icon name="play" /> Play
                  </button>
                )}
                <button
                  type="button"
                  className={`titleList ${saved ? 'is-saved' : ''}`}
                  onClick={toggleLibrary}
                  aria-label={saved ? 'Remove from My List' : 'Add to My List'}
                >
                  <Icon name={saved ? 'check' : 'plus'} /> {saved ? 'Watchlisted' : 'Watchlist'}
                </button>
                <button
                  type="button"
                  className="titleShareBtn"
                  onClick={() => setShareOpen(true)}
                  aria-label="Share & Beam to Phone"
                  title="Share & Beam to Phone"
                >
                  <Icon name="share" />
                </button>
              </div>
            </div>
          </section>
        )}

        {isTv && (
          <section className="titleBlock">
            <div className="titleBlockHead">
              <h2>Episodes</h2>
              {seasons > 0 && (
                <select value={season} onChange={(e) => setSeason(Number(e.target.value))} aria-label="Season">
                  {Array.from({ length: seasons }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      Season {n}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="titleEps">
              {episodes.map((ep) => (
                <button
                  type="button"
                  key={ep.n}
                  className="titleEp"
                  onClick={() => handlePlayDirect(season, ep.n)}
                >
                  {ep.still ? (
                    <img src={`${STILL}${ep.still}`} alt="" loading="lazy" decoding="async" />
                  ) : (
                    <span className="titleEpBlank" />
                  )}
                  <span className="titleEpMeta">
                    Ep {ep.n}
                    {ep.runtime ? ` · ${ep.runtime}m` : ''}
                    {ep.vote ? ` · ${String(ep.vote).slice(0, 3)}` : ''}
                  </span>
                  <span className="titleEpName">{ep.title}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Top Cast & Crew Rail */}
        {cast.length > 0 && (
          <section className="titleBlock">
            <div className="titleBlockHead">
              <h2>Top Cast & Crew</h2>
              <div className="homeRailActs">
                <button type="button" className="railNudge" onClick={nudge(-1)} aria-label="Scroll Cast left">
                  <Icon name="chevron-left" />
                </button>
                <button type="button" className="railNudge" onClick={nudge(1)} aria-label="Scroll Cast right">
                  <span className="railNudgeFlip">
                    <Icon name="chevron-left" />
                  </span>
                </button>
              </div>
            </div>
            <div className="trendingScroll castScroll">
              {cast.map((actor) => (
                <button
                  type="button"
                  key={actor.id}
                  className="castCard"
                  onClick={() => setSelectedPersonId(actor.id)}
                  title={`View filmography for ${actor.name}`}
                >
                  <div className="castAvatar">
                    <img
                      src={`${PROFILE_SM}${actor.profile_path}`}
                      alt={actor.name}
                      loading="lazy"
                    />
                  </div>
                  <div className="castDetails">
                    <span className="castActorName">{actor.name}</span>
                    {actor.character && (
                      <span className="castCharacterName">{actor.character}</span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {recom.length > 1 && (
          <section className="titleBlock">
            <div className="titleBlockHead">
              <h2>Recommended</h2>
              <div className="homeRailActs">
                <button type="button" className="railNudge" onClick={nudge(-1)} aria-label="Scroll Recommended left">
                  <Icon name="chevron-left" />
                </button>
                <button type="button" className="railNudge" onClick={nudge(1)} aria-label="Scroll Recommended right">
                  <span className="railNudgeFlip">
                    <Icon name="chevron-left" />
                  </span>
                </button>
              </div>
            </div>
            <div className="trendingScroll">
              {recom.map((m) => (
                <MovieCard key={`r-${m.id}`} img={m.img} id={m.id} show={isTv ? 'true' : undefined} title={m.title} releaseDate={m.releaseDate} />
              ))}
            </div>
          </section>
        )}
        {similar.length > 1 && (
          <section className="titleBlock">
            <div className="titleBlockHead">
              <h2>More like this</h2>
              <div className="homeRailActs">
                <button type="button" className="railNudge" onClick={nudge(-1)} aria-label="Scroll More like this left">
                  <Icon name="chevron-left" />
                </button>
                <button type="button" className="railNudge" onClick={nudge(1)} aria-label="Scroll More like this right">
                  <span className="railNudgeFlip">
                    <Icon name="chevron-left" />
                  </span>
                </button>
              </div>
            </div>
            <div className="trendingScroll">
              {similar.map((m) => (
                <MovieCard key={`s-${m.id}`} img={m.img} id={m.id} show={isTv ? 'true' : undefined} title={m.title} releaseDate={m.releaseDate} />
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Person Filmography Modal */}
      {selectedPersonId && (
        <PersonModal
          personId={selectedPersonId}
          onClose={() => setSelectedPersonId(null)}
        />
      )}

      <ShareModal
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        title={title}
        kind={kind}
        id={id}
        season={isTv ? season : null}
        episode={isTv && episodes.length > 0 ? episodes[0]?.n || 1 : null}
        poster={info?.poster_path}
        year={year}
        vote={vote}
        genres={info?.genres}
      />

      {player && (
        <PlayerErrorBoundary
          resetKey={`${kind}-${id}-${player.t || 0}`}
          onClose={() => {
            setFullWindow(false)
            setPlayer(null)
          }}
          onRetry={() => setPlayer((prev) => (prev ? { ...prev, t: Date.now() } : null))}
        >
          <TheaterShell
            fullWindow={fullWindow}
            onToggleFullWindow={() => setFullWindow((prev) => !prev)}
            onClose={() => {
              setFullWindow(false)
              setPlayer(null)
              setPlayerControls(null)
            }}
            controls={playerControls}
            title={title}
            kind={kind}
            season={isTv ? player.s : 1}
            selectedSeason={isTv ? season : 1}
            episode={isTv ? player.e : 1}
            seasonsCount={seasons}
            episodes={episodes}
            onSelectSeason={(s) => setSeason(s)}
            onSelectEpisode={(s, e) => {
              setSeason(s)
              setPlayer((prev) => ({ ...(prev || {}), s: s || 1, e: e || 1 }))
            }}
            nextTarget={isTv ? nextEpisode(player.s, player.e) : null}
            onNext={(target) => {
              const n = target || nextEpisode(player.s, player.e)
              if (n) {
                setSeason(n.s)
                setPlayer((prev) => ({ ...(prev || {}), s: n.s, e: n.e }))
              }
            }}
            year={year}
            runtime={
              (isTv ? episodes.find((ep) => ep.n === player.e)?.runtime : info?.runtime) ||
              info?.episode_run_time?.[0] ||
              0
            }
            vote={vote}
            overview={info?.overview}
            backdrop={backdrop}
            saved={saved}
            onToggleSaved={toggleLibrary}
            onShare={() => setShareOpen(true)}
            related={recom.length ? recom : similar}
          >
            <WatchPlayer
              kind={kind}
              id={id}
              season={isTv ? player.s : null}
              episode={isTv ? player.e : null}
              title={title}
              year={year}
              vote={vote}
              backdrop={backdrop}
              next={isTv ? nextEpisode(player.s, player.e) : null}
              runtime={
                (episodes.find((ep) => ep.n === player.e)?.runtime) ||
                info?.episode_run_time?.[0] ||
                (info?.runtime || 0)
              }
              seasons={info?.seasons}
              episodes={episodes}
              onSelectSeason={(s) => setSeason(s)}
              onSelectEpisode={(s, e) => {
                setSeason(s)
                setPlayer((prev) => ({ ...(prev || {}), s: s || 1, e: e || 1 }))
              }}
              onClose={() => {
                setFullWindow(false)
                setPlayer(null)
                setPlayerControls(null)
              }}
              onControlsChange={setPlayerControls}
              key={`${kind}-${id}-${player.t || 0}`}
              onNext={(target) => {
                const n = target || nextEpisode(player.s, player.e)
                if (n) {
                  setSeason(n.s)
                  setPlayer((prev) => ({ ...(prev || {}), s: n.s, e: n.e }))
                }
              }}
            />
          </TheaterShell>
        </PlayerErrorBoundary>
      )}
      <div inert={player ? '' : undefined}>
        <Footer />
      </div>
    </>
  )
}
