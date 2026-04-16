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

const th: React.CSSProperties = {
  padding: '4px 8px',
  fontSize: '11px',
  background: '#e8e8e8',
  borderBottom: '1px solid #999',
  textAlign: 'center',
  whiteSpace: 'nowrap',
}
const td: React.CSSProperties = {
  padding: '5px 8px',
  fontSize: '12px',
  textAlign: 'center',
  borderBottom: '1px solid #eee',
}

export default function GamesTable({ rows }: { rows: GameRow[] }) {
  const [sort, setSort] = useState<SortKey>('time')

  // Time sort = preserve original API order; quality sort = highest combined net first
  const displayed = sort === 'quality'
    ? [...rows].sort((a, b) => b.qualityScore - a.qualityScore)
    : rows

  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
      <thead>
        <tr>
          <th style={{ ...th, textAlign: 'left' }}>Away</th>
          <th style={th}>Net AdjR/G</th>
          <th style={th}>Time / Score</th>
          <th style={{ ...th, textAlign: 'left' }}>Home</th>
          <th style={th}>Net AdjR/G</th>
          <th
            style={{
              ...th,
              cursor: 'pointer',
              userSelect: 'none',
              color: sort === 'quality' ? '#006600' : '#333',
              textDecoration: sort === 'quality' ? 'underline' : 'none',
            }}
            onClick={() => setSort(s => s === 'quality' ? 'time' : 'quality')}
            title="Click to sort by game quality"
          >
            Quality {sort === 'quality' ? '▼' : '↕'}
          </th>
          <th style={th}>Projected</th>
          <th style={th}></th>
        </tr>
      </thead>
      <tbody>
        {displayed.map((row, i) => {
          const isFinal = row.status === 'Final'
          const isLive  = row.status === 'Live'
          const awayWon = (row.awayScore ?? 0) > (row.homeScore ?? 0)

          const scoreCell = isFinal ? (
            <div>
              <div style={{ fontSize: '10px', color: '#666', marginBottom: '1px' }}>Final</div>
              <div style={{ fontWeight: 700 }}>
                <span style={{ opacity: awayWon ? 1 : 0.6 }}>{row.awayScore}</span>
                <span style={{ color: '#aaa', margin: '0 3px' }}>–</span>
                <span style={{ opacity: awayWon ? 0.6 : 1 }}>{row.homeScore}</span>
              </div>
            </div>
          ) : isLive ? (
            <div>
              <div style={{ fontSize: '10px', color: '#c00', fontWeight: 700, marginBottom: '1px' }}>● Live</div>
              <div style={{ fontWeight: 700 }}>{row.awayScore} – {row.homeScore}</div>
            </div>
          ) : (
            <span style={{ color: '#555' }}>{row.gameTime}</span>
          )

          return (
            <tr key={row.gameId} style={{ background: i % 2 === 0 ? '#fff' : '#f9f9f9' }}>
              <td style={{ ...td, textAlign: 'left' }}>
                <Link href={`/teams/${row.awayAbbrev}`} style={{ fontWeight: 700, color: '#00c', textDecoration: 'none' }}>
                  {row.awayAbbrev}
                </Link>
              </td>
              <td style={{ ...td, color: row.awayNet >= 0 ? '#006600' : '#cc0000' }}>
                {fmtNet(row.awayNet)}
              </td>
              <td style={{ ...td, minWidth: '90px' }}>{scoreCell}</td>
              <td style={{ ...td, textAlign: 'left' }}>
                <Link href={`/teams/${row.homeAbbrev}`} style={{ fontWeight: 700, color: '#00c', textDecoration: 'none' }}>
                  {row.homeAbbrev}
                </Link>
              </td>
              <td style={{ ...td, color: row.homeNet >= 0 ? '#006600' : '#cc0000' }}>
                {fmtNet(row.homeNet)}
              </td>
              <td style={{ ...td, fontWeight: 700, color: row.qualityScore >= 0 ? '#006600' : '#cc0000' }}>
                {fmtNet(row.qualityScore)}
              </td>
              <td style={{ ...td, color: '#444' }}>
                {isFinal || isLive ? '—' : row.projFavored}
              </td>
              <td style={td}>
                <Link
                  href={`/matchup/${row.gameId}`}
                  style={{ color: '#00c', textDecoration: 'none', fontSize: '11px', whiteSpace: 'nowrap' }}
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
