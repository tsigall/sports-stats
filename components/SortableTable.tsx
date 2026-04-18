'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import type { TeamMetrics } from '@/lib/types'

type SortKey = keyof Pick<TeamMetrics, 'netAdjRPerGame' | 'offWarPerGame' | 'pitWarPerGame' | 'actualRdPerGame' | 'wins' | 'pythWins'>

interface Props {
  teams: TeamMetrics[]
}

const METRICS: { key: Exclude<SortKey, 'wins'>; label: string; divide?: boolean }[] = [
  { key: 'netAdjRPerGame', label: 'Net AdjR (pace)', divide: true },
  { key: 'offWarPerGame',  label: 'Off WAR (pace)',  divide: true },
  { key: 'pitWarPerGame',  label: 'Pit WAR (pace)' },
  { key: 'actualRdPerGame', label: 'RD/G',           divide: true },
]

function fmtSigned(n: number): string {
  return (n >= 0 ? '+' : '') + n.toFixed(2)
}

function computeRanks(teams: TeamMetrics[], key: SortKey): Map<number, number> {
  const sorted = [...teams].sort((a, b) => b[key] - a[key])
  const ranks = new Map<number, number>()
  sorted.forEach((t, i) => ranks.set(t.teamId, i + 1))
  return ranks
}

export default function SortableTable({ teams }: Props) {
  const [sortKey, setSortKey] = useState<SortKey>('netAdjRPerGame')

  const sorted = useMemo(
    () => [...teams].sort((a, b) => b[sortKey] - a[sortKey]),
    [teams, sortKey]
  )

  const ranks = useMemo(() => {
    const result: Record<string, Map<number, number>> = {}
    for (const m of METRICS) result[m.key] = computeRanks(teams, m.key)
    result['wins'] = computeRanks(teams, 'wins')
    result['pythWins'] = computeRanks(teams, 'pythWins')
    return result
  }, [teams])

  return (
    <table className="data-table">
      <thead>
        <tr>
          <th style={{ width: '24px' }}>#</th>
          <th className="th-left">Team</th>
          <th
            className={`th-sortable th-divide${sortKey === 'wins' ? ' th-active' : ''}`}
            onClick={() => setSortKey('wins')}
          >
            W-L
          </th>
          <th
            className={`th-sortable${sortKey === 'pythWins' ? ' th-active' : ''}`}
            onClick={() => setSortKey('pythWins')}
          >
            xW-xL
          </th>
          {METRICS.map(m => (
            <th
              key={m.key}
              colSpan={2}
              className={`th-sortable${m.divide ? ' th-divide' : ''}${sortKey === m.key ? ' th-active' : ''}`}
              onClick={() => setSortKey(m.key)}
            >
              {m.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {sorted.map((team, i) => (
          <tr key={team.teamId} className={i % 2 === 1 ? 'row-alt' : ''}>
            <td className="td-muted">{i + 1}</td>
            <td className="td-left td-primary">
              <Link href={`/teams/${team.abbreviation}`} className="table-link">
                {team.teamName}
              </Link>
            </td>
            <td className="td-divide">{team.wins}-{team.losses}</td>
            <td className="td-muted">{team.pythWins.toFixed(1)}-{(team.gamesPlayed - team.pythWins).toFixed(1)}</td>
            {METRICS.map(m => (
              <>
                <td key={m.key} className={m.divide ? 'td-divide' : ''}>
                  {fmtSigned(team[m.key])}
                </td>
                <td key={`${m.key}-rank`} className="rank-badge">
                  {ranks[m.key].get(team.teamId)}
                </td>
              </>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
