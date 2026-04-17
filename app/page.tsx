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
      <div className="page-heading-row">
        <h2 className="page-heading">2026 MLB Team Rankings</h2>
        <span className="page-heading-hint">Sort by any column</span>
      </div>
      <SortableTable teams={teams} />
    </div>
  )
}
