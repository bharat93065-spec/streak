import React from 'react'

export default function BrandLogo({ className = '', emblemOnly = false, textOnly = false }) {
  return (
    <span className={`brandLogoWrap ${className}`}>
      {!textOnly && (
        <svg
          className="brandLogoEmblem"
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="brandNeonRed" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ff3850" />
              <stop offset="100%" stopColor="#e50914" />
            </linearGradient>
            <filter id="brandNeonGlow" x="-30%" y="-30%" width="160%" height="160%">
              <feDropShadow dx="0" dy="1" stdDeviation="3.5" floodColor="#e50914" floodOpacity="0.6" />
            </filter>
          </defs>
          {/* Dark Glass Squircle Tile */}
          <rect
            x="1.5"
            y="1.5"
            width="29"
            height="29"
            rx="8.5"
            fill="rgba(255, 255, 255, 0.05)"
            stroke="rgba(255, 255, 255, 0.12)"
            strokeWidth="1.2"
          />
          {/* Dynamic Neon Ruby '4' Play Emblem */}
          <path
            d="M10.5 19.5H20.5M17.5 9L10.5 19.5V23M17.5 9V23.5"
            stroke="url(#brandNeonRed)"
            strokeWidth="2.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter="url(#brandNeonGlow)"
          />
        </svg>
      )}
      {!emblemOnly && <span className="brandLogoText">4Movies</span>}
    </span>
  )
}
