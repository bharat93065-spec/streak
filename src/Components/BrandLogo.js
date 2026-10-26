import React from 'react'

export default function BrandLogo({ className = '' }) {
  return (
    <span className={`brandLogoWrap ${className}`}>
      <span className="brandLogoText">4Movie.in</span>
    </span>
  )
}
