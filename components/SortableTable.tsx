'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import type { TeamMetrics } from '@/lib/types'

type SortKey = keyof Pick<TeamMetrics, 'netAdjRPerGame' | 'offWarPerGame' | 'pitWarPerGame' | 'actualRdPerGame' | 'wins' | 'losses' | 'pythWins'> | 'luck'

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
  { key: 'luck',            label: 'Luck',     tooltip: 'Wins minus Pythagorean expected wins. Positive = winning more games than run differential predicts.', divide: true },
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

export default function SortableTable({ teams, divisionMap, previousRanks = {} }: Props) {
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

  function thBtn(key: SortKey, align: 'left' | 'right' | 'center' = 'right') {
    const active = sortKey === key
    return (
      <button
        onClick={() => handleSort(key)}
        style={{
          background: 'none',
          border: 'none',
          width: '100%',
          textAlign: align,
          padding: align === 'left' ? '6px 8px 5px 8px' : '6px 8px 5px 4px',
          fontSize: '9px',
          fontWeight: 500,
          fontFamily: 'var(--font-sans)',
          textTransform: 'uppercase',
          letterSpacing: '0.9px',
          color: active ? 'var(--color-accent)' : 'var(--color-text-muted)',
          cursor: 'pointer',
          whiteSpace: 'nowrap',
        }}
      >
        {active ? '▼ ' : ''}{key === sortKey && !sortDesc ? '▲ ' : active ? '' : ''}
        {/* label injected by caller */}
      </button>
    )
  }

  function SortBtn({ sortK, label, align = 'right' }: { sortK: SortKey; label: string; align?: 'left' | 'right' | 'center' }) {
    const active = sortKey === sortK
    const indicator = active ? (sortDesc ? ' ▼' : ' ▲') : ''
    return (
      <button
        onClick={() => handleSort(sortK)}
        style={{
          background: 'none',
          border: 'none',
          width: '100%',
          textAlign: align,
          padding: align === 'left' ? '6px 8px 5px 8px' : '6px 8px 5px 4px',
          fontSize: '9px',
          fontWeight: 500,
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
          {/* Group header row — labels the Off WAR + Pit WAR split */}
          <tr>
            <th className="col-sticky-rank" style={{ background: 'var(--color-body-bg)', padding: 0, border: 'none' }} />
            <th className="col-sticky-team" style={{ background: 'var(--color-body-bg)', padding: 0, border: 'none' }} />
            <th style={{ padding: 0, border: 'none' }} />
            <th style={{ padding: 0, border: 'none', borderLeft: '1px solid var(--color-border)' }} />
            <th style={{ padding: 0, border: 'none' }} />
            <th style={{ padding: 0, border: 'none', borderLeft: '1px solid var(--color-border)' }} />
            <th
              colSpan={2}
              style={{
                borderLeft: '1px solid var(--color-border)',
                borderBottom: '1px solid rgba(255,255,255,0.07)',
                padding: '3px 4px 1px',
                textAlign: 'center',
                fontSize: '7px',
                fontFamily: 'var(--font-sans)',
                textTransform: 'uppercase',
                letterSpacing: '1.3px',
                color: 'rgba(255,255,255,0.22)',
                background: 'var(--color-body-bg)',
              }}
            >
              Split
            </th>
            <th style={{ padding: 0, border: 'none', borderLeft: '1px solid var(--color-border)' }} />
            <th style={{ padding: 0, border: 'none', borderLeft: '1px solid var(--color-border)' }} />
          </tr>
          <tr>
            <th style={{ ...stickyTh, width: '1px', textAlign: 'center' }} className="col-sticky-rank">
              <SortBtn sortK="wins" label="#" align="center" />
            </th>
            <th style={{ ...stickyTh }} className="col-sticky-team">
              <SortBtn sortK="wins" label="Team" align="left" />
            </th>
            <th style={{ ...stickyTh, width: '1px' }}>
              <span style={{
                display: 'block',
                fontSize: '9px',
                fontWeight: 500,
                fontFamily: 'var(--font-sans)',
                textTransform: 'uppercase',
                letterSpacing: '0.9px',
                color: 'var(--color-text-muted)',
                textAlign: 'center',
                padding: '6px 8px 5px',
                whiteSpace: 'nowrap',
              }}>Div</span>
            </th>
            <th style={{ ...stickyTh, width: '1px', borderLeft: '1px solid var(--color-border)' }}>
              <div style={{ display: 'flex', justifyContent: 'center', gap: '2px' }}>
                <button
                  onClick={() => handleSort('wins')}
                  style={{
                    background: 'none', border: 'none', cursor: 'pointer', padding: '6px 4px 5px',
                    fontSize: '9px', fontWeight: 500, fontFamily: 'var(--font-sans)',
                    textTransform: 'uppercase', letterSpacing: '0.9px',
                    color: sortKey === 'wins' ? 'var(--color-accent)' : 'var(--color-text-muted)',
                    whiteSpace: 'nowrap',
                  }}
                >W{sortKey === 'wins' ? (sortDesc ? ' ▼' : ' ▲') : ''}</button>
                <span style={{ color: 'var(--color-text-muted)', fontSize: '9px', alignSelf: 'center' }}>–</span>
                <button
                  onClick={() => handleSort('losses')}
                  style={{
                    background: 'none', border: 'none', cursor: 'pointer', padding: '6px 4px 5px',
                    fontSize: '9px', fontWeight: 500, fontFamily: 'var(--font-sans)',
                    textTransform: 'uppercase', letterSpacing: '0.9px',
                    color: sortKey === 'losses' ? 'var(--color-accent)' : 'var(--color-text-muted)',
                    whiteSpace: 'nowrap',
                  }}
                >L{sortKey === 'losses' ? (sortDesc ? ' ▼' : ' ▲') : ''}</button>
              </div>
            </th>
            <th style={{ ...stickyTh, width: '1px' }} title="Pythagorean expected W-L based on run differential">
              <SortBtn sortK="pythWins" label="xW–xL" />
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
            return (
              <tr key={team.teamId} className={isOdd ? 'row-odd' : 'row-even'}>
                <td className="col-sticky-rank" style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: '10px',
                  color: 'var(--color-text-muted)',
                  textAlign: 'center',
                  padding: '2px 8px 2px 4px',
                  lineHeight: '17px',
                  borderBottom: '1px solid var(--color-border)',
                  verticalAlign: 'middle',
                }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1px' }}>
                    <span>{i + 1}</span>
                    {(() => {
                      const delta = rankChange(team.teamId)
                      if (delta === null) return null
                      if (delta === 0) return (
                        <span style={{ fontSize: '7px', color: 'rgba(255,255,255,0.18)', letterSpacing: '0.2px' }}>—</span>
                      )
                      return (
                        <span style={{
                          fontSize: '7px',
                          fontFamily: 'var(--font-sans)',
                          color: delta > 0 ? 'rgba(80,200,120,0.75)' : 'rgba(220,80,80,0.75)',
                          letterSpacing: '0.2px',
                        }}>
                          {delta > 0 ? '▲' : '▼'}{Math.abs(delta)}
                        </span>
                      )
                    })()}
                  </div>
                </td>
                <td className="col-sticky-team" style={{
                  padding: '3px 8px 3px 4px',
                  lineHeight: '19px',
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
                      height: '14px',
                      borderRadius: '2px',
                      background: pipColor,
                      opacity: 0.7,
                      flexShrink: 0,
                    }} />
                    <span style={{
                      fontFamily: 'var(--font-serif)',
                      fontSize: '12.5px',
                      fontWeight: 400,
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
                  fontFamily: 'var(--font-sans)',
                  fontSize: '9px',
                  letterSpacing: '0.3px',
                  color: 'var(--color-text-muted)',
                  textAlign: 'center',
                  padding: '3px 8px 3px 4px',
                  lineHeight: '19px',
                  borderBottom: '1px solid var(--color-border)',
                  whiteSpace: 'nowrap',
                }}>
                  {divisionMap[team.teamId] ?? ''}
                </td>
                <td style={{
                  color: 'var(--color-text-secondary)',
                  textAlign: 'center',
                  padding: '3px 8px 3px 4px',
                  lineHeight: '19px',
                  borderBottom: '1px solid var(--color-border)',
                  borderLeft: '1px solid var(--color-border)',
                  whiteSpace: 'nowrap',
                }}>
                  {team.wins}–{team.losses}
                </td>
                <td style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: '10.5px',
                  color: 'var(--color-text-muted)',
                  textAlign: 'center',
                  padding: '3px 8px 3px 4px',
                  lineHeight: '19px',
                  borderBottom: '1px solid var(--color-border)',
                  whiteSpace: 'nowrap',
                }}>
                  {team.pythWins.toFixed(1)}–{(team.gamesPlayed - team.pythWins).toFixed(1)}
                </td>
                {METRICS.map(m => {
                  const val = m.key === 'luck' ? luckOf(team) : teamVal(team, m.key)
                  const rank = ranks[m.key]?.get(team.teamId)
                  const displayVal = m.key === 'luck'
                    ? (val >= 0 ? '+' : '') + val.toFixed(1)
                    : fmtSigned(val)
                  return (
                    <td
                      key={m.key}
                      style={{
                        color: 'var(--color-text-secondary)',
                        textAlign: 'right',
                        padding: '3px 8px 3px 4px',
                        lineHeight: '19px',
                        borderBottom: '1px solid var(--color-border)',
                        whiteSpace: 'nowrap',
                        ...(m.divide ? { borderLeft: '1px solid var(--color-border)' } : {}),
                      }}
                    >
                      {displayVal}
                      {m.showRank && rank !== undefined && (
                        <span style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: '8.5px',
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
