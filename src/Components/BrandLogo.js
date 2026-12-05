import React from 'react'

export default function BrandLogo({ className = '' }) {
  return (
    <span className={`brandLogoWrap ${className}`}>
      <span className="brandLogoText">4MOVIE</span>
      <svg className="winterSantaHat" viewBox="0 0 36 32" fill="none" aria-hidden="true">
        <path d="M7 22C9 10 19 4 28 8C25 13 25 18 26 22H7Z" fill="#e11d48" />
        <circle cx="30" cy="9" r="3.4" fill="#f8fafc" />
        <rect x="5" y="20" width="23" height="5.5" rx="2.75" fill="#f8fafc" />
      </svg>
    </span>
  )
}
