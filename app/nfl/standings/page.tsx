import NflStandings from '@/components/NflStandings'
import { fetchNflStandings, nflSeason } from '@/lib/nfl-api'
import { mergeNflEpa, nflEpaSnapshot } from '@/lib/nfl-epa'
import { readCachedNflResults, readCachedPlayoffOdds } from '@/lib/nfl-page-cache'
import { seedNflPlayoffs } from '@/lib/nfl-tiebreakers'
import NflPlayoffOdds, { type OddsSort } from '@/components/NflPlayoffOdds'

export const metadata = { title: 'NFL Playoff Standings' }
export const dynamic = 'force-dynamic'

export default async function NflStandingsPage({ searchParams }: { searchParams: Promise<{ sort?: string }> }) {
  const { sort: requestedSort } = await searchParams
  const sort: OddsSort = ['division', 'oneSeed', 'wins', 'epa'].includes(requestedSort ?? '') ? requestedSort as OddsSort : 'playoffs'
  const season = nflSeason()
  const [teams, storedOdds, results] = await Promise.all([
    fetchNflStandings(season).catch(() => null),
    readCachedPlayoffOdds(season).catch(() => null),
    readCachedNflResults(season).catch(() => null),
  ])
  // Seeds come from game results and the NFL tiebreakers. ESPN's seeds are the fallback.
  const seeding = teams && results ? seedNflPlayoffs(teams, results) : null
  const merged = teams ? mergeNflEpa(teams, season) : null
  const currentOdds = teams && storedOdds?.epaSnapshotVersion === nflEpaSnapshot.version
    && storedOdds.epaThroughWeek === nflEpaSnapshot.throughWeek
    && teams.every(team => storedOdds.teams.some(saved => saved.id === team.id
      && saved.wins === team.wins && saved.losses === team.losses && saved.ties === team.ties)) ? storedOdds : null
  return <div className="nfl-page">
    <header className="nfl-hero">
      <h1>{season} NFL Standings</h1>
    </header>
    {merged ? <>
      <NflStandings teams={merged} seeding={seeding} />
      <NflPlayoffOdds teams={merged} snapshot={currentOdds} sort={sort} />
    </> : <div className="nfl-notice" role="status">
      <h2>Standings are temporarily unavailable</h2>
      <p>We couldn&apos;t retrieve complete NFL standings. Please try again shortly.</p>
      <a href="/nfl/standings">Retry standings</a>
    </div>}
    <p className="nfl-method nfl-standings-source">Seeds: {seeding ? 'game results and NFL tiebreakers' : <a href="https://www.espn.com/nfl/standings/_/view/playoff">ESPN</a>} · Ranks: <a href="/nfl">Net EPA</a></p>
  </div>
}
