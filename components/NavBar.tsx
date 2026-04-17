import Link from 'next/link'

export default function NavBar() {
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
        fontFamily: 'var(--font-serif)',
        fontWeight: 500,
        fontSize: '17px',
        color: '#ffffff',
        textDecoration: 'none',
        letterSpacing: '0.3px',
      }}>
        MLB Stats
      </Link>
      <Link href="/" className="nav-link">
        Rankings
      </Link>
      <Link href="/games" className="nav-link">
        Today&apos;s Games
      </Link>
      <Link href="/divisions" className="nav-link">
        Divisions
      </Link>
    </nav>
  )
}
