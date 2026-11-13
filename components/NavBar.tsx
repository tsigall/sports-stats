'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import ThemeToggle from './ThemeToggle'

export default function NavBar() {
  const pathname = usePathname()
  const isNfl = pathname === '/nfl' || pathname.startsWith('/nfl/')
  const isNba = pathname === '/nba' || pathname.startsWith('/nba/')
  const isMlb = !isNfl && !isNba

  function navClass(href: string) {
    let active = false
    if (href === '/nfl') active = pathname === '/nfl'
    else if (href === '/nfl/games') active = pathname.startsWith('/nfl/games')
    else if (href === '/nfl/standings') active = pathname.startsWith('/nfl/standings')
    else if (href === '/nba') active = pathname === '/nba'
    else if (href === '/nba/standings') active = pathname.startsWith('/nba/standings')
    else if (href === '/nba/games') active = pathname.startsWith('/nba/games')
    else if (href === '/mlb') active = pathname === '/mlb'
    else if (href === '/games') active = pathname.startsWith('/games')
    else if (href === '/divisions') active = pathname === '/divisions' || pathname.startsWith('/divisions/')
    else if (href === '/leaderboards') active = pathname.startsWith('/leaderboards')
    return active ? 'nav-link nav-link-active' : 'nav-link'
  }

  return (
    <nav className="sports-nav" aria-label="Main navigation" style={{
      background: 'var(--color-header-bg)',
      borderBottom: '2px solid var(--color-accent)',
      padding: '0 24px',
      display: 'flex',
      gap: 0,
      alignItems: 'center',
      minHeight: '38px',
      position: 'sticky',
      top: 0,
      zIndex: 100,
    }}>
      <Link href="/nfl" className="nav-brand" style={{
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
        Sports Stats
      </Link>
      <div className="sport-switch" aria-label="Choose sport">
        <Link href="/nfl" className={isNfl ? 'sport-active' : ''} aria-current={isNfl ? 'true' : undefined}>NFL</Link>
        <Link href="/nba" className={isNba ? 'sport-active' : ''} aria-current={isNba ? 'true' : undefined}>NBA</Link>
        <Link href="/mlb" className={isMlb ? 'sport-active' : ''} aria-current={isMlb ? 'true' : undefined}>MLB</Link>
      </div>
      <div className="sport-pages">
      {isNfl ? <>
        <Link href="/nfl" className={navClass('/nfl')} aria-current={pathname === '/nfl' ? 'page' : undefined}>Rankings</Link>
        <Link href="/nfl/standings" className={navClass('/nfl/standings')} aria-current={pathname === '/nfl/standings' ? 'page' : undefined}>Standings</Link>
        <Link href="/nfl/games" className={navClass('/nfl/games')} aria-current={pathname === '/nfl/games' ? 'page' : undefined}>Schedule</Link>
        <Link href="/nfl/qbs" className={pathname === '/nfl/qbs' ? 'nav-link nav-link-active' : 'nav-link'} aria-current={pathname === '/nfl/qbs' ? 'page' : undefined}>QBs</Link>
      </> : isNba ? <>
        <Link href="/nba" className={navClass('/nba')} aria-current={pathname === '/nba' ? 'page' : undefined}>Rankings</Link>
        <Link href="/nba/standings" className={navClass('/nba/standings')} aria-current={pathname === '/nba/standings' ? 'page' : undefined}>Standings</Link>
        <Link href="/nba/games" className={navClass('/nba/games')} aria-current={pathname === '/nba/games' ? 'page' : undefined}>Games</Link>
      </> : <>
      <Link href="/mlb" className={navClass('/mlb')}>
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
      </>}
      </div>
      <div style={{ marginLeft: 'auto', flexShrink: 0 }}>
        <ThemeToggle />
      </div>
    </nav>
  )
}
