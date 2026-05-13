'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import type { TeamMetrics } from '@/lib/types'

type SortKey = keyof Pick<TeamMetrics, 'netAdjRPerGame' | 'offWarPerGame' | 'pitWarPerGame' | 'actualRdPerGame' | 'wins' | 'losses' | 'pythWins'> | 'luck' | 'winPct' | 'projW'

interface Props {
  teams: TeamMetrics[]
  divisionMap: Record<number, string>
  previousRanks?: Record<number, number>
}

const TEAM_COLORS: Record<string, string> = {
  LAD: '#005A9C', ATL: '#CE1141', NYY: '#1C2B52', BOS: '#BD3039',
  PIT: '#FDB827', MIN: '#D31145', SEA: '#0C2C56', CHC: '#0E3386',
  MIL: '#12284B', DET: '#0C2340', MIA: '#00A3E0', PHI: '#E81828',
  SD:  '#7B4F2E', SDP: '#7B4F2E',
  LAA: '#BA0021', TEX: '#003278', TOR: '#134A8E',
  HOU: '#002D62', NYM: '#002D72', SF:  '#FD5A1E', STL: '#C41E3A',
  CIN: '#C6011F', COL: '#33006F',
  ARI: '#A71930', AZ:  '#A71930',
  OAK: '#003831', ATH: '#003831',
  TB:  '#092C5C', TBR: '#092C5C',
  BAL: '#DF4601', CWS: '#27251F', CHA: '#27251F', KC:  '#004687', KCR: '#004687',
  CLE: '#00385D', WSH: '#AB0003', WAS: '#AB0003',
}

const METRICS: {
  key: Exclude<SortKey, 'wins' | 'losses' | 'pythWins'>
  label: string
  tooltip: string
  divide?: boolean
  showRank?: boolean
}[] = [
  { key: 'netAdjRPerGame', label: 'Net AdjR',  tooltip: 'Park-adjusted wins above replacement per game — offense + pitching combined. Higher is better.', divide: true, showRank: true },
  { key: 'offWarPerGame',  label: 'Off WAR',   tooltip: 'Offensive WAR per game: park-adjusted wOBA-based runs above average, converted to wins.', divide: true, showRank: true },
  { key: 'pitWarPerGame',  label: 'Pit WAR',   tooltip: 'Pitching WAR per game: FIP-based wins above replacement, park-adjusted.', showRank: true },
  { key: 'actualRdPerGame', label: 'RD/G',     tooltip: 'Actual run differential per game (runs scored minus runs allowed).', divide: true },
  { key: 'luck',            label: 'Luck',     tooltip: 'Wins minus Pythagorean expected wins. Positive = winning more games than run differential predicts.', divide: true, showRank: true },
]

function trimZeros(s: string): string {
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s
}

function fmtSigned(n: number): string {
  return (n >= 0 ? '+' : '') + trimZeros(n.toFixed(2))
}

function luckOf(t: TeamMetrics): number {
  return t.gamesPlayed > 0 ? t.wins - t.pythWins : 0
}

function winPctOf(t: TeamMetrics): number {
  return t.gamesPlayed > 0 ? t.wins / t.gamesPlayed : 0
}

function projWOf(t: TeamMetrics): number {
  return Math.round(48 + t.netAdjRPerGame)
}

function computePlayoffProjections(
  teams: TeamMetrics[],
  divisionMap: Record<number, string>,
): Map<number, string> {
  const result = new Map<number, string>()
  const leagues = ['AL', 'NL']

  for (const league of leagues) {
    const leagueTeams = teams.filter(t => (divisionMap[t.teamId] ?? '').startsWith(league))

    // Best team by projW per division
    const divWinners = new Map<string, TeamMetrics>()
    for (const t of leagueTeams) {
      const div = divisionMap[t.teamId]
      if (!div) continue
      const cur = divWinners.get(div)
      if (!cur || projWOf(t) > projWOf(cur)) divWinners.set(div, t)
    }

    // Seed division winners 1–3 by projW
    const sortedDivWinners = [...divWinners.values()].sort((a, b) => projWOf(b) - projWOf(a))
    sortedDivWinners.forEach((t, i) => result.set(t.teamId, `D${i + 1}`))

    const divWinnerIds = new Set(sortedDivWinners.map(t => t.teamId))

    // Wild cards: remaining teams by projW
    leagueTeams
      .filter(t => !divWinnerIds.has(t.teamId))
      .sort((a, b) => projWOf(b) - projWOf(a))
      .forEach((t, i) => result.set(t.teamId, i < 3 ? `WC${i + 1}` : 'Out'))
  }

  return result
}

function teamVal(t: TeamMetrics, key: SortKey): number {
  if (key === 'luck') return luckOf(t)
  if (key === 'winPct') return winPctOf(t)
  if (key === 'projW') return projWOf(t)
  return t[key as keyof TeamMetrics] as number
}


function computeRanks(teams: TeamMetrics[], key: SortKey, desc = true): Map<number, number> {
  const sorted = [...teams].sort((a, b) => desc ? teamVal(b, key) - teamVal(a, key) : teamVal(a, key) - teamVal(b, key))
  const ranks = new Map<number, number>()
  sorted.forEach((t, i) => ranks.set(t.teamId, i + 1))
  return ranks
}

export default function SortableTable({ teams, divisionMap, previousRanks = {} }: Props) {
  const [sortKey, setSortKey] = useState<SortKey>('netAdjRPerGame')
  const [sortDesc, setSortDesc] = useState(true)

  function handleSort(key: SortKey) {
    if (sortKey === key) setSortDesc(d => !d)
    else { setSortKey(key); setSortDesc(key !== 'losses') }
  }

  const playoffProjections = useMemo(
    () => computePlayoffProjections(teams, divisionMap),
    [teams, divisionMap],
  )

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

  const netAdjRRanks = ranks['netAdjRPerGame']
  const hasPrevRanks = Object.keys(previousRanks).length > 0

  function rankChange(teamId: number): number | null {
    if (!hasPrevRanks) return null
    const prev = previousRanks[teamId]
    const curr = netAdjRRanks?.get(teamId)
    if (prev === undefined || curr === undefined) return null
    return prev - curr
  }

  const stickyTh: React.CSSProperties = {
    background: 'var(--color-body-bg)',
    borderBottom: '1px solid var(--color-text-muted)',
    padding: 0,
  }

  function SortBtn({ sortK, label, align = 'right' }: { sortK: SortKey; label: string; align?: 'left' | 'right' | 'center' }) {
    const active = sortKey === sortK
    const indicator = active ? (sortDesc ? ' ▼' : ' ▲') : ''
    return (
      <button
        onClick={() => handleSort(sortK)}
        className="sort-btn"
        style={{
          background: 'none',
          border: 'none',
          width: '100%',
          textAlign: align,
          padding: align === 'left' ? '5px 8px' : '5px 8px 5px 4px',
          fontSize: '10px',
          fontWeight: 600,
          fontFamily: 'var(--font-sans)',
          textTransform: 'uppercase',
          letterSpacing: '0.9px',
          color: active ? 'var(--color-accent)' : 'var(--color-text-muted)',
          cursor: 'pointer',
          whiteSpace: 'nowrap',
        }}
      >
        {label}{indicator}
      </button>
    )
  }

  return (
    <div className="table-scroll">
      <table className="data-table" style={{ width: 'auto', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th style={{ ...stickyTh, width: '1px', textAlign: 'center' }} className="col-sticky-rank">
              <SortBtn sortK="wins" label="#" align="center" />
            </th>
            <th style={{ ...stickyTh }} className="col-sticky-team">
              <SortBtn sortK="wins" label="Team" align="left" />
            </th>
            <th style={{ ...stickyTh, width: '1px', borderLeft: '1px solid var(--color-border)' }}>
              <div style={{ display: 'flex', justifyContent: 'center', gap: '2px' }}>
                <button
                  onClick={() => handleSort('wins')}
                  className="sort-btn"
                  style={{
                    background: 'none', border: 'none', cursor: 'pointer', padding: '5px 4px',
                    fontSize: '10px', fontWeight: 600, fontFamily: 'var(--font-sans)',
                    textTransform: 'uppercase', letterSpacing: '0.9px',
                    color: sortKey === 'wins' ? 'var(--color-accent)' : 'var(--color-text-muted)',
                    whiteSpace: 'nowrap',
                  }}
                >W{sortKey === 'wins' ? (sortDesc ? ' ▼' : ' ▲') : ''}</button>
                <span style={{ color: 'var(--color-text-muted)', fontSize: '10px', alignSelf: 'center' }}>–</span>
                <button
                  onClick={() => handleSort('losses')}
                  className="sort-btn"
                  style={{
                    background: 'none', border: 'none', cursor: 'pointer', padding: '5px 4px',
                    fontSize: '10px', fontWeight: 600, fontFamily: 'var(--font-sans)',
                    textTransform: 'uppercase', letterSpacing: '0.9px',
                    color: sortKey === 'losses' ? 'var(--color-accent)' : 'var(--color-text-muted)',
                    whiteSpace: 'nowrap',
                  }}
                >L{sortKey === 'losses' ? (sortDesc ? ' ▼' : ' ▲') : ''}</button>
              </div>
            </th>
            <th style={{ ...stickyTh, width: '1px' }} title="Win percentage (W / G)">
              <SortBtn sortK="winPct" label="W%" />
            </th>
            <th style={{ ...stickyTh, width: '1px', borderLeft: '1px solid var(--color-border)' }} title="Pythagorean wins projected to 162 games (based on run differential, not actual W-L)">
              <SortBtn sortK="projW" label="Proj W" />
            </th>
            <th style={{ ...stickyTh, width: '1px' }} title="Projected playoff seeding based on Proj W: D1–D3 = division winners, WC1–WC3 = wild cards">
              <div style={{ padding: '5px 8px', fontSize: '10px', fontWeight: 600, fontFamily: 'var(--font-sans)', textTransform: 'uppercase', letterSpacing: '0.9px', color: 'var(--color-text-muted)', whiteSpace: 'nowrap', textAlign: 'center' }}>
                Playoff
              </div>
            </th>
            {METRICS.map(m => (
              <th
                key={m.key}
                style={{ ...stickyTh, width: '1px', ...(m.divide ? { borderLeft: '1px solid var(--color-border)' } : {}) }}
                title={m.tooltip}
              >
                <SortBtn sortK={m.key} label={m.label} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((team, i) => {
            const pipColor = TEAM_COLORS[team.abbreviation] ?? '#888888'
            const isOdd = i % 2 === 1
            const delta = rankChange(team.teamId)
            return (
              <tr
                key={team.teamId}
                className={isOdd ? 'row-odd' : 'row-even'}
                style={{ ['--row-index' as string]: i } as React.CSSProperties}
              >
                <td className="col-sticky-rank" style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: '11px',
                  color: 'var(--color-text-muted)',
                  textAlign: 'center',
                  padding: '4px 6px',
                  borderBottom: '1px solid var(--color-border)',
                  verticalAlign: 'middle',
                  whiteSpace: 'nowrap',
                }}>
                  {i + 1}
                  {delta !== null && delta !== 0 && (
                    <span style={{
                      fontSize: '8px',
                      fontFamily: 'var(--font-sans)',
                      color: delta > 0 ? 'var(--color-rank-up)' : 'var(--color-rank-down)',
                      marginLeft: '3px',
                    }}>
                      {delta > 0 ? '▲' : '▼'}{Math.abs(delta)}
                    </span>
                  )}
                </td>
                <td className="col-sticky-team" style={{
                  padding: '4px 10px 4px 4px',
                  borderBottom: '1px solid var(--color-border)',
                }}>
                  <Link href={`/teams/${team.abbreviation}`} style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '7px',
                    textDecoration: 'none',
                  }}>
                    <span style={{
                      display: 'inline-block',
                      width: '3px',
                      height: '15px',
                      borderRadius: '2px',
                      background: pipColor,
                      opacity: 0.75,
                      flexShrink: 0,
                    }} />
                    <span style={{
                      fontFamily: 'var(--font-serif)',
                      fontSize: '14px',
                      fontWeight: 500,
                      color: 'var(--color-text-primary)',
                      letterSpacing: '-0.1px',
                      whiteSpace: 'nowrap',
                    }}
                    className="team-name-link"
                    >
                      {team.teamName}
                    </span>
                  </Link>
                </td>
                <td style={{
                  color: 'var(--color-text-secondary)',
                  textAlign: 'center',
                  padding: '4px 8px',
                  borderBottom: '1px solid var(--color-border)',
                  borderLeft: '1px solid var(--color-border)',
                  whiteSpace: 'nowrap',
                }}>
                  {team.wins}–{team.losses}
                </td>
                <td style={{
                  fontFamily: 'var(--font-mono)',
                  color: sortKey === 'winPct' ? 'var(--color-text-primary)' : 'var(--color-text-secondary)',
                  textAlign: 'center',
                  padding: '4px 8px',
                  borderBottom: '1px solid var(--color-border)',
                  whiteSpace: 'nowrap',
                }}>
                  {winPctOf(team).toFixed(3).replace(/^0/, '')}
                </td>
                <td style={{
                  fontFamily: 'var(--font-mono)',
                  color: sortKey === 'projW' ? 'var(--color-text-primary)' : 'var(--color-text-secondary)',
                  textAlign: 'center',
                  padding: '4px 8px',
                  borderBottom: '1px solid var(--color-border)',
                  borderLeft: '1px solid var(--color-border)',
                  whiteSpace: 'nowrap',
                }}>
                  {projWOf(team)}
                </td>
                <td style={{
                  textAlign: 'center',
                  padding: '4px 6px',
                  borderBottom: '1px solid var(--color-border)',
                  whiteSpace: 'nowrap',
                }}>
                  {(() => {
                    const label = playoffProjections.get(team.teamId) ?? 'Out'
                    const cls = label === 'D3' ? 'playoff-badge playoff-badge-d3'
                      : label.startsWith('D') ? 'playoff-badge playoff-badge-div'
                      : label.startsWith('W') ? 'playoff-badge playoff-badge-wc'
                      : 'playoff-badge playoff-badge-out'
                    return <span className={cls}>{label}</span>
                  })()}
                </td>
                {METRICS.map(m => {
                  const val = m.key === 'luck' ? luckOf(team) : teamVal(team, m.key)
                  const rank = ranks[m.key]?.get(team.teamId)
                  const displayVal = m.key === 'luck'
                    ? (val >= 0 ? '+' : '') + trimZeros(val.toFixed(1))
                    : fmtSigned(val)
                  return (
                    <td
                      key={m.key}
                      style={{
                        color: 'var(--color-text-secondary)',
                        textAlign: 'right',
                        padding: '4px 8px',
                        borderBottom: '1px solid var(--color-border)',
                        whiteSpace: 'nowrap',
                        ...(m.divide ? { borderLeft: '1px solid var(--color-border)' } : {}),
                      }}
                    >
                      {displayVal}
                      {m.showRank && rank !== undefined && (
                        <span style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: '9px',
                          color: 'var(--color-text-muted)',
                          marginLeft: '3px',
                          fontWeight: 400,
                        }}>
                          {rank}
                        </span>
                      )}
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
