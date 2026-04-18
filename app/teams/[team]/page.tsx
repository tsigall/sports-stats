import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
  fetchAllTeamBattingStats,
  fetchAllTeamPitchingStats,
  fetchStandings,
  fetchTeamSchedule,
  fetchTeamPitchers,
  fetchTeamBatters,
  fetchRecentResults,
  TEAM_IDS,
} from '@/lib/mlb-api'
import { buildTeamMetrics } from '@/lib/metrics'
import StarterTable from '@/components/StarterTable'
import BatterTable from '@/components/BatterTable'
import type { TeamMetrics } from '@/lib/types'

interface Props {
  params: Promise<{ team: string }>
}

export async function generateMetadata({ params }: Props) {
  const { team } = await params
  return { title: `${team.toUpperCase()} Team Stats` }
}

export default async function TeamPage({ params }: Props) {
  const { team: abbrev } = await params
  const teamAbbrev = abbrev.toUpperCase()
  const teamId = TEAM_IDS[teamAbbrev]
  if (!teamId) notFound()

  const [allBatting, allPitching, standings, schedule, pitchers, batters, recentGames] = await Promise.all([
    fetchAllTeamBattingStats(),
    fetchAllTeamPitchingStats(),
    fetchStandings(),
    fetchTeamSchedule(teamId),
    fetchTeamPitchers(teamId),
    fetchTeamBatters(teamId, teamAbbrev),
    fetchRecentResults(teamId, 5),
  ])

  // Split pitchers: rotation = GS>=2 && IP>=3; bullpen = everyone else who pitched.
  const rotation = pitchers.filter(p => (p.gamesStarted ?? 0) >= 2 && p.inningsPitched >= 3)
  const bullpen = pitchers.filter(
    p => !((p.gamesStarted ?? 0) >= 2 && p.inningsPitched >= 3) && (p.gamesPlayed ?? 0) >= 1
  )

  // Split batters: top 9 by PA (tiebreak on GP) = regulars, rest = bench.
  const sortedBatters = [...batters].sort(
    (a, b) => b.plateAppearances - a.plateAppearances || b.gamesPlayed - a.gamesPlayed
  )
  const regulars = sortedBatters.slice(0, 9)
  const bench = sortedBatters.slice(9)

  const batting = allBatting.find(b => b.teamId === teamId)
  const pitching = allPitching.find(p => p.teamId === teamId)
  if (!batting || !pitching) notFound()

  const record = standings[teamId] ?? { wins: 0, losses: 0 }
  const metrics = buildTeamMetrics(batting, pitching, record.wins, record.losses, pitching.earnedRunAverage)

  // Rank this team among all 30
  const allMetrics: TeamMetrics[] = []
  for (const b of allBatting) {
    const p = allPitching.find(x => x.teamId === b.teamId)
    if (!p) continue
    const r = standings[b.teamId] ?? { wins: 0, losses: 0 }
    allMetrics.push(buildTeamMetrics(b, p, r.wins, r.losses, p.earnedRunAverage))
  }
  allMetrics.sort((a, b) => b.netAdjRPerGame - a.netAdjRPerGame)
  const rank = allMetrics.findIndex(m => m.teamId === teamId) + 1

  const upcomingGames = schedule.filter(g => g.status === 'Preview').slice(0, 15)

  // Compute current W/L streak from most-recent-first results
  let streakStr = ''
  if (recentGames.length > 0) {
    const outcome = (g: typeof recentGames[0]) =>
      (g.homeTeamId === teamId ? (g.homeScore ?? 0) >= (g.awayScore ?? 0) : (g.awayScore ?? 0) >= (g.homeScore ?? 0))
        ? 'W' : 'L'
    const first = outcome(recentGames[0])
    let count = 0
    for (const g of recentGames) {
      if (outcome(g) === first) count++
      else break
    }
    streakStr = `${first}${count}`
  }

  return (
    <div>
      <div className="page-heading-row">
        <h2 className="page-heading">{metrics.teamName}</h2>
        {streakStr && (
          <span style={{
            fontSize: '12px',
            fontWeight: 600,
            fontFamily: 'var(--font-sans)',
            color: streakStr.startsWith('W') ? 'var(--color-metric-pos)' : 'var(--color-metric-neg)',
          }}>
            {streakStr}
          </span>
        )}
      </div>

      {/* Stat summary boxes */}
      <div className="stat-boxes">
        <div className="stat-box">
          <div className="stat-box-label">Net AdjR (pace)</div>
          <div className="stat-box-value" style={{ color: metrics.netAdjRPerGame >= 0 ? 'var(--color-metric-pos)' : 'var(--color-metric-neg)' }}>
            {(metrics.netAdjRPerGame >= 0 ? '+' : '')}{metrics.netAdjRPerGame.toFixed(2)}
          </div>
          <div className="stat-box-sub">Rank: #{rank}</div>
        </div>
        <div className="stat-box">
          <div className="stat-box-label">Off WAR (pace)</div>
          <div className="stat-box-value">{metrics.offWarPerGame.toFixed(2)}</div>
          <div className="stat-box-sub">W-L: {metrics.wins}-{metrics.losses}</div>
        </div>
        <div className="stat-box">
          <div className="stat-box-label">Pit WAR (pace)</div>
          <div className="stat-box-value">{metrics.pitWarPerGame.toFixed(2)}</div>
          <div className="stat-box-sub">RD/G: {(metrics.actualRdPerGame >= 0 ? '+' : '')}{metrics.actualRdPerGame.toFixed(2)}</div>
        </div>
      </div>

      <div className="section-label">Regulars</div>
      <BatterTable batters={regulars} variant="regulars" />

      <div className="section-label">Bench</div>
      <BatterTable batters={bench} variant="bench" />

      <div className="section-label">Starting Rotation</div>
      <StarterTable starters={rotation} />

      <div className="section-label">Bullpen</div>
      <StarterTable starters={bullpen} />

      <div className="section-label">Recent Results</div>
      {recentGames.length === 0 ? (
        <p style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>No recent results yet.</p>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th className="th-left">Date</th>
              <th className="th-left">Opponent</th>
              <th>Score</th>
              <th>Result</th>
            </tr>
          </thead>
          <tbody>
            {recentGames.map((game, i) => {
              const isHome = game.homeTeamId === teamId
              const opponentAbbrev = isHome ? game.awayTeamAbbreviation : game.homeTeamAbbreviation
              const opponentName = isHome ? game.awayTeamName : game.homeTeamName
              const myScore = isHome ? (game.homeScore ?? 0) : (game.awayScore ?? 0)
              const theirScore = isHome ? (game.awayScore ?? 0) : (game.homeScore ?? 0)
              const won = myScore > theirScore
              return (
                <tr key={game.gameId} className={i % 2 === 1 ? 'row-odd' : 'row-even'}>
                  <td className="td-left td-muted">{game.gameDate}</td>
                  <td className="td-left">
                    {isHome ? 'vs' : '@'}{' '}
                    <Link href={`/teams/${opponentAbbrev.toLowerCase()}`} className="table-link">
                      {opponentName}
                    </Link>
                  </td>
                  <td className="td-muted">{myScore}–{theirScore}</td>
                  <td className={won ? 'td-metric-pos' : 'td-metric-neg'} style={{ fontWeight: 600 }}>
                    {won ? 'W' : 'L'}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}

      <div className="section-label">Upcoming Schedule</div>
      {upcomingGames.length === 0 ? (
        <p style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>No upcoming games found.</p>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th className="th-left">Date</th>
              <th className="th-left">Opponent</th>
              <th>Time</th>
              <th>Matchup</th>
            </tr>
          </thead>
          <tbody>
            {upcomingGames.map((game, i) => {
              const isHome = game.homeTeamId === teamId
              const opponentAbbrev = isHome ? game.awayTeamAbbreviation : game.homeTeamAbbreviation
              const opponentName = isHome ? game.awayTeamName : game.homeTeamName
              return (
                <tr key={game.gameId} className={i % 2 === 1 ? 'row-alt' : ''}>
                  <td className="td-left">{game.gameDate}</td>
                  <td className="td-left">
                    {isHome ? 'vs' : '@'}{' '}
                    <Link href={`/teams/${opponentAbbrev}`} className="table-link">
                      {opponentName}
                    </Link>
                  </td>
                  <td>{game.gameTime}</td>
                  <td>
                    <Link href={`/matchup/${game.gameId}`} className="table-link-action">
                      Matchup →
                    </Link>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </div>
  )
}
