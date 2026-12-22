import NflStandings from '@/components/NflStandings'
import { fetchNflStandings, nflSeason } from '@/lib/nfl-api'
import { mergeNflEpa } from '@/lib/nfl-epa'
import { readCachedNflResults, readCachedPlayoffOdds } from '@/lib/nfl-page-cache'
import { seedNflPlayoffs } from '@/lib/nfl-tiebreakers'
import NflPlayoffOdds from '@/components/NflPlayoffOdds'

export const metadata = { title: 'NFL Playoff Standings' }
export const dynamic = 'force-dynamic'

export default async function NflStandingsPage() {
  const season = nflSeason()
  const [teams, storedOdds, results] = await Promise.all([
    fetchNflStandings(season).catch(() => null),
    readCachedPlayoffOdds(season).catch(() => null),
    readCachedNflResults(season).catch(() => null),
  ])
  // Seeds come from game results and the NFL tiebreakers. ESPN's seeds are the fallback.
  const seeding = teams && results ? seedNflPlayoffs(teams, results) : null
  const merged = teams ? mergeNflEpa(teams, season) : null
  return <div className="nfl-page">
    <header className="nfl-hero">
      <h1>{season} NFL Standings</h1>
    </header>
    {merged ? <>
      <NflStandings teams={merged} seeding={seeding} />
      <NflPlayoffOdds teams={merged} snapshot={storedOdds} />
    </> : <div className="nfl-notice" role="status">
      <h2>Standings are temporarily unavailable</h2>
      <p>We couldn&apos;t retrieve complete NFL standings. Please try again shortly.</p>
      <a href="/nfl/standings">Retry standings</a>
    </div>}
    <p className="nfl-method nfl-standings-source">Seeds: {seeding ? 'game results and NFL tiebreakers' : <a href="https://www.espn.com/nfl/standings/_/view/playoff">ESPN</a>} · Ranks: <a href="/nfl">Adj Net EPA</a></p>
  </div>
}
