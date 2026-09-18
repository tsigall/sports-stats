import NflRankings from '@/components/NflRankings'
import { fetchNflStandings, nflSeason } from '@/lib/nfl-api'

import { mergeNflEpa, nflEpaSnapshot } from '@/lib/nfl-epa'

export const metadata = { title: 'NFL Rankings' }
export const dynamic = 'force-dynamic'

export default async function NflPage() {
  const season = nflSeason()
  const teams = await fetchNflStandings(season).catch(() => null)
  const coverage = nflEpaSnapshot.season === season ? nflEpaSnapshot : null
  return <div className="nfl-page">
    <header className="nfl-hero"><p className="nfl-eyebrow">Football / Regular season</p><h1>{season} NFL Rankings</h1>
      <p>Every play changes the game. All 32 teams, ranked by offensive EPA per play minus defensive EPA allowed per play.</p>
    </header>
    <p className="nfl-notice">{coverage ? `EPA coverage: ${coverage.gameIds.length} completed games through ${coverage.lastGameDate}; latest included week: ${coverage.throughWeek}. Updated ${coverage.generatedAt.slice(0, 10)}. Week coverage may be partial.` : 'EPA data is not yet available for this season. Teams remain unranked until the next successful update.'} Records and point differential may include newer games.</p>
    {teams ? <>
      {teams.some(t => t.games < 4) && <p className="nfl-notice">Early-season snapshot. Small samples can produce big swings; teams without a completed game are unranked.</p>}
      <NflRankings teams={mergeNflEpa(teams, season)} />
    </> : <div className="nfl-notice" role="status"><h2>Standings are temporarily unavailable</h2><p>We couldn&apos;t retrieve complete NFL standings. Please try again shortly.</p><a href="/nfl">Retry standings</a></div>}
    <section className="nfl-method"><h2>Reading the numbers</h2>
      <p><strong>EPA</strong> (expected points added) measures how a play changes scoring expectations. <strong>Net EPA</strong> = offensive EPA/play − defensive EPA allowed/play. Higher net and offense are better; lower defense is better.</p>
      <p><strong>SR</strong> is success rate: the share of eligible plays with EPA above zero. Lower defensive SR means fewer successful opponent plays. <strong>Plays O/D</strong> shows the offensive and defensive sample sizes. Records and Diff/G provide scoreboard context.</p>
      <p>Regular season, completed games only. Includes sacks, scrambles, and penalties classified as a pass or run. Excludes kneels, spikes, conversions, deleted plays, special teams, and unclassified dead-ball penalties. No garbage-time filter or opponent adjustment. Equal underlying net values share a rank; missing data appears as —.</p>
      <p>EPA: <a href="https://github.com/nflverse/nflverse-data/releases/tag/pbp">nflverse / nflfastR</a>. Records: <a href="https://www.espn.com/nfl/standings">ESPN</a>. Reload for the latest records and Diff/G. EPA refreshes are scheduled every three hours, subject to source availability; coverage is shown above.</p>
    </section>
  </div>
}
