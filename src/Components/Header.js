'use client'
import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import Icon from "./Icon";
import CommandPalette from "./CommandPalette";
import SurpriseModal from "./SurpriseModal";
import AdsToggle from "./AdsToggle";
import BrandLogo from "./BrandLogo";

function HeaderNavLinks({ openSearch, cmdOpen }) {
    const pathname = usePathname()
    const searchParams = useSearchParams()
    const type = searchParams.get('type') || ''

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
        <nav className="HeaderNav" aria-label="Main Navigation">
            <Link href="/" className={isActive('/') ? 'is-active' : ''} aria-current={isActive('/') ? 'page' : undefined} aria-label="Home">
                <Icon name="home" />
                <span className="navLabel">Home</span>
            </Link>
            <Link href="/movie" className={isActive('/movie') ? 'is-active' : ''} aria-current={isActive('/movie') ? 'page' : undefined} aria-label="Movies">
                <Icon name="film" />
                <span className="navLabel">Movies</span>
            </Link>
            <Link href="/tv" className={isActive('/tv') ? 'is-active' : ''} aria-current={isActive('/tv') ? 'page' : undefined} aria-label="TV">
                <Icon name="tv" />
                <span className="navLabel">TV</span>
            </Link>
            <Link href="/discover" className={isActive('/discover') ? 'is-active' : ''} aria-current={isActive('/discover') ? 'page' : undefined} aria-label="Discover">
                <Icon name="globe" />
                <span className="navLabel">Discover</span>
            </Link>
            <Link href="/list" className={isActive('/list') ? 'is-active' : ''} aria-current={isActive('/list') ? 'page' : undefined} aria-label="My List">
                <Icon name="bookmark" />
                <span className="navLabel">My List</span>
            </Link>

            <span className="navDiv" aria-hidden="true" />

            <Link
                href="/search"
                aria-label="Search"
                title="Search (Cmd+K)"
                aria-current={isActive('/search') || cmdOpen ? 'page' : undefined}
                className={`navIcon navSearchIconBtn ${isActive('/search') || cmdOpen ? 'is-active' : ''}`}
            >
                <Icon name="search" />
                <span className="navLabel">Search</span>
            </Link>

            <Link
                href="/settings"
                aria-label="Settings"
                title="Settings"
                aria-current={isActive('/settings') ? 'page' : undefined}
                className={`navIcon navSettings ${isActive('/settings') ? 'is-active' : ''}`}
            >
                <Icon name="settings" />
                <span className="navLabel">Settings</span>
            </Link>
        </nav>
    )
}

function HeaderNavFallback({ openSearch, cmdOpen }) {
    const pathname = usePathname()
    return (
        <nav className="HeaderNav" aria-label="Main Navigation">
            <Link href="/" className={pathname === '/' ? 'is-active' : ''} aria-current={pathname === '/' ? 'page' : undefined} aria-label="Home">
                <Icon name="home" />
                <span className="navLabel">Home</span>
            </Link>
            <Link href="/movie" className={pathname === '/movie' || pathname === '/movies' ? 'is-active' : ''} aria-current={pathname === '/movie' || pathname === '/movies' ? 'page' : undefined} aria-label="Movies">
                <Icon name="film" />
                <span className="navLabel">Movies</span>
            </Link>
            <Link href="/tv" className={pathname === '/tv' || pathname === '/shows' ? 'is-active' : ''} aria-current={pathname === '/tv' || pathname === '/shows' ? 'page' : undefined} aria-label="TV">
                <Icon name="tv" />
                <span className="navLabel">TV</span>
            </Link>
            <Link href="/discover" className={pathname === '/discover' || pathname === '/browse' ? 'is-active' : ''} aria-current={pathname === '/discover' || pathname === '/browse' ? 'page' : undefined} aria-label="Discover">
                <Icon name="globe" />
                <span className="navLabel">Discover</span>
            </Link>
            <Link href="/list" className={pathname === '/list' ? 'is-active' : ''} aria-current={pathname === '/list' ? 'page' : undefined} aria-label="My List">
                <Icon name="bookmark" />
                <span className="navLabel">My List</span>
            </Link>

            <span className="navDiv" aria-hidden="true" />

            <Link
                href="/search"
                aria-label="Search"
                title="Search (Cmd+K)"
                aria-current={pathname === '/search' || cmdOpen ? 'page' : undefined}
                className={`navIcon navSearchIconBtn ${pathname === '/search' || cmdOpen ? 'is-active' : ''}`}
            >
                <Icon name="search" />
                <span className="navLabel">Search</span>
            </Link>

            <Link
                href="/settings"
                aria-label="Settings"
                title="Settings"
                aria-current={pathname === '/settings' ? 'page' : undefined}
                className={`navIcon navSettings ${pathname === '/settings' ? 'is-active' : ''}`}
            >
                <Icon name="settings" />
                <span className="navLabel">Settings</span>
            </Link>
        </nav>
    )
}

export default function Header(){
    const [scrolled, setScrolled] = useState(false)
    const [cmdOpen, setCmdOpen] = useState(false)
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
                setCmdOpen((prev) => !prev)
            } else if (e.key === '/' && !isInput && !cmdOpen && !surpriseOpen) {
                e.preventDefault()
                setCmdOpen(true)
            }
        }
        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [cmdOpen, surpriseOpen])

    const openSearch = (e) => {
        e.preventDefault()
        setCmdOpen(true)
    }

    const openSurprise = (e) => {
        e.preventDefault()
        setSurpriseOpen(true)
    }

    return(
        <>
            <header className={`Header ${scrolled ? 'is-scrolled' : ''}`}>
                <div className="HeaderInner">
                    <Link href="/" className="HeaderBrand" aria-label="4movie.in Home">
                        <BrandLogo />
                    </Link>

                    <Suspense fallback={<HeaderNavFallback openSearch={openSearch} cmdOpen={cmdOpen} />}>
                        <HeaderNavLinks openSearch={openSearch} cmdOpen={cmdOpen} />
                    </Suspense>

                    <div className="HeaderRight">
                        <AdsToggle />
                    </div>
                </div>
            </header>

            <CommandPalette
                isOpen={cmdOpen}
                onClose={() => setCmdOpen(false)}
                onSurpriseMe={() => setSurpriseOpen(true)}
            />

            <SurpriseModal
                isOpen={surpriseOpen}
                onClose={() => setSurpriseOpen(false)}
            />
        </>
    )
}
