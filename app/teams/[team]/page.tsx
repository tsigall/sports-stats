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
  fetchLeaguePlayerRanks,
  TEAM_IDS,
} from '@/lib/mlb-api'
import { buildTeamMetrics } from '@/lib/metrics'
import StarterTable from '@/components/StarterTable'
import BatterTable from '@/components/BatterTable'
import type { TeamMetrics, BatterStats, StarterStats } from '@/lib/types'

interface Props {
  params: Promise<{ team: string }>
}

export async function generateMetadata({ params }: Props) {
  const { team } = await params
  return { title: `${team.toUpperCase()} Team Stats` }
}

function StatBox({
  label,
  value,
  valueColor,
  sub,
  rank,
}: {
  label: string
  value: string
  valueColor?: string
  sub: string
  rank?: number
}) {
  return (
    <div className="stat-box">
      <div className="stat-box-label">{label}</div>
      <div className="stat-box-value" style={valueColor ? { color: valueColor } : undefined}>
        {value}
      </div>
      <div className="stat-box-sub">
        {sub}
        {rank !== undefined && (
          <span style={{ marginLeft: '6px', fontWeight: 600, color: 'var(--color-text-secondary)' }}>
            #{rank}/30
          </span>
        )}
      </div>
    </div>
  )
}

function WhoToWatch({
  topBatter,
  topStarter,
  topReliever,
}: {
  topBatter: BatterStats | null
  topStarter: StarterStats | null
  topReliever: StarterStats | null
}) {
  const players = [
    topBatter && { name: topBatter.batterName, role: 'Top Bat', stat: `${topBatter.oWar.toFixed(1)} oWAR · .${Math.round(topBatter.ops * 1000).toString().padStart(3, '0')} OPS` },
    topStarter && { name: topStarter.pitcherName, role: 'Ace', stat: `${topStarter.war.toFixed(1)} WAR · ${topStarter.fip.toFixed(2)} FIP` },
    topReliever && { name: topReliever.pitcherName, role: 'Key RP', stat: `${topReliever.war.toFixed(1)} WAR · ${topReliever.fip.toFixed(2)} FIP` },
  ].filter(Boolean) as { name: string; role: string; stat: string }[]

  if (players.length === 0) return null

  return (
    <div style={{
      display: 'flex',
      gap: '8px',
      flexWrap: 'wrap',
      margin: '0 0 14px',
      padding: '8px 10px',
      background: 'var(--color-row-alt)',
      borderLeft: '3px solid var(--color-accent)',
    }}>
      <span style={{ fontSize: '10px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.8px', color: 'var(--color-text-muted)', alignSelf: 'center', marginRight: '4px' }}>
        Key Players
      </span>
      {players.map(p => (
        <div key={p.name} style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
          <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--color-text-primary)', fontFamily: 'var(--font-sans)' }}>
            {p.name}
          </span>
          <span style={{ fontSize: '10px', color: 'var(--color-accent)', textTransform: 'uppercase', fontWeight: 600 }}>
            {p.role}
          </span>
          <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
            {p.stat}
          </span>
          <span style={{ fontSize: '10px', color: 'var(--color-border)', marginLeft: '4px' }}>·</span>
        </div>
      ))}
    </div>
  )
}

export default async function TeamPage({ params }: Props) {
  const { team: abbrev } = await params
  const teamAbbrev = abbrev.toUpperCase()
  const teamId = TEAM_IDS[teamAbbrev]
  if (!teamId) notFound()

  const [allBatting, allPitching, standings, schedule, pitchers, batters, recentGames, leagueRanks] = await Promise.all([
    fetchAllTeamBattingStats(),
    fetchAllTeamPitchingStats(),
    fetchStandings(),
    fetchTeamSchedule(teamId),
    fetchTeamPitchers(teamId),
    fetchTeamBatters(teamId, teamAbbrev),
    fetchRecentResults(teamId, 5),
    fetchLeaguePlayerRanks(),
  ])

  // Split pitchers: rotation = GS>=2 && IP>=3; bullpen = everyone else who pitched.
  const rotation = pitchers.filter(p => (p.gamesStarted ?? 0) >= 2 && p.inningsPitched >= 3)
  const allBullpen = pitchers.filter(
    p => !((p.gamesStarted ?? 0) >= 2 && p.inningsPitched >= 3) && (p.gamesPlayed ?? 0) >= 1
  )
  // Tier bullpen: top 4 by WAR with GP >= 5 = key relievers; rest = depth
  const sortedBullpen = [...allBullpen].sort((a, b) => b.war - a.war)
  const keyRelievers = sortedBullpen.filter(p => (p.gamesPlayed ?? 0) >= 5).slice(0, 4)
  const keyRelieversIds = new Set(keyRelievers.map(p => p.pitcherId))
  const bullpenDepth = sortedBullpen.filter(p => !keyRelieversIds.has(p.pitcherId))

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

  // Rank this team among all 30 for Net AdjR, Off WAR, Pit WAR
  const allMetrics: TeamMetrics[] = []
  for (const b of allBatting) {
    const p = allPitching.find(x => x.teamId === b.teamId)
    if (!p) continue
    const r = standings[b.teamId] ?? { wins: 0, losses: 0 }
    allMetrics.push(buildTeamMetrics(b, p, r.wins, r.losses, p.earnedRunAverage))
  }
  const sortedByNet = [...allMetrics].sort((a, b) => b.netAdjRPerGame - a.netAdjRPerGame)
  const rank = sortedByNet.findIndex(m => m.teamId === teamId) + 1
  const offRank = [...allMetrics].sort((a, b) => b.offWarPerGame - a.offWarPerGame).findIndex(m => m.teamId === teamId) + 1
  const pitRank = [...allMetrics].sort((a, b) => b.pitWarPerGame - a.pitWarPerGame).findIndex(m => m.teamId === teamId) + 1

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

  // Key players for "Who to Watch" strip
  const topBatter = regulars.length > 0
    ? [...regulars].sort((a, b) => b.oWar - a.oWar)[0]
    : null
  const topStarter = rotation.length > 0
    ? [...rotation].sort((a, b) => b.war - a.war)[0]
    : null
  const topReliever = keyRelievers.length > 0
    ? keyRelievers[0]
    : (sortedBullpen.length > 0 ? sortedBullpen[0] : null)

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
        <StatBox
          label="Net AdjR/162"
          value={(metrics.netAdjRPerGame >= 0 ? '+' : '') + metrics.netAdjRPerGame.toFixed(2)}
          valueColor={metrics.netAdjRPerGame >= 0 ? 'var(--color-metric-pos)' : 'var(--color-metric-neg)'}
          sub={`W-L: ${metrics.wins}-${metrics.losses}`}
          rank={rank}
        />
        <StatBox
          label="Off WAR/162"
          value={metrics.offWarPerGame.toFixed(2)}
          sub={`RD/G: ${(metrics.actualRdPerGame >= 0 ? '+' : '')}${metrics.actualRdPerGame.toFixed(2)}`}
          rank={offRank}
        />
        <StatBox
          label="Pit WAR/162"
          value={metrics.pitWarPerGame.toFixed(2)}
          sub="Pitching"
          rank={pitRank}
        />
      </div>

      <WhoToWatch topBatter={topBatter} topStarter={topStarter} topReliever={topReliever} />

      <div className="section-label">Regulars</div>
      <BatterTable batters={regulars} variant="regulars" leagueRanks={leagueRanks.batters} />

      <div className="section-label">Bench</div>
      <BatterTable batters={bench} variant="bench" leagueRanks={leagueRanks.batters} />

      <div className="section-label">Starting Rotation</div>
      <StarterTable starters={rotation} leagueRanks={leagueRanks.pitchers} />

      {keyRelievers.length > 0 && (
        <>
          <div className="section-label">Key Relievers</div>
          <StarterTable starters={keyRelievers} leagueRanks={leagueRanks.pitchers} />
        </>
      )}

      {bullpenDepth.length > 0 && (
        <>
          <div className="section-label">Bullpen</div>
          <StarterTable starters={bullpenDepth} leagueRanks={leagueRanks.pitchers} />
        </>
      )}

      {keyRelievers.length === 0 && allBullpen.length > 0 && (
        <>
          <div className="section-label">Bullpen</div>
          <StarterTable starters={allBullpen} leagueRanks={leagueRanks.pitchers} />
        </>
      )}

      <div className="section-label">Recent Results</div>
      {recentGames.length === 0 ? (
        <p style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>No recent results yet.</p>
      ) : (
        <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th className="th-left">Date</th>
              <th className="col-sticky th-left">Opponent</th>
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
                  <td className="col-sticky td-left">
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
        </div>
      )}

      <div className="section-label">Upcoming Schedule</div>
      {upcomingGames.length === 0 ? (
        <p style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>No upcoming games found.</p>
      ) : (
        <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th className="th-left">Date</th>
              <th className="col-sticky th-left">Opponent</th>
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
                <tr key={game.gameId} className={i % 2 === 1 ? 'row-odd' : 'row-even'}>
                  <td className="td-left">{game.gameDate}</td>
                  <td className="col-sticky td-left">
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
        </div>
      )}
    </div>
  )
}
