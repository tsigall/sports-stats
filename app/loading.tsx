// Instant fallback for dynamic routes without their own loading.tsx (e.g. /games, /matchup).
// Without it, a click on a dynamic route shows nothing until the server finishes rendering.
export default function Loading() {
  return (
    <p role="status" style={{ padding: '40px 0', textAlign: 'center', fontSize: '13px', color: 'var(--color-text-muted)' }}>
      Loading…
    </p>
  )
}
