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

// Shift a YYYY-MM-DD date string by +/- days without timezone issues
function shiftDate(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d + days)
  return [
    dt.getFullYear(),
    String(dt.getMonth() + 1).padStart(2, '0'),
    String(dt.getDate()).padStart(2, '0'),
  ].join('-')
}

// Format YYYY-MM-DD as "Thu Apr 16, 2026"
function formatDateLabel(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
  })
}

interface Props {
  searchParams: Promise<{ date?: string }>
}

export default async function GamesPage({ searchParams }: Props) {
  const { date: dateParam } = await searchParams
  const today = new Date().toISOString().slice(0, 10)
  const date = dateParam ?? today
  const prevDay = shiftDate(date, -1)
  const nextDay = shiftDate(date, +1)
  const isToday = date === today

  const [games, allBatting, allPitching, standings] = await Promise.all([
    fetchScheduleForDate(date),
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

  // Sort by combined team quality — best matchups first
  const sortedGames = [...games].sort((a, b) => {
    const aScore = (metricsMap.get(a.homeTeamId)?.netAdjRPerGame ?? 0) +
                   (metricsMap.get(a.awayTeamId)?.netAdjRPerGame ?? 0)
    const bScore = (metricsMap.get(b.homeTeamId)?.netAdjRPerGame ?? 0) +
                   (metricsMap.get(b.awayTeamId)?.netAdjRPerGame ?? 0)
    return bScore - aScore
  })

  return (
    <div style={{ fontFamily: 'Arial, sans-serif' }}>
      {/* Date navigation */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', margin: '10px 0 12px' }}>
        <Link
          href={`/games?date=${prevDay}`}
          style={{ fontSize: '12px', color: '#00c', textDecoration: 'none', padding: '3px 8px', border: '1px solid #ddd' }}
        >
          ← Prev
        </Link>
        <h2 style={{ fontSize: '14px', fontWeight: 700, margin: 0 }}>
          {isToday ? 'Today — ' : ''}{formatDateLabel(date)}
        </h2>
        <Link
          href={`/games?date=${nextDay}`}
          style={{ fontSize: '12px', color: '#00c', textDecoration: 'none', padding: '3px 8px', border: '1px solid #ddd' }}
        >
          Next →
        </Link>
        {!isToday && (
          <Link
            href="/games"
            style={{ fontSize: '11px', color: '#888', textDecoration: 'none' }}
          >
            Back to today
          </Link>
        )}
      </div>

      {sortedGames.length === 0 && (
        <p style={{ fontSize: '12px', color: '#888' }}>No games scheduled for this date.</p>
      )}

      {sortedGames.map((game, rank) => {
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
            {/* Game rank badge */}
            <div style={{ fontSize: '10px', color: '#aaa', width: '16px', textAlign: 'center', flexShrink: 0 }}>
              {rank + 1}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '20px', flex: 1, marginLeft: '8px' }}>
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
