import TableScroll from './TableScroll'
import type { TeamHittingSplits } from '@/lib/types'

interface Props {
  splits: TeamHittingSplits
  vsLRank?: number   // OPS rank vs LHP, 1-30
  vsRRank?: number   // OPS rank vs RHP, 1-30
}

function fmt(v: number): string {
  return v.toFixed(3).replace(/^0/, '')
}

function rankClass(rank?: number): string {
  if (!rank) return ''
  if (rank <= 10) return 'td-metric-pos'
  if (rank >= 21) return 'td-metric-neg'
  return ''
}

export default function TeamSplits({ splits, vsLRank, vsRRank }: Props) {
  const { vsL, vsR } = splits
  if (!vsL && !vsR) return null

  const row = (label: string, s: typeof vsL, rank?: number) => {
    if (!s) return null
    return (
      <tr>
        <td className="td-left td-primary">{label}</td>
        <td>{fmt(s.avg)}</td>
        <td>{fmt(s.obp)}</td>
        <td>{fmt(s.slg)}</td>
        <td className={rankClass(rank)} style={{ fontWeight: 600 }}>
          {fmt(s.ops)}
          {rank ? <span className="rank-inline"> #{rank}</span> : null}
        </td>
        <td className="td-muted">{s.plateAppearances}</td>
      </tr>
    )
  }

  return (
    <TableScroll>
      <table className="data-table">
        <thead>
          <tr>
            <th className="th-left">Split</th>
            <th>AVG</th>
            <th>OBP</th>
            <th>SLG</th>
            <th>OPS</th>
            <th>PA</th>
          </tr>
        </thead>
        <tbody>
          {row('vs LHP', vsL, vsLRank)}
          {row('vs RHP', vsR, vsRRank)}
        </tbody>
      </table>
    </TableScroll>
  )
}
