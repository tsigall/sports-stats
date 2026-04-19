'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import type { TeamMetrics } from '@/lib/types'

type SortKey = keyof Pick<TeamMetrics, 'netAdjRPerGame' | 'offWarPerGame' | 'pitWarPerGame' | 'actualRdPerGame' | 'wins' | 'losses' | 'pythWins'> | 'luck'

interface Props {
  teams: TeamMetrics[]
  divisionMap: Record<number, string>
}

const METRICS: { key: Exclude<SortKey, 'wins' | 'losses' | 'pythWins'>; label: string; tooltip: string; divide?: boolean }[] = [
  { key: 'netAdjRPerGame', label: 'Net AdjR/162', tooltip: 'Park-adjusted wins above replacement per game — offense + pitching combined. Higher is better.', divide: true },
  { key: 'offWarPerGame',  label: 'Off WAR/162',  tooltip: 'Offensive WAR per game: park-adjusted wOBA-based runs above average, converted to wins.', divide: true },
  { key: 'pitWarPerGame',  label: 'Pit WAR/162',  tooltip: 'Pitching WAR per game: FIP-based wins above replacement, park-adjusted.' },
  { key: 'actualRdPerGame', label: 'RD/G',           tooltip: 'Actual run differential per game (runs scored minus runs allowed).', divide: true },
  { key: 'luck',            label: 'Luck',            tooltip: 'Wins minus Pythagorean expected wins. Positive = winning more games than run differential predicts. Negative = underperforming.', divide: true },
]

function fmtSigned(n: number): string {
  return (n >= 0 ? '+' : '') + n.toFixed(2)
}

function luckOf(t: TeamMetrics): number {
  return t.gamesPlayed > 0 ? t.wins - t.pythWins : 0
}

function teamVal(t: TeamMetrics, key: SortKey): number {
  if (key === 'luck') return luckOf(t)
  return t[key as keyof TeamMetrics] as number
}

function computeRanks(teams: TeamMetrics[], key: SortKey, desc = true): Map<number, number> {
  const sorted = [...teams].sort((a, b) => desc ? teamVal(b, key) - teamVal(a, key) : teamVal(a, key) - teamVal(b, key))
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
    () => [...teams].sort((a, b) => sortDesc ? teamVal(b, sortKey) - teamVal(a, sortKey) : teamVal(a, sortKey) - teamVal(b, sortKey)),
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
    <div className="table-scroll">
    <table className="data-table">
      <thead>
        <tr>
          <th colSpan={3} style={{ borderBottom: 'none' }} />
          <th colSpan={3} style={{ ...groupHeaderStyle, borderBottom: 'none' }}>Record</th>
          <th colSpan={1} style={{ ...groupHeaderStyle, borderBottom: 'none' }}>Performance</th>
          <th colSpan={1} style={{ ...groupHeaderStyle, borderBottom: 'none' }} />
          <th colSpan={1} style={{ ...groupHeaderStyle, borderBottom: 'none' }} />
          <th colSpan={1} style={{ ...groupHeaderStyle, borderBottom: 'none' }} />
          <th colSpan={1} style={{ ...groupHeaderStyle, borderBottom: 'none' }} />
        </tr>
        <tr>
          <th className="col-sticky-rank" style={{ width: '28px' }}>#</th>
          <th className="col-sticky-team th-left">Team</th>
          <th style={{ fontSize: '10px', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.8px', color: 'var(--color-text-muted)', textAlign: 'center', borderBottom: '2px solid var(--color-text-primary)', whiteSpace: 'nowrap' }}>Div</th>
          <th className={thClass('wins', true)} title="Sort by wins or losses">
            <button className={`sort-link-btn${sortKey === 'wins' ? ' active' : ''}`} onClick={(e) => { e.stopPropagation(); handleSort('wins') }}>W</button>
            {'-'}
            <button className={`sort-link-btn${sortKey === 'losses' ? ' active' : ''}`} onClick={(e) => { e.stopPropagation(); handleSort('losses') }}>L</button>
          </th>
          <th className={thClass('pythWins')} title="Pythagorean expected W-L based on run differential" onClick={() => handleSort('pythWins')}>xW-xL</th>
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
            <td className="col-sticky-rank td-muted">{i + 1}</td>
            <td className="col-sticky-team td-left td-primary" style={{ fontFamily: 'Georgia, serif' }}>
              <Link href={`/teams/${team.abbreviation}`} className="table-link">
                {team.nickname}
              </Link>
            </td>
            <td className="td-muted" style={{ whiteSpace: 'nowrap' }}>{divisionMap[team.teamId] ?? ''}</td>
            <td className="td-divide">{team.wins}-{team.losses}</td>
            <td className="td-muted">{team.pythWins.toFixed(1)}-{(team.gamesPlayed - team.pythWins).toFixed(1)}</td>
            {METRICS.map(m => {
              const val = teamVal(team, m.key)
              const rank = ranks[m.key]?.get(team.teamId)
              const isLuck = m.key === 'luck'
              return (
                <td key={m.key} className={m.divide ? 'td-divide' : ''} style={{ whiteSpace: 'nowrap', textAlign: 'right', paddingRight: '8px' }}>
                  <span style={isLuck && val > 0.5 ? { color: 'var(--color-metric-pos)' } : isLuck && val < -0.5 ? { color: 'var(--color-metric-neg)' } : undefined}>
                    {isLuck ? (val >= 0 ? '+' : '') + val.toFixed(1) : fmtSigned(val)}
                  </span>
                  <span style={{ fontSize: '10px', color: 'var(--color-text-muted)', marginLeft: '4px' }}>
                    {rank}
                  </span>
                </td>
              )
            })}
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  )
}
