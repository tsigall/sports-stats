import type { BatterStats } from '@/lib/types'

interface Props {
  batters: BatterStats[]
  variant: 'regulars' | 'bench' | 'lineup'
}

function fmtRate(v: number): string {
  return v.toFixed(3).replace(/^0/, '')
}

export default function BatterTable({ batters, variant }: Props) {
  if (batters.length === 0) {
    return <p style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>No batter data available.</p>
  }

  const sorted = variant === 'lineup'
    ? batters
    : [...batters].sort(
        (a, b) => b.plateAppearances - a.plateAppearances || b.gamesPlayed - a.gamesPlayed
      )

  const showOrder = variant === 'lineup'

  return (
    <table className="data-table">
      <thead>
        <tr>
          {showOrder && <th>#</th>}
          <th className="th-left">Player</th>
          <th>Pos</th>
          <th>PA</th>
          <th>AB</th>
          <th>HR</th>
          <th>RBI</th>
          <th>BB</th>
          <th>K</th>
          <th>AVG</th>
          <th>OBP</th>
          <th>SLG</th>
          <th>OPS</th>
          <th>wOBA</th>
          <th>oWAR</th>
        </tr>
      </thead>
      <tbody>
        {sorted.map((b, i) => (
          <tr key={b.batterId} className={i % 2 === 1 ? 'row-alt' : ''}>
            {showOrder && <td className="td-muted">{i + 1}</td>}
            <td className="td-left td-primary">{b.batterName}</td>
            <td className="td-muted">{b.position}</td>
            <td>{b.plateAppearances}</td>
            <td>{b.atBats}</td>
            <td>{b.homeRuns}</td>
            <td>{b.rbi}</td>
            <td>{b.walks}</td>
            <td>{b.strikeouts}</td>
            <td>{fmtRate(b.avg)}</td>
            <td>{fmtRate(b.obp)}</td>
            <td>{fmtRate(b.slg)}</td>
            <td>{fmtRate(b.ops)}</td>
            <td>{fmtRate(b.woba)}</td>
            <td className={b.oWar >= 1 ? 'td-metric-pos' : b.oWar < 0 ? 'td-metric-neg' : ''} style={{ fontWeight: 700 }}>
              {b.oWar.toFixed(1)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
