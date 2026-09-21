'use client'

import { useSyncExternalStore } from 'react'

function subscribeTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  return () => observer.disconnect()
}

const getTheme = () => document.documentElement.getAttribute('data-theme') === 'dark'
const getServerTheme = () => false

export default function ThemeToggle() {
  // The root layout initializes the theme before paint; subscribe to that source.
  const dark = useSyncExternalStore(subscribeTheme, getTheme, getServerTheme)

  function toggle() {
    const next = !getTheme()
    document.documentElement.setAttribute('data-theme', next ? 'dark' : 'light')
    localStorage.setItem('theme', next ? 'dark' : 'light')
  }

  return (
    <button
      onClick={toggle}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      style={{
        marginLeft: 'auto',
        background: 'none',
        border: 'none',
        cursor: 'pointer',
        padding: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '3px',
      }}
    >
      <div style={{
        position: 'relative',
        width: '30px',
        height: '16px',
        borderRadius: '8px',
        background: 'rgba(255,255,255,0.12)',
        flexShrink: 0,
      }}>
        <div style={{
          position: 'absolute',
          width: '11px',
          height: '11px',
          borderRadius: '50%',
          background: '#c8432d',
          top: '2.5px',
          left: dark ? '17px' : '2px',
          transition: 'left 0.2s ease',
        }} />
      </div>
      <span style={{
        fontSize: '10px',
        textTransform: 'uppercase',
        color: 'rgba(255,255,255,0.4)',
        letterSpacing: '0.5px',
        fontFamily: 'var(--font-sans)',
        lineHeight: 1,
      }}>
        {dark ? 'Dark' : 'Light'}
      </span>
    </button>
  )
}
