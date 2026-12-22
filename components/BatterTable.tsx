import type { BatterStats, BatterLeagueRanks } from '@/lib/types'

interface Props {
  batters: BatterStats[]
  variant: 'regulars' | 'bench' | 'lineup'
  leagueRanks?: Record<number, BatterLeagueRanks>
}

function fmtRate(v: number): string {
  return v.toFixed(3).replace(/^0/, '')
}

// Top/bottom quartile coloring based on league rank (out of `total` ranked players)
function qColor(rank: number | undefined, total: number): string {
  if (rank === undefined || total === 0) return ''
  if (rank <= Math.round(total * 0.25)) return 'td-metric-pos'
  if (rank > Math.round(total * 0.75)) return 'td-metric-neg'
  return ''
}

// Higher is better (oWAR)
function hiColor(val: number, green: number, red: number): string {
  if (val >= green) return 'td-metric-pos'
  if (val < red) return 'td-metric-neg'
  return ''
}

export default function BatterTable({ batters, variant, leagueRanks }: Props) {
  if (batters.length === 0) {
    return <p className="mlb-note">No batter data available.</p>
  }

  const sorted = variant === 'lineup'
    ? batters
    : [...batters].sort(
        (a, b) => b.plateAppearances - a.plateAppearances || b.gamesPlayed - a.gamesPlayed
      )

  const showOrder = variant === 'lineup'

  // Every ranked (100+ PA) batter appears in leagueRanks, so its size is the ranked pool
  const rankTotal = leagueRanks ? Object.keys(leagueRanks).length : 0

  function isStar(b: BatterStats): boolean {
    if (!leagueRanks) return false
    const r = leagueRanks[b.batterId]
    if (!r) return false
    return (r.obp ?? 999) <= 20 || (r.slg ?? 999) <= 20 || (r.ops ?? 999) <= 20
  }

  return <table className="data-table nfl-table mlb-table table-sticky">
    <thead><tr>
      {showOrder && <th scope="col" className="mlb-rank" aria-label="Batting order">#</th>}
      <th scope="col" className="th-left">Player</th>
      <th scope="col" className="th-left">Pos</th>
      <th scope="col" className="th-left mlb-wide" title="Bats">B</th>
      {!showOrder && <>
        <th scope="col" title="Offensive wins above replacement">WAR</th>
        <th scope="col">PA</th>
        <th scope="col" className="mlb-wide">AB</th>
      </>}
      <th scope="col">HR</th>
      {!showOrder && <>
        <th scope="col" className="mlb-wide">RBI</th>
        <th scope="col" className="mlb-wide">BB</th>
        <th scope="col" className="mlb-wide">K</th>
      </>}
      <th scope="col">AVG</th>
      <th scope="col">OBP</th>
      <th scope="col">SLG</th>
      <th scope="col">OPS</th>
      {!showOrder && <th scope="col" className="mlb-wide">wOBA</th>}
    </tr></thead>
    <tbody>{sorted.map((b, i) => {
      const r = leagueRanks?.[b.batterId]
      return <tr key={b.batterId} className={i % 2 ? 'row-odd' : undefined}>
        {showOrder && <td className="mlb-rank">{i + 1}</td>}
        <th scope="row" className={isStar(b) ? 'mlb-star' : undefined}>{b.batterName}</th>
        <td className="td-left">{b.position}</td>
        <td className="td-left mlb-wide">{b.batHand ?? '—'}</td>
        {!showOrder && <>
          <td className={hiColor(b.oWar, 1, 0)}>{b.oWar.toFixed(1)}</td>
          <td>{b.plateAppearances}</td>
          <td className="mlb-wide">{b.atBats}</td>
        </>}
        <td>{b.homeRuns}</td>
        {!showOrder && <>
          <td className="mlb-wide">{b.rbi}</td>
          <td className="mlb-wide">{b.walks}</td>
          <td className="mlb-wide">{b.strikeouts}</td>
        </>}
        <td className={qColor(r?.avg, rankTotal)}>{fmtRate(b.avg)}</td>
        <td className={qColor(r?.obp, rankTotal)}>{fmtRate(b.obp)}</td>
        <td className={qColor(r?.slg, rankTotal)}>{fmtRate(b.slg)}</td>
        <td className={qColor(r?.ops, rankTotal)}>{fmtRate(b.ops)}</td>
        {!showOrder && <td className={`mlb-wide ${qColor(r?.woba, rankTotal)}`.trim()}>{fmtRate(b.woba)}</td>}
      </tr>
    })}</tbody>
  </table>
}
