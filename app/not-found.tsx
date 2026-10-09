import Link from 'next/link'

export default function NotFound() {
  return (
    <div style={{ padding: '40px 0', textAlign: 'center' }}>
      <h2 className="page-heading">Page Not Found</h2>
      <p style={{ fontSize: '13px', color: 'var(--color-text-muted)', margin: '8px 0 16px' }}>
        That team, game, or page doesn&apos;t exist.
      </p>
      <Link href="/nfl" className="table-link">← Back to Rankings</Link>
    </div>
  )
}
