import Link from 'next/link'

export default function NavBar() {
  return (
    <div style={{ borderBottom: '1px solid #ccc', padding: '6px 12px', fontFamily: 'Arial, sans-serif', fontSize: '13px', display: 'flex', gap: '20px', alignItems: 'center', background: '#fff' }}>
      <Link href="/" style={{ fontWeight: 700, color: '#000', textDecoration: 'none' }}>
        MLB Stats
      </Link>
      <Link href="/" style={{ color: '#00c', textDecoration: 'none', fontSize: '12px' }}>
        Rankings
      </Link>
      <Link href="/games" style={{ color: '#00c', textDecoration: 'none', fontSize: '12px' }}>
        Today&apos;s Games
      </Link>
    </div>
  )
}
