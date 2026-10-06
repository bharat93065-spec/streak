'use client'
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import Icon from "./Icon";

export default function Header(){
    const pathname = usePathname()
    const searchParams = useSearchParams()
    const type = searchParams.get('type')
    const [scrolled, setScrolled] = useState(false)

    useEffect(() => {
        const handleScroll = () => {
            const isScrolled = window.scrollY > 20
            setScrolled((prev) => (prev !== isScrolled ? isScrolled : prev))
        }
        window.addEventListener('scroll', handleScroll, { passive: true })
        handleScroll()
        return () => window.removeEventListener('scroll', handleScroll)
    }, [])

    function isActive(href) {
        if (href === '/') return pathname === '/'
        if (href === '/browse?type=tv') return pathname === '/browse' && type === 'tv'
        if (href === '/browse?type=movie') return pathname === '/browse' && type === 'movie'
        if (href === '/list') return pathname === '/list'
        if (href === '/settings') return pathname === '/settings'
        return false
    }

    return(
        <header className={`Header ${scrolled ? 'is-scrolled' : ''}`}>
            <div className="HeaderInner">
                <Link href="/" className="HeaderBrand" aria-label="4movie.in Home">
                    <span className="brandWord">4MOVIE</span>
                    <span className="brandDot" aria-hidden="true" />
                    <span className="brandTld">IN</span>
                </Link>
                <nav className="HeaderNav" aria-label="Main Navigation">
                    <Link href="/" className={isActive('/') ? 'is-active' : ''}>
                        <Icon name="home" />
                        <span className="navLabel">Home</span>
                    </Link>
                    <Link href="/browse?type=movie" className={isActive('/browse?type=movie') ? 'is-active' : ''}>
                        <Icon name="film" />
                        <span className="navLabel">Movies</span>
                    </Link>
                    <Link href="/browse?type=tv" className={isActive('/browse?type=tv') ? 'is-active' : ''}>
                        <Icon name="tv" />
                        <span className="navLabel">Shows</span>
                    </Link>
                    <Link href="/list" className={isActive('/list') ? 'is-active' : ''}>
                        <Icon name="bookmark" />
                        <span className="navLabel">My List</span>
                    </Link>
                    <span className="navDiv" aria-hidden="true" />
                    <Link
                        href="/browse"
                        aria-label="Search"
                        className={`navIcon navSearch ${pathname === '/browse' && !type ? 'is-active' : ''}`}
                        onClick={() => {
                            if (pathname === '/browse') {
                                const el = document.querySelector('.browseSearch input');
                                if (el) {
                                    el.focus();
                                    el.select();
                                }
                            }
                        }}
                    >
                        <Icon name="search" />
                        <span className="navLabel">Search</span>
                    </Link>
                    <Link
                        href="/settings"
                        aria-label="Settings"
                        className={`navIcon navSettings ${isActive('/settings') ? 'is-active' : ''}`}
                    >
                        <Icon name="settings" />
                        <span className="navLabel">Settings</span>
                    </Link>
                </nav>
            </div>
        </header>
    )
}
