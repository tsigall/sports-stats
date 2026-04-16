import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
  fetchAllTeamBattingStats,
  fetchAllTeamPitchingStats,
  fetchStandings,
  fetchTeamSchedule,
  fetchTeamStartingPitchers,
  TEAM_IDS,
} from '@/lib/mlb-api'
import { buildTeamMetrics } from '@/lib/metrics'
import StarterTable from '@/components/StarterTable'
import type { TeamMetrics } from '@/lib/types'

interface Props {
  params: Promise<{ team: string }>
}

const label: React.CSSProperties = { fontSize: '10px', color: '#666', textTransform: 'uppercase', letterSpacing: '1px' }
const statBox: React.CSSProperties = { border: '1px solid #ddd', padding: '10px', textAlign: 'center', flex: 1 }
const th: React.CSSProperties = { padding: '4px 8px', fontSize: '11px', background: '#e8e8e8', borderBottom: '1px solid #999', textAlign: 'left' }
const td: React.CSSProperties = { padding: '3px 8px', fontSize: '12px', borderBottom: '1px solid #eee' }

export default async function TeamPage({ params }: Props) {
  const { team: abbrev } = await params
  const teamAbbrev = abbrev.toUpperCase()
  const teamId = TEAM_IDS[teamAbbrev]
  if (!teamId) notFound()

  const [allBatting, allPitching, standings, schedule, starters] = await Promise.all([
    fetchAllTeamBattingStats(),
    fetchAllTeamPitchingStats(),
    fetchStandings(),
    fetchTeamSchedule(teamId),
    fetchTeamStartingPitchers(teamId),
  ])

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

  return (
    <div style={{ fontFamily: 'Arial, sans-serif' }}>
      <h2 style={{ fontSize: '15px', fontWeight: 700, margin: '10px 0 8px' }}>
        {metrics.teamName}
      </h2>

      {/* Stat summary boxes */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
        <div style={statBox}>
          <div style={label}>Net AdjR/G</div>
          <div style={{ fontSize: '26px', fontWeight: 800, color: metrics.netAdjRPerGame >= 0 ? '#006600' : '#cc0000' }}>
            {(metrics.netAdjRPerGame >= 0 ? '+' : '')}{metrics.netAdjRPerGame.toFixed(2)}
          </div>
          <div style={{ fontSize: '10px', color: '#888' }}>Rank: #{rank}</div>
        </div>
        <div style={statBox}>
          <div style={label}>Off WAR/G</div>
          <div style={{ fontSize: '26px', fontWeight: 800 }}>{metrics.offWarPerGame.toFixed(2)}</div>
          <div style={{ fontSize: '10px', color: '#888' }}>W-L: {metrics.wins}-{metrics.losses}</div>
        </div>
        <div style={statBox}>
          <div style={label}>Pit WAR/G</div>
          <div style={{ fontSize: '26px', fontWeight: 800 }}>{metrics.pitWarPerGame.toFixed(2)}</div>
          <div style={{ fontSize: '10px', color: '#888' }}>RD/G: {(metrics.actualRdPerGame >= 0 ? '+' : '')}{metrics.actualRdPerGame.toFixed(2)}</div>
        </div>
      </div>

      {/* Starting rotation */}
      <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: '#444', marginBottom: '4px' }}>
        Starting Rotation
      </div>
      <StarterTable starters={starters} />

      {/* Upcoming schedule */}
      <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: '#444', margin: '16px 0 4px' }}>
        Upcoming Schedule
      </div>
      {upcomingGames.length === 0 ? (
        <p style={{ fontSize: '12px', color: '#888' }}>No upcoming games found.</p>
      ) : (
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
          <thead>
            <tr>
              <th style={th}>Date</th>
              <th style={th}>Opponent</th>
              <th style={th}>Time</th>
              <th style={{ ...th, textAlign: 'center' }}>Matchup</th>
            </tr>
          </thead>
          <tbody>
            {upcomingGames.map((game, i) => {
              const isHome = game.homeTeamId === teamId
              const opponentAbbrev = isHome ? game.awayTeamAbbreviation : game.homeTeamAbbreviation
              const opponentName = isHome ? game.awayTeamName : game.homeTeamName
              return (
                <tr key={game.gameId} style={{ background: i % 2 === 1 ? '#f5f5f5' : '#fff' }}>
                  <td style={td}>{game.gameDate}</td>
                  <td style={td}>
                    {isHome ? 'vs' : '@'}{' '}
                    <Link href={`/teams/${opponentAbbrev}`} style={{ color: '#00c', textDecoration: 'none' }}>
                      {opponentName}
                    </Link>
                  </td>
                  <td style={td}>{game.gameTime}</td>
                  <td style={{ ...td, textAlign: 'center' }}>
                    <Link href={`/matchup/${game.gameId}`} style={{ color: '#00c', textDecoration: 'none', fontSize: '11px' }}>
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
