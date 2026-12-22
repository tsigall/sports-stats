/** Table views (filter, sort) that live in the URL and change without a page load. */
export function subscribeToView(refresh: () => void) {
  window.addEventListener('popstate', refresh)
  window.addEventListener('nfl-view-change', refresh)
  return () => {
    window.removeEventListener('popstate', refresh)
    window.removeEventListener('nfl-view-change', refresh)
  }
}

export function replaceView(changes: Record<string, string | null>) {
  const url = new URL(window.location.href)
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) url.searchParams.delete(key)
    else url.searchParams.set(key, value)
  }
  window.history.replaceState(null, '', url.href)
  // replaceState does not emit popstate.
  window.dispatchEvent(new Event('nfl-view-change'))
}
