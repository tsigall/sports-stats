'use client'

import { useState } from 'react'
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
  qualityScore: number    // matchup quality from season strength of both teams
  projFavored: string     // e.g. "LAD +0.12" — blank for completed games
  projWinPct?: number     // win probability for the favored team (0-1), preview games only
  projFavoredAbbrev?: string  // abbrev of the favored team for win pct display
}

type SortKey = 'time' | 'quality'

function fmtNet(n: number): string {
  return (n >= 0 ? '+' : '') + n.toFixed(2)
}

export default function GamesTable({ rows }: { rows: GameRow[] }) {
  const [sort, setSort] = useState<SortKey>('time')

  const displayed = sort === 'quality'
    ? [...rows].sort((a, b) => b.qualityScore - a.qualityScore)
    : rows

  return (
    <div className="table-scroll">
    <table className="data-table">
      <thead>
        <tr>
          <th className="col-sticky th-left">Matchup</th>
          <th
            className={`th-sortable${sort === 'time' ? ' th-active' : ''}`}
            onClick={() => setSort('time')}
            title="Sort by game time"
          >
            Time / Score {sort === 'time' ? '▼' : '↕'}
          </th>
          <th
            className={`th-sortable${sort === 'quality' ? ' th-active' : ''}`}
            onClick={() => setSort('quality')}
            title="Rewards two strong teams, penalizes mismatches."
          >
            Quality {sort === 'quality' ? '▼' : '↕'}
          </th>
          <th>Projected</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        {displayed.map((row, i) => {
          const isFinal = row.status === 'Final'
          const isLive  = row.status === 'Live'
          const awayWon = (row.awayScore ?? 0) > (row.homeScore ?? 0)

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

          return (
            <tr key={row.gameId} className={i % 2 === 0 ? 'row-even' : 'row-odd'}>
              <td className="col-sticky td-left" style={{ whiteSpace: 'nowrap' }}>
                {row.awayRank && <span className="overall-rank">#{row.awayRank}</span>}
                {' '}
                <Link href={`/teams/${row.awayAbbrev}`} className="table-link">
                  {row.awayAbbrev}
                </Link>
                <span style={{ color: 'var(--color-text-muted)', margin: '0 6px' }}>@</span>
                {row.homeRank && <span className="overall-rank">#{row.homeRank}</span>}
                {' '}
                <Link href={`/teams/${row.homeAbbrev}`} className="table-link">
                  {row.homeAbbrev}
                </Link>
              </td>
              <td style={{ whiteSpace: 'nowrap' }}>{scoreCell}</td>
              <td style={{ color: 'var(--color-text-secondary)' }}>
                {row.qualityScore.toFixed(1)}
              </td>
              <td>{projCell}</td>
              <td>
                <Link href={`/matchup/${row.gameId}`} className="table-link-action">
                  {isFinal ? 'Box →' : 'Matchup →'}
                </Link>
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
    </div>
  )
}
