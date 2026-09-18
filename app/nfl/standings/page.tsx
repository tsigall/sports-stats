import NflStandings from '@/components/NflStandings'
import { fetchNflStandings, nflSeason } from '@/lib/nfl-api'

export const metadata = { title: 'NFL Playoff Standings' }
export const dynamic = 'force-dynamic'

export default async function NflStandingsPage() {
  const season = nflSeason()
  const teams = await fetchNflStandings(season).catch(() => null)
  return <div className="nfl-page">
    <header className="nfl-hero">
      <p className="nfl-eyebrow">Football / Playoff picture</p>
      <h1>{season} NFL Standings</h1>
      <p>Division leaders, wild cards, and the teams chasing them.</p>
    </header>
    {teams ? <>
      <p className="nfl-standings-key">Shaded rows are in playoff position. The line after No. 7 marks the cutoff.</p>
      <NflStandings teams={teams} />
    </> : <div className="nfl-notice" role="status">
      <h2>Standings are temporarily unavailable</h2>
      <p>We couldn&apos;t retrieve complete NFL standings. Please try again shortly.</p>
      <a href="/nfl/standings">Retry standings</a>
    </div>}
    <section className="nfl-method">
      <h2>Reading the playoff picture</h2>
      <p>Seeds 1–4 are division leaders; 5–7 are wild cards. These are current positions, not clinched berths or projections.</p>
      <p>Order and records come from <a href="https://www.espn.com/nfl/standings/_/view/playoff">ESPN&apos;s playoff standings</a>, including its tiebreakers. Reload for the latest standings.</p>
    </section>
  </div>
}
