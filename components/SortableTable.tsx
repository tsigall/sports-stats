'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import type { TeamMetrics } from '@/lib/types'

type SortKey = keyof Pick<TeamMetrics, 'netAdjRPerGame' | 'offWarPerGame' | 'pitWarPerGame' | 'actualRdPerGame' | 'wins' | 'losses' | 'pythWins'>

interface Props {
  teams: TeamMetrics[]
  divisionMap: Record<number, string>
}

const METRICS: { key: Exclude<SortKey, 'wins' | 'losses' | 'pythWins'>; label: string; tooltip: string; divide?: boolean }[] = [
  { key: 'netAdjRPerGame', label: 'Net AdjR (pace)', tooltip: 'Park-adjusted wins above replacement per game — offense + pitching combined. Higher is better.', divide: true },
  { key: 'offWarPerGame',  label: 'Off WAR (pace)',  tooltip: 'Offensive WAR per game: park-adjusted wOBA-based runs above average, converted to wins.', divide: true },
  { key: 'pitWarPerGame',  label: 'Pit WAR (pace)',  tooltip: 'Pitching WAR per game: FIP-based wins above replacement, park-adjusted.' },
  { key: 'actualRdPerGame', label: 'RD/G',           tooltip: 'Actual run differential per game (runs scored minus runs allowed).', divide: true },
]

function fmtSigned(n: number): string {
  return (n >= 0 ? '+' : '') + n.toFixed(2)
}

function computeRanks(teams: TeamMetrics[], key: SortKey, desc = true): Map<number, number> {
  const sorted = [...teams].sort((a, b) => desc ? b[key] - a[key] : a[key] - b[key])
  const ranks = new Map<number, number>()
  sorted.forEach((t, i) => ranks.set(t.teamId, i + 1))
  return ranks
}

export default function SortableTable({ teams, divisionMap }: Props) {
  const [sortKey, setSortKey] = useState<SortKey>('netAdjRPerGame')
  const [sortDesc, setSortDesc] = useState(true)

  function handleSort(key: SortKey) {
    if (sortKey === key) setSortDesc(d => !d)
    else { setSortKey(key); setSortDesc(key !== 'losses') }
  }

  const sorted = useMemo(
    () => [...teams].sort((a, b) => sortDesc ? b[sortKey] - a[sortKey] : a[sortKey] - b[sortKey]),
    [teams, sortKey, sortDesc]
  )

  const ranks = useMemo(() => {
    const result: Record<string, Map<number, number>> = {}
    for (const m of METRICS) result[m.key] = computeRanks(teams, m.key)
    result['wins']     = computeRanks(teams, 'wins')
    result['losses']   = computeRanks(teams, 'losses', false)
    result['pythWins'] = computeRanks(teams, 'pythWins')
    return result
  }, [teams])

  function thClass(key: SortKey, divide?: boolean) {
    return `th-sortable${divide ? ' th-divide' : ''}${sortKey === key ? ' th-active' : ''}`
  }

  const groupHeaderStyle = {
    textAlign: 'center' as const,
    fontSize: '9px',
    letterSpacing: '1px',
    color: 'var(--color-text-muted)',
    borderBottom: 'none',
    paddingBottom: 0,
    fontWeight: 500,
    textTransform: 'uppercase' as const,
  }

  return (
    <table className="data-table">
      <thead>
        <tr>
          <th colSpan={3} style={{ borderBottom: 'none' }} />
          <th colSpan={3} className="th-divide" style={groupHeaderStyle}>Record</th>
          <th colSpan={1} className="th-divide" style={groupHeaderStyle}>Performance</th>
          <th colSpan={1} style={groupHeaderStyle} />
          <th colSpan={1} style={groupHeaderStyle} />
          <th colSpan={1} className="th-divide" style={groupHeaderStyle} />
        </tr>
        <tr>
          <th style={{ width: '24px' }}>#</th>
          <th className="th-left">Team</th>
          <th style={{ fontSize: '10px', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.8px', color: 'var(--color-text-muted)', textAlign: 'center', borderBottom: '2px solid var(--color-text-primary)', whiteSpace: 'nowrap' }}>Div</th>
          <th className={thClass('wins', true)} title="Sort by wins or losses">
            <button className={`sort-link-btn${sortKey === 'wins' ? ' active' : ''}`} onClick={(e) => { e.stopPropagation(); handleSort('wins') }}>W</button>
            {'-'}
            <button className={`sort-link-btn${sortKey === 'losses' ? ' active' : ''}`} onClick={(e) => { e.stopPropagation(); handleSort('losses') }}>L</button>
          </th>
          <th className={thClass('pythWins')} title="Pythagorean expected W-L based on run differential" onClick={() => handleSort('pythWins')}>xW-xL</th>
          <th className={thClass('netAdjRPerGame')} title="Projected W-L from WAR: 47 wins (replacement level) + Net AdjR pace" onClick={() => handleSort('netAdjRPerGame')}>Proj W-L</th>
          {METRICS.map(m => (
            <th
              key={m.key}
              className={thClass(m.key, m.divide)}
              title={m.tooltip}
              onClick={() => handleSort(m.key)}
            >
              {m.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {sorted.map((team, i) => (
          <tr key={team.teamId} className={i % 2 === 1 ? 'row-odd' : 'row-even'}>
            <td className="td-muted">{i + 1}</td>
            <td className="td-left td-primary" style={{ fontFamily: 'Georgia, serif' }}>
              <Link href={`/teams/${team.abbreviation}`} className="table-link">
                {team.nickname}
              </Link>
            </td>
            <td className="td-muted">{divisionMap[team.teamId] ?? ''}</td>
            <td className="td-divide">{team.wins}-{team.losses}</td>
            <td className="td-muted">{team.pythWins.toFixed(1)}-{(team.gamesPlayed - team.pythWins).toFixed(1)}</td>
            <td className="td-muted">{(() => { const w = Math.min(162, Math.max(0, Math.round(47 + team.netAdjRPerGame))); return `${w}-${162 - w}` })()}</td>
            {METRICS.map(m => (
              <td key={m.key} className={m.divide ? 'td-divide' : ''} style={{ whiteSpace: 'nowrap', textAlign: 'right', paddingRight: '8px' }}>
                {fmtSigned(team[m.key])}
                <span style={{ fontSize: '10px', color: 'var(--color-text-muted)', marginLeft: '4px' }}>
                  {ranks[m.key].get(team.teamId)}
                </span>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
