import NflStandings from '@/components/NflStandings'
import { fetchNflStandings, nflSeason } from '@/lib/nfl-api'
import { mergeNflEpa } from '@/lib/nfl-epa'

export const metadata = { title: 'NFL Playoff Standings' }
export const dynamic = 'force-dynamic'

export default async function NflStandingsPage() {
  const season = nflSeason()
  const teams = await fetchNflStandings(season).catch(() => null)
  return <div className="nfl-page">
    <header className="nfl-hero">
      <p className="nfl-eyebrow">Football / Playoff picture</p>
      <h1>{season} NFL Standings</h1>
    </header>
    {teams ? <>
      <NflStandings teams={mergeNflEpa(teams, season)} />
    </> : <div className="nfl-notice" role="status">
      <h2>Standings are temporarily unavailable</h2>
      <p>We couldn&apos;t retrieve complete NFL standings. Please try again shortly.</p>
      <a href="/nfl/standings">Retry standings</a>
    </div>}
    <p className="nfl-method nfl-standings-source">Seeds: <a href="https://www.espn.com/nfl/standings/_/view/playoff">ESPN</a> · Ranks: <a href="/nfl">Net EPA</a></p>
  </div>
}
