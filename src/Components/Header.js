'use client'
import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import Icon from "./Icon";
import SurpriseModal from "./SurpriseModal";
import AdsToggle from "./AdsToggle";
import BrandLogo from "./BrandLogo";

function HeaderNavLinks({ onSearchClick }) {
    const pathname = usePathname()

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

    return (
        <>
            {/* ==============================================================
                DESKTOP: Elian Kent Architectural Border-Grid Navbar (>= 769px)
               ============================================================== */}
            <div className="desktopElianHeader">
                <div className="elianNavGridContainer">
                    {/* Cell 1: Brand */}
                    <div className="elianNavCell elianNavBrandCell">
                        <Link href="/" className="HeaderBrand" aria-label="4movie.sbs Home">
                            <BrandLogo />
                        </Link>
                    </div>

                    {/* Cell 2: Editorial Navigation Links */}
                    <div className="elianNavCell elianNavLinksCell">
                        <nav className="elianNavLinks" aria-label="Main Navigation">
                            <Link
                                href="/"
                                className={`elianNavLink ${isActive('/') ? 'is-active' : ''}`}
                                aria-current={isActive('/') ? 'page' : undefined}
                            >
                                <span>HOME</span>
                                {isActive('/') && <span className="elianNavActiveIndicator" />}
                            </Link>
                            <Link
                                href="/movie"
                                className={`elianNavLink ${isActive('/movie') ? 'is-active' : ''}`}
                                aria-current={isActive('/movie') ? 'page' : undefined}
                            >
                                <span>MOVIES</span>
                                {isActive('/movie') && <span className="elianNavActiveIndicator" />}
                            </Link>
                            <Link
                                href="/tv"
                                className={`elianNavLink ${isActive('/tv') ? 'is-active' : ''}`}
                                aria-current={isActive('/tv') ? 'page' : undefined}
                            >
                                <span>SERIES</span>
                                {isActive('/tv') && <span className="elianNavActiveIndicator" />}
                            </Link>
                            <Link
                                href="/discover"
                                className={`elianNavLink ${isActive('/discover') ? 'is-active' : ''}`}
                                aria-current={isActive('/discover') ? 'page' : undefined}
                            >
                                <span>DISCOVER</span>
                                {isActive('/discover') && <span className="elianNavActiveIndicator" />}
                            </Link>
                            <Link
                                href="/list"
                                className={`elianNavLink ${isActive('/list') ? 'is-active' : ''}`}
                                aria-current={isActive('/list') ? 'page' : undefined}
                            >
                                <span>MY LIST</span>
                                {isActive('/list') && <span className="elianNavActiveIndicator" />}
                            </Link>
                        </nav>
                    </div>

                    {/* Cell 3: Utilities, Search & Controls */}
                    <div className="elianNavCell elianNavActionsCell">
                        <div className="elianNavActions">
                            <Link
                                href="/search"
                                onClick={onSearchClick}
                                className={`elianActionBtn elianSearchBtn ${isActive('/search') ? 'is-active' : ''}`}
                                aria-label="Search"
                                title="Search"
                            >
                                <Icon name="search" />
                            </Link>

                            <a
                                href="https://t.me/fourmovie_update"
                                target="_blank"
                                rel="noopener noreferrer"
                                data-allow-external="true"
                                className="elianActionBtn elianDiscordBtn"
                                aria-label="Telegram Channel"
                                title="Daily Drops on Telegram (@fourmovie_update)"
                                onClick={(e) => e.stopPropagation()}
                            >
                                <Icon name="telegram" />
                            </a>

                            <a
                                href="https://discord.gg/Q8VuMF5xKk"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="elianActionBtn elianDiscordBtn"
                                aria-label="Discord Community"
                                title="Join our Discord"
                                onClick={(e) => e.stopPropagation()}
                            >
                                <Icon name="discord" />
                            </a>

                            <Link
                                href="/settings"
                                className={`elianActionBtn elianSettingsBtn ${isActive('/settings') ? 'is-active' : ''}`}
                                aria-label="Settings"
                                title="Settings"
                            >
                                <Icon name="settings" />
                            </Link>

                            <div className="elianNavToggleWrap">
                                <AdsToggle />
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* ==============================================================
                MOBILE: Original Untouched Mobile Bottom Bar (<= 768px)
               ============================================================== */}
            <div className="mobileHeaderWrap">
                <nav className="HeaderNav nav-pill" aria-label="Mobile Navigation">
                    <div className="tab-links">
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
                            onClick={(e) => e.stopPropagation()}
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
            </div>
        </>
    )
}

export default function Header() {
    const router = useRouter()
    const [scrolled, setScrolled] = useState(false)
    const [surpriseOpen, setSurpriseOpen] = useState(false)

    useEffect(() => {
        if (typeof window !== 'undefined') window.__4movieCanGoBack = true
        let rafId = 0
        const syncScroll = () => {
            rafId = 0
            const isScrolled = window.scrollY > 60
            setScrolled((prev) => (prev !== isScrolled ? isScrolled : prev))
        }
        const handleScroll = () => {
            if (rafId) return
            rafId = window.requestAnimationFrame(syncScroll)
        }
        window.addEventListener('scroll', handleScroll, { passive: true })
        syncScroll()
        return () => {
            window.removeEventListener('scroll', handleScroll)
            if (rafId) window.cancelAnimationFrame(rafId)
        }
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
            }
        }
    }

    return (
        <>
            <header className={`Header elianGridHeader ${scrolled ? 'is-scrolled' : ''}`}>
                <Suspense fallback={null}>
                    <HeaderNavLinks onSearchClick={handleSearchClick} />
                </Suspense>

                {/* Mobile Top Header (Brand on Left, AdsToggle on Right) */}
                <div className="mobileTopHeader">
                    <Link href="/" className="HeaderBrand" aria-label="4movie.sbs Home">
                        <BrandLogo />
                    </Link>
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
