'use client'
import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import Icon from "./Icon";
import CommandPalette from "./CommandPalette";
import SurpriseModal from "./SurpriseModal";
import AdsToggle from "./AdsToggle";

function HeaderNavLinks({ openSearch, cmdOpen }) {
    const pathname = usePathname()
    const searchParams = useSearchParams()
    const type = searchParams.get('type') || ''

    function isActive(href) {
        if (href === '/') return pathname === '/'
        if (href === '/movie') return pathname === '/movie' || pathname === '/movies' || (pathname === '/browse' && type === 'movie')
        if (href === '/tv') return pathname === '/tv' || (pathname === '/browse' && type === 'tv')
        if (href === '/browse') return pathname === '/browse' && !type
        if (href === '/list') return pathname === '/list'
        if (href === '/settings') return pathname === '/settings'
        return false
    }

    return (
        <nav className="HeaderNav" aria-label="Main Navigation">
            <Link href="/" className={isActive('/') ? 'is-active' : ''} aria-label="Home">
                <Icon name="home" />
                <span className="navLabel">Home</span>
            </Link>
            <Link href="/movie" className={isActive('/movie') ? 'is-active' : ''} aria-label="Movies">
                <Icon name="film" />
                <span className="navLabel">Movies</span>
            </Link>
            <Link href="/browse?type=tv" className={isActive('/tv') ? 'is-active' : ''} aria-label="TV">
                <Icon name="tv" />
                <span className="navLabel">TV</span>
            </Link>
            <Link href="/browse" className={isActive('/browse') ? 'is-active' : ''} aria-label="Discover">
                <Icon name="globe" />
                <span className="navLabel">Discover</span>
            </Link>
            <Link href="/list" className={isActive('/list') ? 'is-active' : ''} aria-label="My List">
                <Icon name="bookmark" />
                <span className="navLabel">My List</span>
            </Link>

            <span className="navDiv" aria-hidden="true" />

            <a
                href="https://discord.gg"
                target="_blank"
                rel="noreferrer"
                aria-label="Discord"
                className="navIcon navDiscord"
                title="Discord"
            >
                <Icon name="discord" />
                <span className="navLabel">Discord</span>
            </a>

            <button
                type="button"
                aria-label="Search"
                title="Search"
                className={`navIcon navSearchIconBtn ${cmdOpen ? 'is-active' : ''}`}
                onClick={openSearch}
            >
                <Icon name="search" />
                <span className="navLabel">Search</span>
            </button>

            <Link
                href="/settings"
                aria-label="Settings"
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
            <Link href="/" className={pathname === '/' ? 'is-active' : ''} aria-label="Home">
                <Icon name="home" />
                <span className="navLabel">Home</span>
            </Link>
            <Link href="/movie" className={pathname === '/movie' || pathname === '/movies' ? 'is-active' : ''} aria-label="Movies">
                <Icon name="film" />
                <span className="navLabel">Movies</span>
            </Link>
            <Link href="/browse?type=tv" className={pathname === '/tv' ? 'is-active' : ''} aria-label="TV">
                <Icon name="tv" />
                <span className="navLabel">TV</span>
            </Link>
            <Link href="/browse" className={pathname === '/browse' ? 'is-active' : ''} aria-label="Discover">
                <Icon name="globe" />
                <span className="navLabel">Discover</span>
            </Link>
            <Link href="/list" className={pathname === '/list' ? 'is-active' : ''} aria-label="My List">
                <Icon name="bookmark" />
                <span className="navLabel">My List</span>
            </Link>

            <span className="navDiv" aria-hidden="true" />

            <a
                href="https://discord.gg"
                target="_blank"
                rel="noreferrer"
                aria-label="Discord"
                className="navIcon navDiscord"
                title="Discord"
            >
                <Icon name="discord" />
                <span className="navLabel">Discord</span>
            </a>

            <button
                type="button"
                aria-label="Search"
                title="Search"
                className={`navIcon navSearchIconBtn ${cmdOpen ? 'is-active' : ''}`}
                onClick={openSearch}
            >
                <Icon name="search" />
                <span className="navLabel">Search</span>
            </button>

            <Link
                href="/settings"
                aria-label="Settings"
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
                        <span className="brandWord">4MOVIE</span>
                        <span className="brandDot" aria-hidden="true" />
                        <span className="brandTld">IN</span>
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
