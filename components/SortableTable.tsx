'use client'

import { useState } from 'react'
import Link from 'next/link'
import type { TeamMetrics } from '@/lib/types'

type SortKey = keyof Pick<TeamMetrics, 'netAdjRPerGame' | 'offWarPerGame' | 'pitWarPerGame' | 'actualRdPerGame' | 'wins'>

interface Props {
  teams: TeamMetrics[]
}

const HEADERS: { key: SortKey; label: string }[] = [
  { key: 'netAdjRPerGame', label: 'Net AdjR/G' },
  { key: 'offWarPerGame',  label: 'Off WAR/G' },
  { key: 'pitWarPerGame',  label: 'Pit WAR/G' },
  { key: 'actualRdPerGame', label: 'RD/G' },
]

function fmtSigned(n: number): string {
  return (n >= 0 ? '+' : '') + n.toFixed(2)
}

export default function SortableTable({ teams }: Props) {
  const [sortKey, setSortKey] = useState<SortKey>('netAdjRPerGame')

  const sorted = [...teams].sort((a, b) => b[sortKey] - a[sortKey])

  return (
    <table className="data-table">
      <thead>
        <tr>
          <th className="th-left" style={{ width: '28px' }}>#</th>
          <th className="th-left">Team</th>
          <th
            className={`th-sortable${sortKey === 'wins' ? ' th-active' : ''}`}
            onClick={() => setSortKey('wins')}
          >
            W-L
          </th>
          {HEADERS.map(h => (
            <th
              key={h.key}
              className={`th-sortable${sortKey === h.key ? ' th-active' : ''}`}
              onClick={() => setSortKey(h.key)}
            >
              {h.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {sorted.map((team, i) => (
          <tr key={team.teamId} className={i % 2 === 1 ? 'row-alt' : ''}>
            <td className="td-muted">{i + 1}</td>
            <td className="td-left">
              <Link href={`/teams/${team.abbreviation}`} className="table-link">
                {team.teamName}
              </Link>
            </td>
            <td>{team.wins}-{team.losses}</td>
            <td className={team.netAdjRPerGame >= 0 ? 'td-metric-pos' : 'td-metric-neg'}>
              {fmtSigned(team.netAdjRPerGame)}
            </td>
            <td>{team.offWarPerGame.toFixed(2)}</td>
            <td>{team.pitWarPerGame.toFixed(2)}</td>
            <td>{fmtSigned(team.actualRdPerGame)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
