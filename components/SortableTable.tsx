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

const th: React.CSSProperties = {
  padding: '4px 8px', fontSize: '11px', textAlign: 'center',
  background: '#e8e8e8', borderBottom: '1px solid #999', cursor: 'pointer',
  whiteSpace: 'nowrap',
}
const td: React.CSSProperties = { padding: '3px 8px', fontSize: '12px', textAlign: 'center', borderBottom: '1px solid #ddd' }

function fmtSigned(n: number): string {
  return (n >= 0 ? '+' : '') + n.toFixed(2)
}

function metricColor(n: number): string {
  if (n > 0.5) return '#006600'
  if (n > 0)   return '#226622'
  if (n < -0.5) return '#cc0000'
  if (n < 0)   return '#882222'
  return '#444'
}

export default function SortableTable({ teams }: Props) {
  const [sortKey, setSortKey] = useState<SortKey>('netAdjRPerGame')

  const sorted = [...teams].sort((a, b) => b[sortKey] - a[sortKey])

  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', fontFamily: 'Arial, sans-serif' }}>
      <thead>
        <tr>
          <th style={{ ...th, textAlign: 'center', width: '28px' }}>#</th>
          <th style={{ ...th, textAlign: 'left' }}>Team</th>
          <th style={{ ...th, cursor: 'pointer' }} onClick={() => setSortKey('wins')}>W-L</th>
          {HEADERS.map(h => (
            <th
              key={h.key}
              style={{ ...th, fontWeight: sortKey === h.key ? 800 : 400, textDecoration: sortKey === h.key ? 'underline' : 'none' }}
              onClick={() => setSortKey(h.key)}
            >
              {h.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {sorted.map((team, i) => (
          <tr key={team.teamId} style={{ background: i % 2 === 1 ? '#f5f5f5' : '#fff' }}>
            <td style={{ ...td, color: '#666', fontSize: '11px' }}>{i + 1}</td>
            <td style={{ ...td, textAlign: 'left' }}>
              <Link href={`/teams/${team.abbreviation}`} style={{ color: '#00c', textDecoration: 'none' }}>
                {team.teamName}
              </Link>
            </td>
            <td style={td}>{team.wins}-{team.losses}</td>
            <td style={{ ...td, fontWeight: 700, color: metricColor(team.netAdjRPerGame) }}>
              {fmtSigned(team.netAdjRPerGame)}
            </td>
            <td style={td}>{team.offWarPerGame.toFixed(2)}</td>
            <td style={td}>{team.pitWarPerGame.toFixed(2)}</td>
            <td style={td}>{fmtSigned(team.actualRdPerGame)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
