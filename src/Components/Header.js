'use client'
import { useEffect, useState, useRef, Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams, useRouter } from "next/navigation";
import Icon from "./Icon";
import SurpriseModal from "./SurpriseModal";
import AdsToggle from "./AdsToggle";
import BrandLogo from "./BrandLogo";

function HeaderNavLinks({ onSearchClick }) {
    const pathname = usePathname()
    const searchParams = useSearchParams()
    const type = searchParams.get('type') || ''
    const tabLinksRef = useRef(null)
    const [indicator, setIndicator] = useState({ left: 0, width: 0, opacity: 0, ready: false })

    function isActive(href) {
        if (href === '/') return pathname === '/'
        if (href === '/movie') return pathname === '/movie' || pathname === '/movies'
        if (href === '/tv') return pathname === '/tv' || pathname === '/shows'
        if (href === '/discover' || href === '/browse') return pathname === '/discover' || pathname === '/browse'
        if (href === '/list') return pathname === '/list'
        if (href === '/search') return pathname === '/search'
        if (href === '/settings') return pathname === '/settings'
        return false
    }

    useEffect(() => {
        const updateIndicator = () => {
            if (!tabLinksRef.current) return
            const activeEl = tabLinksRef.current.querySelector('.nav-tab.is-active')
            if (activeEl) {
                setIndicator({
                    left: activeEl.offsetLeft,
                    width: activeEl.offsetWidth,
                    opacity: 1,
                    ready: true
                })
            } else {
                setIndicator((prev) => ({ ...prev, opacity: 0 }))
            }
        }

        updateIndicator()
        const rafId = requestAnimationFrame(() => {
            requestAnimationFrame(updateIndicator)
        })
        window.addEventListener('resize', updateIndicator)
        return () => {
            cancelAnimationFrame(rafId)
            window.removeEventListener('resize', updateIndicator)
        }
    }, [pathname])

    return (
        <nav className="HeaderNav nav-pill" aria-label="Main Navigation">
            <div className="tab-links" ref={tabLinksRef}>
                <span
                    className={`nav-fluid-indicator ${indicator.ready ? 'is-ready' : ''}`}
                    style={{
                        transform: `translate3d(${indicator.left}px, 0, 0)`,
                        width: `${indicator.width}px`,
                        opacity: indicator.opacity
                    }}
                    aria-hidden="true"
                />
                <Link
                    href="/"
                    className={`nav-tab ${isActive('/') ? 'is-active active' : ''}`}
                    aria-current={isActive('/') ? 'page' : undefined}
                    aria-label="Home"
                >
                    <Icon name="home" className="tab-icon" />
                    <span className="navLabel tab-label">Home</span>
                </Link>
                <Link
                    href="/movie"
                    className={`nav-tab ${isActive('/movie') ? 'is-active active' : ''}`}
                    aria-current={isActive('/movie') ? 'page' : undefined}
                    aria-label="Movies"
                >
                    <Icon name="clapperboard" className="tab-icon" />
                    <span className="navLabel tab-label">Movies</span>
                </Link>
                <Link
                    href="/tv"
                    className={`nav-tab ${isActive('/tv') ? 'is-active active' : ''}`}
                    aria-current={isActive('/tv') ? 'page' : undefined}
                    aria-label="TV"
                >
                    <Icon name="tv" className="tab-icon" />
                    <span className="navLabel tab-label">TV</span>
                </Link>
                <Link
                    href="/discover"
                    className={`nav-tab ${isActive('/discover') ? 'is-active active' : ''}`}
                    aria-current={isActive('/discover') ? 'page' : undefined}
                    aria-label="Browse"
                >
                    <Icon name="compass" className="tab-icon" />
                    <span className="navLabel tab-label">Browse</span>
                </Link>
                <Link
                    href="/list"
                    className={`nav-tab ${isActive('/list') ? 'is-active active' : ''}`}
                    aria-current={isActive('/list') ? 'page' : undefined}
                    aria-label="Watchlist"
                >
                    <Icon name="bookmark" className="tab-icon" />
                    <span className="navLabel tab-label">Watchlist</span>
                </Link>
            </div>

            <span className="navDiv nav-divider" aria-hidden="true" />

            <div className="nav-actions">
                <a
                    href="https://discord.gg/Q8VuMF5xKk"
                    target="_blank"
                    rel="noopener noreferrer"
                    data-allow-external="true"
                    aria-label="Discord Community"
                    title="Join our Discord"
                    className="navIcon nav-action navDiscordIconBtn"
                    onClick={(e) => {
                        e.stopPropagation();
                    }}
                >
                    <Icon name="discord" />
                    <span className="navLabel tab-label">Discord</span>
                </a>

                <Link
                    href="/search"
                    aria-label="Search"
                    title="Search"
                    onClick={onSearchClick}
                    aria-current={isActive('/search') ? 'page' : undefined}
                    className={`navIcon nav-action navSearchIconBtn ${isActive('/search') ? 'is-active active' : ''}`}
                >
                    <Icon name="search" />
                    <span className="navLabel tab-label">Search</span>
                </Link>

                <Link
                    href="/settings"
                    aria-label="Settings"
                    title="Settings"
                    aria-current={isActive('/settings') ? 'page' : undefined}
                    className={`navIcon nav-action navSettings ${isActive('/settings') ? 'is-active active' : ''}`}
                >
                    <Icon name="settings" />
                    <span className="navLabel tab-label">Settings</span>
                </Link>
            </div>
        </nav>
    )
}

function HeaderNavFallback({ onSearchClick }) {
    const pathname = usePathname()
    const tabLinksRef = useRef(null)
    const [indicator, setIndicator] = useState({ left: 0, width: 0, opacity: 0, ready: false })

    useEffect(() => {
        if (!tabLinksRef.current) return
        const activeEl = tabLinksRef.current.querySelector('.nav-tab.is-active')
        if (activeEl) {
            setIndicator({
                left: activeEl.offsetLeft,
                width: activeEl.offsetWidth,
                opacity: 1,
                ready: true
            })
        }
    }, [pathname])

    return (
        <nav className="HeaderNav nav-pill" aria-label="Main Navigation">
            <div className="tab-links" ref={tabLinksRef}>
                <span
                    className={`nav-fluid-indicator ${indicator.ready ? 'is-ready' : ''}`}
                    style={{
                        transform: `translate3d(${indicator.left}px, 0, 0)`,
                        width: `${indicator.width}px`,
                        opacity: indicator.opacity
                    }}
                    aria-hidden="true"
                />
                <Link
                    href="/"
                    className={`nav-tab ${pathname === '/' ? 'is-active active' : ''}`}
                    aria-current={pathname === '/' ? 'page' : undefined}
                    aria-label="Home"
                >
                    <Icon name="home" className="tab-icon" />
                    <span className="navLabel tab-label">Home</span>
                </Link>
                <Link
                    href="/movie"
                    className={`nav-tab ${pathname === '/movie' || pathname === '/movies' ? 'is-active active' : ''}`}
                    aria-current={pathname === '/movie' || pathname === '/movies' ? 'page' : undefined}
                    aria-label="Movies"
                >
                    <Icon name="clapperboard" className="tab-icon" />
                    <span className="navLabel tab-label">Movies</span>
                </Link>
                <Link
                    href="/tv"
                    className={`nav-tab ${pathname === '/tv' || pathname === '/shows' ? 'is-active active' : ''}`}
                    aria-current={pathname === '/tv' || pathname === '/shows' ? 'page' : undefined}
                    aria-label="TV"
                >
                    <Icon name="tv" className="tab-icon" />
                    <span className="navLabel tab-label">TV</span>
                </Link>
                <Link
                    href="/discover"
                    className={`nav-tab ${pathname === '/discover' || pathname === '/browse' ? 'is-active active' : ''}`}
                    aria-current={pathname === '/discover' || pathname === '/browse' ? 'page' : undefined}
                    aria-label="Browse"
                >
                    <Icon name="compass" className="tab-icon" />
                    <span className="navLabel tab-label">Browse</span>
                </Link>
                <Link
                    href="/list"
                    className={`nav-tab ${pathname === '/list' ? 'is-active active' : ''}`}
                    aria-current={pathname === '/list' ? 'page' : undefined}
                    aria-label="Watchlist"
                >
                    <Icon name="bookmark" className="tab-icon" />
                    <span className="navLabel tab-label">Watchlist</span>
                </Link>
            </div>

            <span className="navDiv nav-divider" aria-hidden="true" />

            <div className="nav-actions">
                <a
                    href="https://discord.gg/Q8VuMF5xKk"
                    target="_blank"
                    rel="noopener noreferrer"
                    data-allow-external="true"
                    aria-label="Discord Community"
                    title="Join our Discord"
                    className="navIcon nav-action navDiscordIconBtn"
                    onClick={(e) => {
                        e.stopPropagation();
                    }}
                >
                    <Icon name="discord" />
                    <span className="navLabel tab-label">Discord</span>
                </a>

                <Link
                    href="/search"
                    aria-label="Search"
                    title="Search"
                    onClick={onSearchClick}
                    aria-current={pathname === '/search' ? 'page' : undefined}
                    className={`navIcon nav-action navSearchIconBtn ${pathname === '/search' ? 'is-active active' : ''}`}
                >
                    <Icon name="search" />
                    <span className="navLabel tab-label">Search</span>
                </Link>

                <Link
                    href="/settings"
                    aria-label="Settings"
                    title="Settings"
                    aria-current={pathname === '/settings' ? 'page' : undefined}
                    className={`navIcon nav-action navSettings ${pathname === '/settings' ? 'is-active active' : ''}`}
                >
                    <Icon name="settings" />
                    <span className="navLabel tab-label">Settings</span>
                </Link>
            </div>
        </nav>
    )
}

export default function Header(){
    const router = useRouter()
    const [scrolled, setScrolled] = useState(false)
    const [surpriseOpen, setSurpriseOpen] = useState(false)

    useEffect(() => {
        const handleScroll = () => {
            const isScrolled = window.scrollY > 20
            setScrolled((prev) => (prev !== isScrolled ? isScrolled : prev))
        }
        window.addEventListener('scroll', handleScroll, { passive: true })
        handleScroll()
        return () => window.removeEventListener('scroll', handleScroll)
    }, [])

    // Global keyboard listener for Cmd+K / Ctrl+K and /
    useEffect(() => {
        const handleKeyDown = (e) => {
            const isInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault()
                router.push('/search')
            } else if (e.key === '/' && !isInput && !surpriseOpen) {
                if (typeof window !== 'undefined' && window.location.pathname === '/search') {
                    e.preventDefault()
                    const input = document.querySelector('.searchBarInput')
                    if (input) {
                        input.focus()
                        input.select()
                    }
                } else {
                    e.preventDefault()
                    router.push('/search')
                }
            }
        }
        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [surpriseOpen, router])

    const handleSearchClick = (e) => {
        if (e && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button === 1)) {
            return
        }
        if (typeof window !== 'undefined' && window.location.pathname === '/search') {
            if (e && e.preventDefault) e.preventDefault()
            const input = document.querySelector('.searchBarInput')
            if (input) {
                input.focus()
                input.select()
                return
            }
        }
    }

    return(
        <>
            <header className={`Header ${scrolled ? 'is-scrolled' : ''}`}>
                <div className="HeaderInner">
                    <Link href="/" className="HeaderBrand" aria-label="4movie.in Home">
                        <BrandLogo />
                    </Link>

                    <Suspense fallback={<HeaderNavFallback onSearchClick={handleSearchClick} />}>
                        <HeaderNavLinks onSearchClick={handleSearchClick} />
                    </Suspense>

                    <div className="HeaderRight">
                        <AdsToggle />
                    </div>
                </div>
            </header>

            <SurpriseModal
                isOpen={surpriseOpen}
                onClose={() => setSurpriseOpen(false)}
            />
        </>
    )
}
