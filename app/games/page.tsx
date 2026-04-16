import Link from 'next/link'
import { fetchScheduleForDate, fetchAllTeamBattingStats, fetchAllTeamPitchingStats, fetchStandings } from '@/lib/mlb-api'
import { buildTeamMetrics } from '@/lib/metrics'
import { HOME_FIELD_ADVANTAGE_RUNS } from '@/lib/constants'
import type { TeamMetrics } from '@/lib/types'

const cardStyle: React.CSSProperties = {
  border: '1px solid #ddd',
  padding: '10px 12px',
  marginBottom: '6px',
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  fontFamily: 'Arial, sans-serif',
  fontSize: '12px',
}

export default async function GamesPage() {
  const today = new Date().toISOString().slice(0, 10)

  const [games, allBatting, allPitching, standings] = await Promise.all([
    fetchScheduleForDate(today),
    fetchAllTeamBattingStats(),
    fetchAllTeamPitchingStats(),
    fetchStandings(),
  ])

  // Build metrics map: teamId -> TeamMetrics
  // (a team may be absent if the API returned no stats for it yet this season)
  const metricsMap = new Map<number, TeamMetrics>()
  for (const batting of allBatting) {
    const pitching = allPitching.find(p => p.teamId === batting.teamId)
    if (!pitching) continue
    const record = standings[batting.teamId] ?? { wins: 0, losses: 0 }
    const m = buildTeamMetrics(batting, pitching, record.wins, record.losses, pitching.earnedRunAverage)
    metricsMap.set(batting.teamId, m)
  }

  return (
    <div style={{ fontFamily: 'Arial, sans-serif' }}>
      <h2 style={{ fontSize: '14px', fontWeight: 700, margin: '10px 0 8px' }}>
        Today&apos;s Games — {today}
      </h2>
      {games.length === 0 && (
        <p style={{ fontSize: '12px', color: '#888' }}>No games scheduled today.</p>
      )}
      {games.map((game) => {
        const home = metricsMap.get(game.homeTeamId)
        const away = metricsMap.get(game.awayTeamId)
        const homeAdj = (home?.netAdjRPerGame ?? 0) + HOME_FIELD_ADVANTAGE_RUNS
        const awayAdj = away?.netAdjRPerGame ?? 0
        const projRd = homeAdj - awayAdj
        const favored = projRd >= 0
          ? `${game.homeTeamAbbreviation} +${projRd.toFixed(2)}`
          : `${game.awayTeamAbbreviation} +${Math.abs(projRd).toFixed(2)}`

        return (
          <div key={game.gameId} style={cardStyle}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
              <div style={{ textAlign: 'center', minWidth: '56px' }}>
                <Link href={`/teams/${game.awayTeamAbbreviation}`} style={{ fontWeight: 700, color: '#00c', textDecoration: 'none' }}>
                  {game.awayTeamAbbreviation}
                </Link>
                <div style={{ fontSize: '11px', color: away && away.netAdjRPerGame >= 0 ? '#006600' : '#cc0000' }}>
                  {away ? (away.netAdjRPerGame >= 0 ? '+' : '') + away.netAdjRPerGame.toFixed(2) : '—'}
                </div>
              </div>
              <div style={{ color: '#888' }}>@ {game.gameTime}</div>
              <div style={{ textAlign: 'center', minWidth: '56px' }}>
                <Link href={`/teams/${game.homeTeamAbbreviation}`} style={{ fontWeight: 700, color: '#00c', textDecoration: 'none' }}>
                  {game.homeTeamAbbreviation}
                </Link>
                <div style={{ fontSize: '11px', color: home && home.netAdjRPerGame >= 0 ? '#006600' : '#cc0000' }}>
                  {home ? (home.netAdjRPerGame >= 0 ? '+' : '') + home.netAdjRPerGame.toFixed(2) : '—'}
                </div>
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '11px', color: '#888' }}>Projected</div>
              <div style={{ fontSize: '14px', fontWeight: 700, color: '#444' }}>{favored}</div>
              <Link href={`/matchup/${game.gameId}`} style={{ fontSize: '11px', color: '#00c', textDecoration: 'none' }}>
                Full Matchup →
              </Link>
            </div>
          </div>
        )
      })}
    </div>
  )
}
