'use client'

import { useEffect } from 'react'

export default function Error({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string }
  unstable_retry: () => void
}) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <div style={{ padding: '40px 0', textAlign: 'center' }}>
      <h2 className="page-heading">Something went wrong</h2>
      <p style={{ fontSize: '13px', color: 'var(--color-text-muted)', margin: '8px 0 16px' }}>
        This page could not load. A data source may be temporarily unavailable.
      </p>
      <button onClick={() => unstable_retry()} className="sort-link-btn">
        Try again
      </button>
    </div>
  )
}
