// Shared Eastern-time date helpers. MLB slates roll over on US Eastern time,
// so "today" must always be computed in America/New_York — never from UTC
// (toISOString() drifts to tomorrow's date after 8pm ET).

// Today's date as YYYY-MM-DD in US Eastern time
export function todayEastern(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date())
}

// Shift a YYYY-MM-DD date string by +/- days without timezone issues
export function shiftDate(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d + days)
  return [
    dt.getFullYear(),
    String(dt.getMonth() + 1).padStart(2, '0'),
    String(dt.getDate()).padStart(2, '0'),
  ].join('-')
}

// "2026-06-09" -> "Tue, Jun 9, 2026"
export function formatDateLabel(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
  })
}
