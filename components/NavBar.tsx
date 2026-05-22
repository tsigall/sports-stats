'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import ThemeToggle from './ThemeToggle'

export default function NavBar() {
  const pathname = usePathname()

  function navClass(href: string) {
    let active = false
    if (href === '/') active = pathname === '/'
    else if (href === '/games') active = pathname.startsWith('/games')
    else if (href === '/divisions') active = pathname === '/divisions' || pathname.startsWith('/divisions/')
    else if (href === '/leaderboards') active = pathname.startsWith('/leaderboards')
    return active ? 'nav-link nav-link-active' : 'nav-link'
  }

  return (
    <nav style={{
      background: 'var(--color-header-bg)',
      borderBottom: '2px solid var(--color-accent)',
      padding: '0 24px',
      display: 'flex',
      gap: 0,
      alignItems: 'center',
      height: '46px',
      position: 'sticky',
      top: 0,
      zIndex: 100,
    }}>
      <Link href="/" className="nav-brand" style={{
        fontFamily: 'var(--font-serif)',
        fontStyle: 'italic',
        fontWeight: 400,
        fontSize: '17px',
        color: '#ffffff',
        textDecoration: 'none',
        letterSpacing: '0.1px',
        marginRight: '24px',
        flexShrink: 0,
      }}>
        MLB Stats
      </Link>
      <Link href="/" className={navClass('/')}>
        Rankings
      </Link>
      <Link href="/games" className={navClass('/games')}>
        <span className="nav-games-full">Today&apos;s Games</span>
        <span className="nav-games-short">Games</span>
      </Link>
      <Link href="/divisions" className={navClass('/divisions')}>
        Divisions
      </Link>
      <Link href="/leaderboards" className={navClass('/leaderboards')}>
        <span className="nav-lb-full">Leaderboards</span>
        <span className="nav-lb-short">Leaders</span>
      </Link>
      <div style={{ marginLeft: 'auto', flexShrink: 0 }}>
        <ThemeToggle />
      </div>
    </nav>
  )
}
