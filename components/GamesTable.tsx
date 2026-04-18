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
  homeNet: number         // netAdjRPerGame (0 if unknown)
  awayNet: number
  qualityScore: number    // homeNet + awayNet
  projFavored: string     // e.g. "LAD +0.12" — blank for completed games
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
    <table className="data-table">
      <thead>
        <tr>
          <th className="th-left">Away</th>
          <th>Net AdjR (pace)</th>
          <th>Time / Score</th>
          <th className="th-left">Home</th>
          <th>Net AdjR (pace)</th>
          <th
            className={`th-sortable${sort === 'quality' ? ' th-active' : ''}`}
            onClick={() => setSort(s => s === 'quality' ? 'time' : 'quality')}
            title="Click to sort by game quality"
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
            <div>
              <div style={{ fontSize: '10px', color: 'var(--color-text-muted)', marginBottom: '1px' }}>Final</div>
              <div style={{ fontWeight: 700 }}>
                <span style={{ opacity: awayWon ? 1 : 0.5 }}>{row.awayScore}</span>
                <span style={{ color: '#ccc', margin: '0 3px' }}>–</span>
                <span style={{ opacity: awayWon ? 0.5 : 1 }}>{row.homeScore}</span>
              </div>
            </div>
          ) : isLive ? (
            <div>
              <div style={{ fontSize: '10px', color: 'var(--color-metric-neg)', fontWeight: 700, marginBottom: '1px' }}>● Live</div>
              <div style={{ fontWeight: 700 }}>{row.awayScore} – {row.homeScore}</div>
            </div>
          ) : (
            <span style={{ color: 'var(--color-text-secondary)' }}>{row.gameTime}</span>
          )

          return (
            <tr key={row.gameId} className={i % 2 === 0 ? '' : 'row-alt'}>
              <td className="td-left">
                <Link href={`/teams/${row.awayAbbrev}`} className="table-link" style={{ fontWeight: 600 }}>
                  {row.awayAbbrev}
                </Link>
              </td>
              <td className={row.awayNet >= 0 ? 'td-metric-pos' : 'td-metric-neg'}>
                {fmtNet(row.awayNet)}
              </td>
              <td style={{ minWidth: '90px' }}>{scoreCell}</td>
              <td className="td-left">
                <Link href={`/teams/${row.homeAbbrev}`} className="table-link" style={{ fontWeight: 600 }}>
                  {row.homeAbbrev}
                </Link>
              </td>
              <td className={row.homeNet >= 0 ? 'td-metric-pos' : 'td-metric-neg'}>
                {fmtNet(row.homeNet)}
              </td>
              <td className={row.qualityScore >= 0 ? 'td-metric-pos' : 'td-metric-neg'}>
                {fmtNet(row.qualityScore)}
              </td>
              <td style={{ color: 'var(--color-text-secondary)' }}>
                {isFinal || isLive ? '—' : row.projFavored}
              </td>
              <td>
                <Link
                  href={`/matchup/${row.gameId}`}
                  className="table-link-action"
                >
                  {isFinal ? 'Box Score →' : 'Matchup →'}
                </Link>
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
