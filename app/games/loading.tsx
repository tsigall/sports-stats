// Same frame as the games page, so the header does not jump when the slate arrives.
export default function GamesLoading() {
  return <div className="nfl-page">
    <header className="nfl-hero"><h1>Games</h1></header>
    <p className="nfl-notice" role="status">Loading MLB games…</p>
  </div>
}
