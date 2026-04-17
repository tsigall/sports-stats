import Link from 'next/link'
import { fetchAllTeamBattingStats, fetchAllTeamPitchingStats, fetchStandingsWithDivisions } from '@/lib/mlb-api'
import { buildTeamMetrics } from '@/lib/metrics'
import type { TeamMetrics } from '@/lib/types'

const DIVISION_LABELS: Record<string, string> = {
  'American League East': 'AL East',
  'American League Central': 'AL Central',
  'American League West': 'AL West',
  'National League East': 'NL East',
  'National League Central': 'NL Central',
  'National League West': 'NL West',
}

const DIVISION_ORDER = ['AL East', 'AL Central', 'AL West', 'NL East', 'NL Central', 'NL West']

interface TeamRow extends TeamMetrics {
  gamesBack: string
}

function fmt(val: number): string {
  return (val >= 0 ? '+' : '') + val.toFixed(2)
}


export default async function DivisionsPage() {
  const [allBatting, allPitching, standings] = await Promise.all([
    fetchAllTeamBattingStats(),
    fetchAllTeamPitchingStats(),
    fetchStandingsWithDivisions(),
  ])

  const divisionMap: Record<string, TeamRow[]> = {}

  for (const batting of allBatting) {
    const pitching = allPitching.find(p => p.teamId === batting.teamId)
    if (!pitching) continue
    const record = standings[batting.teamId]
    if (!record) continue

    const metrics = buildTeamMetrics(batting, pitching, record.wins, record.losses, pitching.earnedRunAverage)
    const label = DIVISION_LABELS[record.divisionName] ?? record.divisionName

    if (!divisionMap[label]) divisionMap[label] = []
    divisionMap[label].push({ ...metrics, gamesBack: record.gamesBack })
  }

  for (const teams of Object.values(divisionMap)) {
    teams.sort((a, b) => b.wins - a.wins || a.losses - b.losses)
  }

  return (
    <div>
      <div className="page-heading-row">
        <h2 className="page-heading">2026 MLB Division Standings</h2>
      </div>
      {DIVISION_ORDER.map(divLabel => {
        const teams = divisionMap[divLabel] ?? []
        return (
          <div key={divLabel}>
            <span className="section-label">{divLabel}</span>
            <table className="data-table">
              <thead>
                <tr>
                  <th className="th-left">Team</th>
                  <th>W</th>
                  <th>L</th>
                  <th>GB</th>
                  <th>Net AdjR/G</th>
                  <th>Off WAR/G</th>
                  <th>Pit WAR/G</th>
                  <th>RD/G</th>
                </tr>
              </thead>
              <tbody>
                {teams.map((team, i) => (
                  <tr key={team.teamId} className={i % 2 === 1 ? 'row-alt' : ''}>
                    <td className="td-left td-primary">
                      <Link href={`/teams/${team.abbreviation.toLowerCase()}`} className="table-link">
                        {team.teamName}
                      </Link>
                    </td>
                    <td>{team.wins}</td>
                    <td>{team.losses}</td>
                    <td>{team.gamesBack}</td>
                    <td className={metricClass(team.netAdjRPerGame)}>{fmt(team.netAdjRPerGame)}</td>
                    <td className={metricClass(team.offWarPerGame)}>{fmt(team.offWarPerGame)}</td>
                    <td className={metricClass(team.pitWarPerGame)}>{fmt(team.pitWarPerGame)}</td>
                    <td className={metricClass(team.actualRdPerGame)}>{fmt(team.actualRdPerGame)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      })}
    </div>
  )
}
