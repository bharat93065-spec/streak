'use client'
import { usePathname } from "next/navigation"
import Nav from "../Components/Nav"
import Footer from '../Components/Footer'
import Title from "./Title"

export default function Error(){
    const pathname = usePathname() || (typeof window !== 'undefined' ? window.location.pathname : '')

    // Fallback for direct /movie/:id navigation when Cloudflare Worker limit is exceeded
    const movieMatch = pathname.match(/^\/movie\/([0-9]+)/)
    if (movieMatch) {
        return <Title kind="movie" id={movieMatch[1]} />
    }
    // Fallback for direct /tv/:id navigation when Cloudflare Worker limit is exceeded
    const tvMatch = pathname.match(/^\/tv\/([0-9]+)/)
    if (tvMatch) {
        return <Title kind="tv" id={tvMatch[1]} />
    }

    return(
    <>
    <Nav/>
    <div className="errorPage">
        <h1>Error 404</h1>
        <h6>'{(pathname || '').substring(1)}'</h6>
        <p>Page Not Found</p>
    </div>
    <Footer style={{position:'fixed', bottom:0, left:0, right:0}}/>
    </>)
}