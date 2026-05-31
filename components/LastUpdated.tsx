'use client'

import { useEffect, useState } from 'react'

// Renders a friendly "Updated X ago" relative to when the page was generated
// on the server. The exact timestamp (ET) is shown on hover. Refreshes every
// minute so the text never looks stale while a tab stays open.
export default function LastUpdated({ isoTime }: { isoTime: string }) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(id)
  }, [])

  const generated = new Date(isoTime)
  const diffMs = now - generated.getTime()
  const diffMin = Math.max(0, Math.round(diffMs / 60_000))

  let relative: string
  if (diffMin < 1) {
    relative = 'just now'
  } else if (diffMin < 60) {
    relative = `${diffMin} minute${diffMin === 1 ? '' : 's'} ago`
  } else {
    const hours = Math.round(diffMin / 60)
    relative = `${hours} hour${hours === 1 ? '' : 's'} ago`
  }

  const exact = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(generated)

  return (
    <span title={exact} suppressHydrationWarning>
      Updated {relative}
    </span>
  )
}
