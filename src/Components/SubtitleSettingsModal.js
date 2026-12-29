'use client'
import { useState, useEffect } from 'react'
import Icon from './Icon'

const STORAGE_KEY = 'streak:subtitle-settings'

export function getSubtitleSettings() {
  if (typeof window === 'undefined') return { fontSize: '20px', color: '#ffffff', bgOpacity: '0.4', offset: 0 }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { fontSize: '20px', color: '#ffffff', bgOpacity: '0.4', offset: 0 }
    return JSON.parse(raw)
  } catch {
    return { fontSize: '20px', color: '#ffffff', bgOpacity: '0.4', offset: 0 }
  }
}

export function saveSubtitleSettings(settings) {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    window.dispatchEvent(new CustomEvent('streak:subtitle-settings-updated', { detail: settings }))
  } catch {
    /* ignore */
  }
}

export default function SubtitleSettingsModal({ isOpen, onClose, onApplyOffset }) {
  const [settings, setSettings] = useState(getSubtitleSettings())
  const [offset, setOffset] = useState(0)

  useEffect(() => {
    setSettings(getSubtitleSettings())
  }, [isOpen])

  if (!isOpen) return null

  const updateSetting = (key, val) => {
    const next = { ...settings, [key]: val }
    setSettings(next)
    saveSubtitleSettings(next)
  }

  const adjustOffset = (delta) => {
    const next = Math.round((offset + delta) * 10) / 10
    setOffset(next)
    onApplyOffset?.(next)
  }

  const resetOffset = () => {
    setOffset(0)
    onApplyOffset?.(0)
  }

  const FONT_SIZES = [
    { label: 'Small', value: '16px' },
    { label: 'Medium', value: '20px' },
    { label: 'Large', value: '26px' },
    { label: 'Huge', value: '32px' },
  ]

  const COLORS = [
    { label: 'White', value: '#ffffff' },
    { label: 'Yellow', value: '#facc15' },
    { label: 'Cyan', value: '#38bdf8' },
    { label: 'Green', value: '#4ade80' },
  ]

  const BACKGROUNDS = [
    { label: 'Transparent', value: '0' },
    { label: 'Subtle', value: '0.4' },
    { label: 'Dark', value: '0.8' },
  ]

  return (
    <div className="shortcutsHudOverlay" onClick={onClose} role="dialog" aria-modal="true">
      <div className="shortcutsHudModal subSettingsModal" onClick={(e) => e.stopPropagation()}>
        <div className="shortcutsHudHead">
          <div className="shortcutsHudTitle">
            <Icon name="settings" />
            <h3>Subtitle Customizer & Sync</h3>
          </div>
          <button type="button" className="shortcutsHudClose" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        {/* Live Preview Box */}
        <div className="subPreviewBox">
          <span
            className="subPreviewText"
            style={{
              fontSize: settings.fontSize,
              color: settings.color,
              backgroundColor: `rgba(0, 0, 0, ${settings.bgOpacity})`,
            }}
          >
            Sample Subtitle Preview (4movie.sbs)
          </span>
        </div>

        <div className="subSettingsContent">
          {/* Timing Sync Calibration */}
          <div className="subSettingGroup">
            <div className="subSettingLabel">
              <span>Timing Sync Offset</span>
              <span className="subOffsetBadge">
                {offset === 0 ? '0.0s (In Sync)' : `${offset > 0 ? '+' : ''}${offset.toFixed(1)}s`}
              </span>
            </div>
            <div className="subOffsetControls">
              <button type="button" className="subOffsetBtn" onClick={() => adjustOffset(-1.0)}>
                -1.0s
              </button>
              <button type="button" className="subOffsetBtn" onClick={() => adjustOffset(-0.5)}>
                -0.5s
              </button>
              <button type="button" className="subOffsetBtn is-reset" onClick={resetOffset}>
                Reset
              </button>
              <button type="button" className="subOffsetBtn" onClick={() => adjustOffset(0.5)}>
                +0.5s
              </button>
              <button type="button" className="subOffsetBtn" onClick={() => adjustOffset(1.0)}>
                +1.0s
              </button>
            </div>
          </div>

          {/* Font Size */}
          <div className="subSettingGroup">
            <div className="subSettingLabel">
              <span>Font Size</span>
            </div>
            <div className="subOptionsRow">
              {FONT_SIZES.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  className={`subOptionChip ${settings.fontSize === s.value ? 'is-active' : ''}`}
                  onClick={() => updateSetting('fontSize', s.value)}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Text Color */}
          <div className="subSettingGroup">
            <div className="subSettingLabel">
              <span>Text Color</span>
            </div>
            <div className="subOptionsRow">
              {COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  className={`subColorChip ${settings.color === c.value ? 'is-active' : ''}`}
                  style={{ '--chip-color': c.value }}
                  onClick={() => updateSetting('color', c.value)}
                >
                  <span className="subColorDot" />
                  <span>{c.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Background Box */}
          <div className="subSettingGroup">
            <div className="subSettingLabel">
              <span>Background Opacity</span>
            </div>
            <div className="subOptionsRow">
              {BACKGROUNDS.map((b) => (
                <button
                  key={b.value}
                  type="button"
                  className={`subOptionChip ${settings.bgOpacity === b.value ? 'is-active' : ''}`}
                  onClick={() => updateSetting('bgOpacity', b.value)}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
