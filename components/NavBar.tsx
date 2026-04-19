'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

export default function NavBar() {
  const pathname = usePathname()

  function navClass(href: string) {
    let active = false
    if (href === '/') active = pathname === '/'
    else if (href === '/games') active = pathname.startsWith('/games')
    else if (href === '/divisions') active = pathname === '/divisions' || pathname.startsWith('/divisions/')
    return active ? 'nav-link nav-link-active' : 'nav-link'
  }

  return (
    <nav style={{
      background: 'var(--color-header-bg)',
      borderBottom: '3px solid var(--color-accent)',
      padding: '0 16px',
      display: 'flex',
      gap: '20px',
      alignItems: 'center',
      height: '48px',
      position: 'sticky',
      top: 0,
      zIndex: 10,
    }}>
      <Link href="/" style={{
        fontFamily: 'Georgia, serif',
        fontStyle: 'italic',
        fontWeight: 400,
        fontSize: '18px',
        color: '#ffffff',
        textDecoration: 'none',
        letterSpacing: '0.3px',
      }}>
        MLB Stats
      </Link>
      <Link href="/" className={navClass('/')}>
        Rankings
      </Link>
      <Link href="/games" className={navClass('/games')}>
        Today&apos;s Games
      </Link>
      <Link href="/divisions" className={navClass('/divisions')}>
        Divisions
      </Link>
    </nav>
  )
}
