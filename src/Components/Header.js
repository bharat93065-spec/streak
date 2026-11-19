'use client'
import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams, useRouter } from "next/navigation";
import Icon from "./Icon";
import SurpriseModal from "./SurpriseModal";
import AdsToggle from "./AdsToggle";
import BrandLogo from "./BrandLogo";

function HeaderNavContent({ onSearchClick, mobileMenuOpen, setMobileMenuOpen }) {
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
        <div className="elianNavGridContainer">
            {/* Cell 1: Brand Logo */}
            <div className="elianNavCell elianNavBrandCell">
                <Link href="/" className="HeaderBrand" aria-label="4movie.in Home">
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
                        title="Search (⌘K)"
                    >
                        <Icon name="search" />
                        <span className="elianActionKbd">⌘K</span>
                    </Link>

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

                    <div className="elianNavCellDivider" aria-hidden="true" />

                    <div className="elianNavToggleWrap">
                        <AdsToggle />
                    </div>
                </div>

                {/* Mobile Menu Toggle Button */}
                <button
                    type="button"
                    className="elianMobileToggleBtn"
                    onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                    aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
                    aria-expanded={mobileMenuOpen}
                >
                    <Icon name={mobileMenuOpen ? "x" : "menu"} />
                </button>
            </div>

            {/* Grid Crosshair Markers (+) */}
            <span className="gridCrosshair pos-bottom-left" aria-hidden="true">+</span>
            <span className="gridCrosshair pos-bottom-div1" aria-hidden="true">+</span>
            <span className="gridCrosshair pos-bottom-div2" aria-hidden="true">+</span>
            <span className="gridCrosshair pos-bottom-right" aria-hidden="true">+</span>
        </div>
    )
}

export default function Header() {
    const router = useRouter()
    const pathname = usePathname()
    const [scrolled, setScrolled] = useState(false)
    const [surpriseOpen, setSurpriseOpen] = useState(false)
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

    useEffect(() => {
        const handleScroll = () => {
            const isScrolled = window.scrollY > 15
            setScrolled((prev) => (prev !== isScrolled ? isScrolled : prev))
        }
        window.addEventListener('scroll', handleScroll, { passive: true })
        handleScroll()
        return () => window.removeEventListener('scroll', handleScroll)
    }, [])

    // Close mobile menu on route change
    useEffect(() => {
        setMobileMenuOpen(false)
    }, [pathname])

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
                    <HeaderNavContent
                        onSearchClick={handleSearchClick}
                        mobileMenuOpen={mobileMenuOpen}
                        setMobileMenuOpen={setMobileMenuOpen}
                    />
                </Suspense>

                {/* Mobile Editorial Grid Drawer */}
                {mobileMenuOpen && (
                    <div className="elianMobileDrawer">
                        <div className="elianMobileDrawerGrid">
                            <Link
                                href="/"
                                className={`elianMobileDrawerItem ${pathname === '/' ? 'is-active' : ''}`}
                                onClick={() => setMobileMenuOpen(false)}
                            >
                                <span className="elianMobileItemText">HOME</span>
                                <span className="elianMobileArrow">→</span>
                            </Link>
                            <Link
                                href="/movie"
                                className={`elianMobileDrawerItem ${pathname === '/movie' || pathname === '/movies' ? 'is-active' : ''}`}
                                onClick={() => setMobileMenuOpen(false)}
                            >
                                <span className="elianMobileItemText">MOVIES</span>
                                <span className="elianMobileArrow">→</span>
                            </Link>
                            <Link
                                href="/tv"
                                className={`elianMobileDrawerItem ${pathname === '/tv' || pathname === '/shows' ? 'is-active' : ''}`}
                                onClick={() => setMobileMenuOpen(false)}
                            >
                                <span className="elianMobileItemText">SERIES</span>
                                <span className="elianMobileArrow">→</span>
                            </Link>
                            <Link
                                href="/discover"
                                className={`elianMobileDrawerItem ${pathname === '/discover' || pathname === '/browse' ? 'is-active' : ''}`}
                                onClick={() => setMobileMenuOpen(false)}
                            >
                                <span className="elianMobileItemText">DISCOVER</span>
                                <span className="elianMobileArrow">→</span>
                            </Link>
                            <Link
                                href="/list"
                                className={`elianMobileDrawerItem ${pathname === '/list' ? 'is-active' : ''}`}
                                onClick={() => setMobileMenuOpen(false)}
                            >
                                <span className="elianMobileItemText">MY LIST</span>
                                <span className="elianMobileArrow">→</span>
                            </Link>
                            <Link
                                href="/search"
                                className={`elianMobileDrawerItem ${pathname === '/search' ? 'is-active' : ''}`}
                                onClick={(e) => {
                                    setMobileMenuOpen(false)
                                    handleSearchClick(e)
                                }}
                            >
                                <span className="elianMobileItemText">SEARCH (⌘K)</span>
                                <span className="elianMobileArrow">→</span>
                            </Link>
                            <Link
                                href="/settings"
                                className={`elianMobileDrawerItem ${pathname === '/settings' ? 'is-active' : ''}`}
                                onClick={() => setMobileMenuOpen(false)}
                            >
                                <span className="elianMobileItemText">SETTINGS</span>
                                <span className="elianMobileArrow">→</span>
                            </Link>
                            <a
                                href="https://discord.gg/Q8VuMF5xKk"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="elianMobileDrawerItem"
                                onClick={() => setMobileMenuOpen(false)}
                            >
                                <span className="elianMobileItemText">DISCORD COMMUNITY</span>
                                <span className="elianMobileArrow">↗</span>
                            </a>
                        </div>
                    </div>
                )}
            </header>

            <SurpriseModal
                isOpen={surpriseOpen}
                onClose={() => setSurpriseOpen(false)}
            />
        </>
    )
}
