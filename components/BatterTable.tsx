import type { BatterStats } from '@/lib/types'

interface Props {
  batters: BatterStats[]
  variant: 'regulars' | 'bench' | 'lineup'
}

// Baseball convention: ".287" not "0.287"
function fmtRate(v: number): string {
  return v.toFixed(3).replace(/^0/, '')
}

const th: React.CSSProperties = { padding: '4px 8px', fontSize: '11px', background: '#e8e8e8', borderBottom: '1px solid #999', textAlign: 'center' }
const td: React.CSSProperties = { padding: '3px 8px', fontSize: '12px', textAlign: 'center', borderBottom: '1px solid #ddd' }

export default function BatterTable({ batters, variant }: Props) {
  if (batters.length === 0) {
    return <p style={{ fontSize: '12px', color: '#888' }}>No batter data available.</p>
  }

  // Lineup variant arrives pre-ordered (1..9). Others sort by PA desc, gamesPlayed tiebreak.
  const sorted = variant === 'lineup'
    ? batters
    : [...batters].sort(
        (a, b) => b.plateAppearances - a.plateAppearances || b.gamesPlayed - a.gamesPlayed
      )

  const showOrder = variant === 'lineup'

  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
      <thead>
        <tr>
          {showOrder && <th style={th}>#</th>}
          <th style={{ ...th, textAlign: 'left' }}>Player</th>
          <th style={th}>Pos</th>
          <th style={th}>PA</th>
          <th style={th}>AB</th>
          <th style={th}>HR</th>
          <th style={th}>RBI</th>
          <th style={th}>BB</th>
          <th style={th}>K</th>
          <th style={th}>AVG</th>
          <th style={th}>OBP</th>
          <th style={th}>SLG</th>
          <th style={th}>OPS</th>
          <th style={th}>wOBA</th>
          <th style={th}>oWAR</th>
        </tr>
      </thead>
      <tbody>
        {sorted.map((b, i) => (
          <tr key={b.batterId} style={{ background: i % 2 === 1 ? '#f5f5f5' : '#fff' }}>
            {showOrder && <td style={{ ...td, color: '#888' }}>{i + 1}</td>}
            <td style={{ ...td, textAlign: 'left' }}>{b.batterName}</td>
            <td style={{ ...td, color: '#666' }}>{b.position}</td>
            <td style={td}>{b.plateAppearances}</td>
            <td style={td}>{b.atBats}</td>
            <td style={td}>{b.homeRuns}</td>
            <td style={td}>{b.rbi}</td>
            <td style={td}>{b.walks}</td>
            <td style={td}>{b.strikeouts}</td>
            <td style={td}>{fmtRate(b.avg)}</td>
            <td style={td}>{fmtRate(b.obp)}</td>
            <td style={td}>{fmtRate(b.slg)}</td>
            <td style={td}>{fmtRate(b.ops)}</td>
            <td style={td}>{fmtRate(b.woba)}</td>
            <td style={{ ...td, fontWeight: 700, color: b.oWar >= 1 ? '#006600' : b.oWar < 0 ? '#cc0000' : '#444' }}>
              {b.oWar.toFixed(1)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
