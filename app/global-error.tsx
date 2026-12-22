'use client'

import './globals.css'

// Replaces the root layout when the layout itself fails, so it needs its own html and body.
export default function GlobalError({ unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  return (
    <html lang="en">
      <body className="site-body">
        <title>Something went wrong · Sports Stats</title>
        <main className="site-main" style={{ padding: '40px 12px', textAlign: 'center' }}>
          <h1 className="page-heading">Something went wrong</h1>
          <p style={{ fontSize: '13px', color: 'var(--color-text-muted)', margin: '8px 0 16px' }}>
            The site could not load.
          </p>
          <button onClick={() => unstable_retry()} className="sort-link-btn">
            Try again
          </button>
        </main>
      </body>
    </html>
  )
}
