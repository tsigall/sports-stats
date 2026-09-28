'use client'

import TableScroll from './TableScroll'

import { useEffect, useState, Fragment } from 'react'
import Link from 'next/link'

export interface GameRow {
  gameId: number
  gameTime: string        // "7:10 PM ET" — used for display; rows arrive pre-sorted by time
  status: string          // 'Preview' | 'Live' | 'Final'
  homeAbbrev: string
  awayAbbrev: string
  homeScore?: number
  awayScore?: number
  homeNet: number         // season adjRunMarginPerGame (0 if unknown)
  awayNet: number
  homeRank?: number
  awayRank?: number
  homeRecord?: string     // "38-26" — shown muted next to abbrev, desktop only
  awayRecord?: string
  homeForm?: 'up' | 'down'   // hot/cold arrow when recent form diverges from season level
  awayForm?: 'up' | 'down'
  divisionTag?: string    // e.g. "AL East" when both teams share a division
  homeStarter?: string    // probable pitcher last name (undefined = TBD)
  awayStarter?: string
  currentInning?: number  // live games only
  inningState?: string    // 'Top' | 'Middle' | 'Bottom' | 'End'
  qualityScore: number    // matchup quality from season strength of both teams
  qualityRank?: number    // rank among the slate's non-final games (1 = best)
  isBestGame?: boolean    // slate's top-quality non-final game
  projFavored: string     // e.g. "LAD +0.12" — blank for completed games
  projWinPct?: number     // win probability for the favored team (0-1), preview games only
  projFavoredAbbrev?: string  // abbrev of the favored team for win pct display
}

type SortKey = 'time' | 'quality'

const QUALITY_TOOLTIP = "Matchup quality: the average of both teams' season AdjRM/G minus half the gap between them. Rewards two strong, evenly matched teams; penalizes mismatches. Roughly -2 (dud) to +2 (marquee)."

const INNING_STATE_SHORT: Record<string, string> = {
  Top: 'Top', Bottom: 'Bot', Middle: 'Mid', End: 'End',
}

function fmtQuality(n: number): string {
  return (n >= 0 ? '+' : '') + n.toFixed(1)
}

function FormArrow({ form }: { form: 'up' | 'down' }) {
  return (
    <span
      title={form === 'up' ? 'Hot — recent form well above season level' : 'Cold — recent form well below season level'}
      style={{
        color: form === 'up' ? 'var(--color-metric-pos)' : 'var(--color-metric-neg)',
        fontSize: '10px',
        marginLeft: '2px',
        fontWeight: 700,
      }}
    >
      {form === 'up' ? '↑' : '↓'}
    </span>
  )
}

function TeamCell({ abbrev, rank, record, form }: {
  abbrev: string
  rank?: number
  record?: string
  form?: 'up' | 'down'
}) {
  return (
    <>
      {rank && <span className="overall-rank">#{rank}</span>}
      {' '}
      <Link href={`/teams/${abbrev}`} className="table-link">
        {abbrev}
      </Link>
      {form && <FormArrow form={form} />}
      {record && <span className="game-rec">({record})</span>}
    </>
  )
}

export default function GamesTable({ rows }: { rows: GameRow[] }) {
  const [sort, setSort] = useState<SortKey>('time')

  // Restore persisted sort after mount (ThemeToggle pattern — avoids SSR hydration mismatch)
  useEffect(() => {
    const saved = localStorage.getItem('gamesSort')
    if (saved === 'time' || saved === 'quality') setSort(saved)
  }, [])

  function changeSort(key: SortKey) {
    setSort(key)
    localStorage.setItem('gamesSort', key)
  }

  // Time sort groups the slate by state: Live → Upcoming → Final.
  // Quality sort is one flat ranked list (finals included, still dimmed).
  const groups: { label: string; rows: GameRow[] }[] = sort === 'quality'
    ? [{ label: '', rows: [...rows].sort((a, b) => b.qualityScore - a.qualityScore) }]
    : [
        { label: 'Live',     rows: rows.filter(r => r.status === 'Live') },
        { label: 'Upcoming', rows: rows.filter(r => r.status !== 'Live' && r.status !== 'Final') },
        { label: 'Final',    rows: rows.filter(r => r.status === 'Final') },
      ].filter(g => g.rows.length > 0)

  const showDividers = sort === 'time' && groups.length > 1

  let rowIndex = 0

  return (
    <TableScroll>
    <table className="data-table">
      <thead>
        <tr>
          <th className="col-sticky th-left">Matchup</th>
          <th className="col-starters th-left">Starters</th>
          <th
            className={`th-sortable${sort === 'time' ? ' th-active' : ''}`}
            onClick={() => changeSort('time')}
            title="Sort by game time, grouped Live → Upcoming → Final"
          >
            Time / Score {sort === 'time' ? '▼' : '↕'}
          </th>
          <th
            className={`th-sortable${sort === 'quality' ? ' th-active' : ''}`}
            onClick={() => changeSort('quality')}
            title={QUALITY_TOOLTIP}
            colSpan={2}
          >
            Quality {sort === 'quality' ? '▼' : '↕'}
          </th>
          <th>Projected</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        {groups.map(group => (
          <Fragment key={group.label || 'all'}>
            {showDividers && (
              <tr className="schedule-divider-row">
                <td colSpan={7}>{group.label}</td>
              </tr>
            )}
            {group.rows.map(row => {
              const i = rowIndex++
              const isFinal = row.status === 'Final'
              const isLive  = row.status === 'Live'
              const awayWon = (row.awayScore ?? 0) > (row.homeScore ?? 0)
              const topThree = !isFinal && row.qualityRank !== undefined && row.qualityRank <= 3

              const scoreCell = isFinal ? (
                <span>
                  <span style={{ opacity: awayWon ? 1 : 0.45, fontWeight: awayWon ? 700 : 400 }}>{row.awayScore}</span>
                  <span style={{ color: 'var(--color-text-muted)', margin: '0 4px' }}>–</span>
                  <span style={{ opacity: awayWon ? 0.45 : 1, fontWeight: awayWon ? 400 : 700 }}>{row.homeScore}</span>
                  <span style={{ fontSize: '10px', color: 'var(--color-text-muted)', marginLeft: '5px' }}>F</span>
                </span>
              ) : isLive ? (
                <span>
                  <span style={{ fontSize: '10px', color: 'var(--color-metric-neg)', fontWeight: 700, marginRight: '5px' }}>●</span>
                  <span style={{ fontWeight: 700 }}>{row.awayScore} – {row.homeScore}</span>
                  {row.currentInning !== undefined && row.inningState && (
                    <span style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginLeft: '5px' }}>
                      · {INNING_STATE_SHORT[row.inningState] ?? row.inningState} {row.currentInning}
                    </span>
                  )}
                </span>
              ) : (
                <span style={{ color: 'var(--color-text-secondary)' }}>{row.gameTime}</span>
              )

              const projCell = isFinal || isLive ? (
                <span style={{ color: 'var(--color-text-muted)' }}>—</span>
              ) : row.projWinPct && row.projFavoredAbbrev ? (
                <span style={{ whiteSpace: 'nowrap' }}>
                  <span style={{ fontWeight: 600, color: 'var(--color-text-primary)' }}>
                    {row.projFavoredAbbrev}
                  </span>
                  {' '}
                  <span style={{ color: 'var(--color-text-secondary)' }}>
                    {Math.round(row.projWinPct * 100)}%
                  </span>
                </span>
              ) : (
                <span style={{ color: 'var(--color-text-secondary)', whiteSpace: 'nowrap' }}>
                  {row.projFavored}
                </span>
              )

              const startersCell = isFinal || (!row.awayStarter && !row.homeStarter) ? (
                <span style={{ color: 'var(--color-text-muted)' }}>—</span>
              ) : (
                <span>
                  {row.awayStarter ?? 'TBD'}
                  <span style={{ margin: '0 4px' }}>v</span>
                  {row.homeStarter ?? 'TBD'}
                </span>
              )

              return (
                <tr key={row.gameId} className={`${i % 2 === 0 ? 'row-even' : 'row-odd'}${isFinal ? ' games-final-row' : ''}`}>
                  <td className="col-sticky td-left" style={{ whiteSpace: 'nowrap' }}>
                    <TeamCell abbrev={row.awayAbbrev} rank={row.awayRank} record={row.awayRecord} form={row.awayForm} />
                    <span style={{ color: 'var(--color-text-muted)', margin: '0 6px' }}>@</span>
                    <TeamCell abbrev={row.homeAbbrev} rank={row.homeRank} record={row.homeRecord} form={row.homeForm} />
                    {row.divisionTag && <span className="game-div-tag">{row.divisionTag}</span>}
                    {row.isBestGame && (
                      <span
                        title="Best game of the slate"
                        style={{ color: 'var(--color-accent)', marginLeft: '6px', fontSize: '11px' }}
                      >
                        ★
                      </span>
                    )}
                  </td>
                  <td className="col-starters td-left games-starters">{startersCell}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{scoreCell}</td>
                  <td
                    className="td-metric-value"
                    style={{
                      textAlign: 'right',
                      fontVariantNumeric: 'tabular-nums',
                      color: topThree ? 'var(--color-metric-pos)' : 'var(--color-text-secondary)',
                      fontWeight: topThree ? 600 : 400,
                    }}
                  >
                    {fmtQuality(row.qualityScore)}
                  </td>
                  <td className="rank-badge">{!isFinal && row.qualityRank !== undefined ? row.qualityRank : ''}</td>
                  <td>{projCell}</td>
                  <td>
                    <Link href={`/matchup/${row.gameId}`} className="table-link-action">
                      {isFinal ? 'Box →' : 'Matchup →'}
                    </Link>
                  </td>
                </tr>
              )
            })}
          </Fragment>
        ))}
        <tr>
          <td colSpan={7} className="table-footnote">
            Quality — average of both teams&rsquo; AdjRM/G minus half the gap between them; rewards two strong,
            evenly matched teams. Proj — favored team&rsquo;s single-game win probability from current-state
            strength (season blended with last-15 form, minus injured production) plus home field.
          </td>
        </tr>
      </tbody>
    </table>
    </TableScroll>
  )
}
