import NbaStandings from '@/components/NbaStandings'
import { fetchNbaStandings, nbaSeason } from '@/lib/nba-api'
import { nbaSnapshot } from '@/lib/nba-data'

export const metadata = { title: 'NBA Standings' }
export const revalidate = 60

export default async function NbaStandingsPage() {
  const season = nbaSeason()
  const standings = await fetchNbaStandings(season).catch(() => null)
  return <div className="nfl-page">
    <header className="nfl-hero">
      <h1>{nbaSnapshot.season === season ? `${nbaSnapshot.seasonLabel} NBA Standings` : 'NBA Standings'}</h1>
    </header>
    {standings ? <NbaStandings standings={standings} /> : <div className="nfl-notice" role="status">
      <h2>Standings are temporarily unavailable</h2>
      <p>We couldn&apos;t retrieve complete NBA standings. Please try again shortly.</p>
      <a href="/nba/standings">Retry standings</a>
    </div>}
    <p className="nfl-method">Seeds and records: <a href="https://www.espn.com/nba/standings">ESPN</a> · AdjEM: <a href="/nba">ratings</a></p>
  </div>
}
