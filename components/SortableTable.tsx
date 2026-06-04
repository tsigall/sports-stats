'use client'

import { useState, useMemo, Fragment } from 'react'
import Link from 'next/link'
import type { TeamMetrics } from '@/lib/types'

type SortKey = keyof Pick<TeamMetrics, 'adjRunMarginPerGame' | 'adjRunsScoredPerGame' | 'adjRunsAllowedPerGame' | 'wins' | 'losses' | 'pythWins'> | 'luck' | 'winPct' | 'l15' | 'projWins'

interface Props {
  teams: TeamMetrics[]
  recentMargins?: Record<number, number | null>
  projections?: Record<number, { wins: number; losses: number }>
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

function trimZeros(s: string): string {
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s
}

function fmtSigned(n: number): string {
  return (n >= 0 ? '+' : '') + trimZeros(n.toFixed(2))
}

function fmtRate(n: number): string {
  return n.toFixed(2)
}

function fmtLuck(n: number): string {
  return (n >= 0 ? '+' : '') + trimZeros(n.toFixed(1))
}

function fmtForm(n: number): string {
  return (n >= 0 ? '+' : '') + n.toFixed(1)
}

// Recent form must beat/trail the season AdjRM/G by at least this many runs/game
// before we show a hot/cold (↑/↓) arrow — avoids flagging teams near their norm.
const FORM_ARROW_THRESHOLD = 0.5

const METRICS: {
  key: Exclude<SortKey, 'wins' | 'losses' | 'pythWins'>
  label: string
  tooltip: string
  divide?: boolean
  showRank?: boolean
  lowerBetter?: boolean
  format: (n: number) => string
}[] = [
  { key: 'adjRunMarginPerGame', label: 'AdjRM/G',   tooltip: 'Adjusted Run Margin per game: park-adjusted runs scored minus runs allowed. How many runs better than a league-average team, per game. The headline ranking metric.', divide: true, showRank: true, format: fmtSigned },
  { key: 'adjRunsScoredPerGame', label: 'Off',      tooltip: 'Offense rating: park-adjusted runs scored per game. Higher is better.', divide: true, showRank: true, format: fmtRate },
  { key: 'adjRunsAllowedPerGame', label: 'Pit',     tooltip: 'Pitching/defense rating: park-adjusted runs allowed per game. Lower is better.', showRank: true, lowerBetter: true, format: fmtRate },
  { key: 'luck',                label: 'Luck',      tooltip: 'Wins minus Pythagorean expected wins. Positive = winning more games than run differential predicts.', divide: true, showRank: true, format: fmtLuck },
]

function luckOf(t: TeamMetrics): number {
  return t.gamesPlayed > 0 ? t.wins - t.pythWins : 0
}

function winPctOf(t: TeamMetrics): number {
  return t.gamesPlayed > 0 ? t.wins / t.gamesPlayed : 0
}

function teamVal(t: TeamMetrics, key: SortKey): number {
  if (key === 'luck') return luckOf(t)
  if (key === 'winPct') return winPctOf(t)
  return t[key as keyof TeamMetrics] as number
}


function computeRanks(teams: TeamMetrics[], key: SortKey, desc = true): Map<number, number> {
  const sorted = [...teams].sort((a, b) => desc ? teamVal(b, key) - teamVal(a, key) : teamVal(a, key) - teamVal(b, key))
  const ranks = new Map<number, number>()
  sorted.forEach((t, i) => ranks.set(t.teamId, i + 1))
  return ranks
}

export default function SortableTable({ teams, recentMargins = {}, projections = {} }: Props) {
  const [sortKey, setSortKey] = useState<SortKey>('adjRunMarginPerGame')
  const [sortDesc, setSortDesc] = useState(true)

  // Columns where a lower value is better (sort ascending by default, rank ascending)
  const LOWER_BETTER = new Set<SortKey>(['losses', 'adjRunsAllowedPerGame'])

  function handleSort(key: SortKey) {
    if (sortKey === key) setSortDesc(d => !d)
    else { setSortKey(key); setSortDesc(!LOWER_BETTER.has(key)) }
  }

  const sorted = useMemo(() => {
    const val = (t: TeamMetrics) =>
      sortKey === 'l15' ? (recentMargins[t.teamId] ?? -Infinity)
      : sortKey === 'projWins' ? (projections[t.teamId]?.wins ?? -Infinity)
      : teamVal(t, sortKey)
    return [...teams].sort((a, b) => sortDesc ? val(b) - val(a) : val(a) - val(b))
  }, [teams, sortKey, sortDesc, recentMargins, projections])

  const ranks = useMemo(() => {
    const result: Record<string, Map<number, number>> = {}
    for (const m of METRICS) result[m.key] = computeRanks(teams, m.key, !m.lowerBetter)
    result['wins']     = computeRanks(teams, 'wins')
    result['losses']   = computeRanks(teams, 'losses', false)
    result['pythWins'] = computeRanks(teams, 'pythWins')
    return result
  }, [teams])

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
            {METRICS.map((m, idx) => (
              <Fragment key={m.key}>
                <th
                  style={{ ...stickyTh, width: '1px', ...(m.divide ? { borderLeft: '1px solid var(--color-border)' } : {}) }}
                  title={m.tooltip}
                >
                  <SortBtn sortK={m.key} label={m.label} />
                </th>
                {idx === 0 && (
                  <th
                    style={{ ...stickyTh, width: '1px' }}
                    title="Recent form — park-adjusted run margin over the team's last 15 games. ↑ / ↓ shows whether it's playing better or worse than its season AdjRM/G."
                  >
                    <SortBtn sortK="l15" label="L15" />
                  </th>
                )}
                {idx === 2 && (
                  <th
                    style={{ ...stickyTh, width: '1px', borderLeft: '1px solid var(--color-border)' }}
                    title="Projected final record — Monte Carlo simulation of every remaining game (10,000 seasons), using each team's quality blended with recent form and the actual remaining schedule. Records sum to a full 162-game season and league-wide projected wins sum to the full-season total."
                  >
                    <SortBtn sortK="projWins" label="Proj" />
                  </th>
                )}
              </Fragment>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((team, i) => {
            const pipColor = TEAM_COLORS[team.abbreviation] ?? '#888888'
            const isOdd = i % 2 === 1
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
                      {team.nickname}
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
                {METRICS.map((m, idx) => {
                  const val = teamVal(team, m.key)
                  const rank = ranks[m.key]?.get(team.teamId)
                  const displayVal = m.format(val)
                  const rm = recentMargins[team.teamId]
                  const formDiff = rm == null ? 0 : rm - team.adjRunMarginPerGame
                  const showFormArrow = rm != null && Math.abs(formDiff) >= FORM_ARROW_THRESHOLD
                  return (
                    <Fragment key={m.key}>
                      <td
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
                      {idx === 0 && (
                        <td
                          style={{
                            color: 'var(--color-text-secondary)',
                            textAlign: 'right',
                            padding: '4px 8px',
                            borderBottom: '1px solid var(--color-border)',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {rm == null ? (
                            <span style={{ color: 'var(--color-text-muted)' }}>—</span>
                          ) : (
                            <>
                              {fmtForm(rm)}
                              {showFormArrow && (
                                <span style={{
                                  fontSize: '9px',
                                  marginLeft: '3px',
                                  color: formDiff > 0 ? 'var(--color-metric-pos)' : 'var(--color-metric-neg)',
                                }}>
                                  {formDiff > 0 ? '↑' : '↓'}
                                </span>
                              )}
                            </>
                          )}
                        </td>
                      )}
                      {idx === 2 && (() => {
                        const p = projections[team.teamId]
                        return (
                          <td
                            style={{
                              fontFamily: 'var(--font-mono)',
                              color: sortKey === 'projWins' ? 'var(--color-text-primary)' : 'var(--color-text-secondary)',
                              textAlign: 'center',
                              padding: '4px 8px',
                              borderBottom: '1px solid var(--color-border)',
                              borderLeft: '1px solid var(--color-border)',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {p ? `${p.wins}–${p.losses}` : <span style={{ color: 'var(--color-text-muted)' }}>—</span>}
                          </td>
                        )
                      })()}
                    </Fragment>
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
