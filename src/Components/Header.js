'use client'
import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import Icon from "./Icon";
import CommandPalette from "./CommandPalette";
import SurpriseModal from "./SurpriseModal";
import AdsToggle from "./AdsToggle";

function HeaderNavLinks({ openSurprise, openSearch, cmdOpen }) {
    const pathname = usePathname()
    const searchParams = useSearchParams()
    const type = searchParams.get('type') || ''

    function isActive(href) {
        if (href === '/') return pathname === '/'
        if (href === '/browse?type=tv') return pathname === '/browse' && type === 'tv'
        if (href === '/browse?type=movie') return pathname === '/browse' && type === 'movie'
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
            <Link href="/browse?type=movie" className={isActive('/browse?type=movie') ? 'is-active' : ''} aria-label="Movies">
                <Icon name="film" />
                <span className="navLabel">Movies</span>
            </Link>
            <Link href="/browse?type=tv" className={isActive('/browse?type=tv') ? 'is-active' : ''} aria-label="Shows">
                <Icon name="tv" />
                <span className="navLabel">Shows</span>
            </Link>
            <Link href="/list" className={isActive('/list') ? 'is-active' : ''} aria-label="My List">
                <Icon name="bookmark" />
                <span className="navLabel">My List</span>
            </Link>

            <button
                type="button"
                onClick={openSurprise}
                className="navSurpriseBtn"
                aria-label="Surprise Me"
                title="Play Random Hit"
            >
                <Icon name="shuffle" />
                <span className="navLabel">Shuffle</span>
            </button>

            <span className="navDiv" aria-hidden="true" />

            <button
                type="button"
                aria-label="Search"
                title="Search"
                className={`navSearchBtn ${cmdOpen ? 'is-active' : ''}`}
                onClick={openSearch}
            >
                <Icon name="search" />
                <span className="navSearchPlaceholder">Search…</span>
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

function HeaderNavFallback({ openSurprise, openSearch, cmdOpen }) {
    const pathname = usePathname()
    return (
        <nav className="HeaderNav" aria-label="Main Navigation">
            <Link href="/" className={pathname === '/' ? 'is-active' : ''} aria-label="Home">
                <Icon name="home" />
                <span className="navLabel">Home</span>
            </Link>
            <Link href="/browse?type=movie" className={pathname === '/browse' ? 'is-active' : ''} aria-label="Movies">
                <Icon name="film" />
                <span className="navLabel">Movies</span>
            </Link>
            <Link href="/browse?type=tv" aria-label="Shows">
                <Icon name="tv" />
                <span className="navLabel">Shows</span>
            </Link>
            <Link href="/list" className={pathname === '/list' ? 'is-active' : ''} aria-label="My List">
                <Icon name="bookmark" />
                <span className="navLabel">My List</span>
            </Link>

            <button
                type="button"
                onClick={openSurprise}
                className="navSurpriseBtn"
                aria-label="Surprise Me"
                title="Play Random Hit"
            >
                <Icon name="shuffle" />
                <span className="navLabel">Shuffle</span>
            </button>

            <span className="navDiv" aria-hidden="true" />

            <button
                type="button"
                aria-label="Search"
                title="Search"
                className={`navSearchBtn ${cmdOpen ? 'is-active' : ''}`}
                onClick={openSearch}
            >
                <Icon name="search" />
                <span className="navSearchPlaceholder">Search…</span>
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

                    <Suspense fallback={<HeaderNavFallback openSurprise={openSurprise} openSearch={openSearch} cmdOpen={cmdOpen} />}>
                        <HeaderNavLinks openSurprise={openSurprise} openSearch={openSearch} cmdOpen={cmdOpen} />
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
