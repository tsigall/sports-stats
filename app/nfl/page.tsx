import NflBestGames from '@/components/NflBestGames'
import NflRankings from '@/components/NflRankings'
import { fetchNflStandings, nflSeason } from '@/lib/nfl-api'

import { mergeNflEpa, nflEpaSnapshot } from '@/lib/nfl-epa'
import { nflLuck } from '@/lib/nfl-postgame'
import { getNflRanks } from '@/lib/nfl-rankings'
import { bestNflGames, fetchNflWatchWeek } from '@/lib/nfl-watch'

export const metadata = { title: 'NFL Rankings' }
// ISR: no request-time inputs, so the CDN serves it. Matches the 60-second standings fetch.
export const revalidate = 60

export default async function NflPage() {
  const season = nflSeason()
  const [standings, slate] = await Promise.all([
    fetchNflStandings(season).catch(() => null),
    fetchNflWatchWeek(season).catch(() => null),
  ])
  const luck = nflLuck(season)
  const teams = standings && mergeNflEpa(standings, season).map(team => ({ ...team, luck: luck.get(team.abbreviation) ?? null }))
  const bestGames = teams && slate?.season === season
    ? bestNflGames(slate.games, new Map(teams.map(team => [team.id, team.adjNet]))) : []
  const title = `${season} NFL Rankings`
  const dataThrough = nflEpaSnapshot.season === season
    ? new Date(`${nflEpaSnapshot.lastGameDate}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
    : undefined
  return <div className="nfl-page">
    {teams ? <NflRankings teams={teams} title={title} dataThrough={dataThrough}><NflBestGames games={bestGames} ranks={getNflRanks(teams)} /></NflRankings> : <><header className="nfl-hero"><h1>{title}</h1></header><div className="nfl-notice" role="status"><h2>Standings are temporarily unavailable</h2><p>We couldn&apos;t retrieve complete NFL standings. Please try again shortly.</p><a href="/nfl">Retry standings</a></div></>}
    <section className="nfl-method"><h2>Reading the numbers</h2>
      <p><strong>EPA</strong> (expected points added) measures how a play changes scoring expectations. <strong>Adj Off</strong> and <strong>Adj Def</strong> are offensive EPA/play and EPA/play allowed, adjusted for opponent strength; <strong>Adj Net</strong> = Adj Off − Adj Def. Higher net and offense are better; lower defense is better.</p>
      <p>A play-weighted least-squares fit over all completed games models each game&apos;s EPA/play as offense + defense − league average. Values stay on the EPA scale, centered on the league average. Each team starts from part of last season&apos;s rating (45% of offense, 30% of defense), which fades out over its first ten games; after that there is no regression toward the mean. Our own method, not FTN&apos;s DVOA.</p>
      <p><strong>SR</strong> is success rate: the share of eligible plays with EPA above zero. Lower defensive SR means fewer successful opponent plays. <strong>Plays O/D</strong> shows the offensive and defensive sample sizes. Records and Diff/G provide scoreboard context.</p>
      <p><strong>Luck</strong> is actual wins minus earned wins. Earned wins add up each game&apos;s postgame win expectancy (Post % on the <a href="/nfl/games">schedule</a>), which leaves the score out. +2.0 means two more wins than the team&apos;s play earned. Luck does not affect the rank.</p>
      <p>Regular season, completed games only. Includes sacks, scrambles, and penalties classified as a pass or run. Excludes kneels, spikes, conversions, deleted plays, special teams, and unclassified dead-ball penalties. No garbage-time filter or home-field adjustment. SR and Diff/G are not adjusted for opponents. Ranks use Adj Net, and equal values share a rank; missing data appears as —.</p>
      <p>EPA: <a href="https://github.com/nflverse/nflverse-data/releases/tag/pbp">nflverse / nflfastR</a>. Records: <a href="https://www.espn.com/nfl/standings">ESPN</a>.</p>
    </section>
  </div>
}
