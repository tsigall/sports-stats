import { displayAbbrev } from '@/lib/teamConstants'
import { fetchAllTeamBattingStats, fetchAllTeamPitchingStats, fetchStandingsWithDivisions, fetchScheduleForDate } from '@/lib/mlb-api'
import { buildTeamMetrics, matchupQuality, simulateSeason, finalizeProjectedRecords } from '@/lib/metrics'
import { mlbRanks } from '@/lib/mlb-rankings'
import { buildProjectionInputs } from '@/lib/projections'
import { FORM_ARROW_THRESHOLD, SEASON_SIM_COUNT } from '@/lib/constants'
import { todayEastern } from '@/lib/dates'
import SortableTable from '@/components/SortableTable'
import TonightsBanner, { type TonightGame } from '@/components/TonightsBanner'
import type { TeamMetrics } from '@/lib/types'

export const metadata = { title: 'MLB Rankings' }

export default async function RankingsPage() {
  const today = todayEastern()

  const [allBatting, allPitching, standings, todayGames] = await Promise.all([
    fetchAllTeamBattingStats(),
    fetchAllTeamPitchingStats(),
    fetchStandingsWithDivisions(),
    fetchScheduleForDate(today),
  ])

  const teams: TeamMetrics[] = []
  const leagues: Record<number, 'AL' | 'NL'> = {}

  for (const batting of allBatting) {
    const pitching = allPitching.find(p => p.teamId === batting.teamId)
    if (!pitching) continue
    const record = standings[batting.teamId] ?? { wins: 0, losses: 0, divisionName: '', gamesBack: '-', divisionWins: 0, divisionLosses: 0 }
    teams.push(buildTeamMetrics(batting, pitching, record.wins, record.losses, pitching.earnedRunAverage))
    if (record.divisionName) leagues[batting.teamId] = record.divisionName.startsWith('American') ? 'AL' : 'NL'
  }

  // Overall rank by adjusted run margin for tonight's banner
  const overallRank = mlbRanks(teams, 'adjRunMarginPerGame')

  // Season projection: Monte Carlo over every remaining game. Each team's quality is
  // its season AdjRM/G blended with its last-15 recent form (overall + recent), so
  // the projection reflects both. Projected wins reconcile to 2,430 across the league.
  // Inputs (L15 margins, remaining schedule, blended quality) are built by the shared
  // lib/projections.ts builder so the divisions pages project from identical inputs.
  const { recentMargins, lastGameDate, remainingGames, projectionTeams } = await buildProjectionInputs(teams)
  const projMap = simulateSeason(projectionTeams, remainingGames)
  // Reconcile to clean integer records: each sums to 162, league wins sum to 2,430.
  const finalRecords = finalizeProjectedRecords(projMap)
  const projections: Record<number, { wins: number; losses: number }> = {}
  for (const [id, r] of finalRecords) projections[id] = { wins: r.wins, losses: r.losses }

  // Tonight's top 3 games by quality score
  const metricsMap = new Map(teams.map(t => [t.teamId, t]))
  const topGamesTonight: TonightGame[] = todayGames
    .filter(g => g.status !== 'Final')
    .map(g => {
      const home = metricsMap.get(g.homeTeamId)
      const away = metricsMap.get(g.awayTeamId)
      const homeNet = home?.adjRunMarginPerGame ?? 0
      const awayNet = away?.adjRunMarginPerGame ?? 0
      const qualityScore = matchupQuality(homeNet, awayNet)
      return {
        gameId: g.gameId,
        homeAbbrev: displayAbbrev(g.homeTeamAbbreviation),
        awayAbbrev: displayAbbrev(g.awayTeamAbbreviation),
        homeRank: overallRank.get(g.homeTeamId),
        awayRank: overallRank.get(g.awayTeamId),
        gameTime: g.gameTime,
        qualityScore,
      }
    })
    .sort((a, b) => b.qualityScore - a.qualityScore)
    .slice(0, 3)

  const dataThrough = lastGameDate
    ? new Date(`${lastGameDate}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
    : undefined

  return <div className="nfl-page">
    <SortableTable teams={teams} title="2026 MLB Rankings" dataThrough={dataThrough} leagues={leagues} recentMargins={recentMargins} projections={projections}>
      <TonightsBanner games={topGamesTonight} />
    </SortableTable>
    <section className="nfl-method"><h2>Reading the numbers</h2>
      <p><strong>AdjRM/G</strong> is Off minus Pit: run margin per game, adjusted for ballpark. <strong>Off</strong> and <strong>Pit</strong> are park-adjusted runs scored and allowed per game; lower Pit is better and includes defense. None of these adjust for opponent strength.</p>
      <p><strong>L15</strong> is the same margin over the last 15 games. An arrow marks a team at least {FORM_ARROW_THRESHOLD} runs per game above or below its season AdjRM/G.</p>
      <p><strong>Proj</strong> is the average final record over {SEASON_SIM_COUNT.toLocaleString('en-US')} simulations of the remaining schedule. Team strength is 70% season AdjRM/G and 30% L15.</p>
      <p><strong>Luck</strong> is actual wins minus the wins expected from runs scored and allowed. Regular season only. Ranks use AdjRM/G, and equal values share a rank; missing data appears as —.</p>
      <p>Stats, standings and schedule: <a href="https://www.mlb.com/stats/team">MLB</a>.</p>
    </section>
  </div>
}
