'use client'
import Link from "next/link"
import Icon from "./Icon"

export default () => {
    return(
        <div className={`NavBar`}>
            <Link style={{textDecoration:'none', color:'white', padding:"1vh", fontWeight:'600'}} href={'/'}><Icon name="chevron-left" />&nbsp;&nbsp;</Link>
            <div>
            </div>
            <Link style={{padding:"1vh",borderRadius:'1.5vh', opacity:0, pointerEvents:'none'}} href={'/'}><Icon name="chevron-left" />&nbsp;&nbsp;</Link>
        </div>
    )
}
