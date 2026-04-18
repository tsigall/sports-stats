'use client'

export default function Error({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <div style={{ padding: '40px 0', textAlign: 'center' }}>
      <h2 className="page-heading">Something went wrong</h2>
      <p style={{ fontSize: '13px', color: 'var(--color-text-muted)', margin: '8px 0 16px' }}>
        The MLB Stats API may be temporarily unavailable.
      </p>
      <button onClick={reset} className="sort-link-btn">
        Try again
      </button>
    </div>
  )
}
