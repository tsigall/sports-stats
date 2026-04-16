import { fetchAllTeamBattingStats, fetchAllTeamPitchingStats, fetchStandings } from '@/lib/mlb-api'
import { buildTeamMetrics } from '@/lib/metrics'
import SortableTable from '@/components/SortableTable'
import type { TeamMetrics } from '@/lib/types'

export default async function RankingsPage() {
  const [allBatting, allPitching, standings] = await Promise.all([
    fetchAllTeamBattingStats(),
    fetchAllTeamPitchingStats(),
    fetchStandings(),
  ])

  const teams: TeamMetrics[] = []
  for (const batting of allBatting) {
    const pitching = allPitching.find(p => p.teamId === batting.teamId)
    if (!pitching) continue
    const record = standings[batting.teamId] ?? { wins: 0, losses: 0 }
    teams.push(buildTeamMetrics(batting, pitching, record.wins, record.losses, pitching.earnedRunAverage))
  }

  return (
    <div>
      <h2 style={{ fontSize: '14px', fontWeight: 700, margin: '10px 0 4px', fontFamily: 'Arial, sans-serif' }}>
        2026 MLB Team Rankings
      </h2>
      <p style={{ fontSize: '11px', color: '#666', margin: '0 0 8px', fontFamily: 'Arial, sans-serif' }}>
        Sort by any column header. Click a team name for full breakdown.
      </p>
      <SortableTable teams={teams} />
    </div>
  )
}
