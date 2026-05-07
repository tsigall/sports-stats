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
  if (rank === undefined) return ''
  if (rank <= Math.round(total * 0.25)) return 'td-metric-pos'
  if (rank > Math.round(total * 0.75)) return 'td-metric-neg'
  return ''
}

// Higher is better (WAR, wOBA)
function hiColor(val: number, green: number, red: number): string {
  if (val >= green) return 'td-metric-pos'
  if (val < red) return 'td-metric-neg'
  return ''
}

export default function BatterTable({ batters, variant, leagueRanks }: Props) {
  if (batters.length === 0) {
    return <p style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>No batter data available.</p>
  }

  const sorted = variant === 'lineup'
    ? batters
    : [...batters].sort(
        (a, b) => b.plateAppearances - a.plateAppearances || b.gamesPlayed - a.gamesPlayed
      )

  const showOrder = variant === 'lineup'

  function isStar(b: BatterStats): boolean {
    if (!leagueRanks) return false
    const r = leagueRanks[b.batterId]
    if (!r) return false
    return (r.obp ?? 999) <= 20 || (r.slg ?? 999) <= 20 || (r.ops ?? 999) <= 20
  }

  return (
    <div className="table-scroll">
    <table className="data-table">
      <thead>
        <tr>
          {showOrder && <th className="col-sticky-rank" style={{ width: '28px' }}>#</th>}
          <th className={showOrder ? 'col-sticky-team th-left' : 'col-sticky th-left'}>Player</th>
          <th>Pos</th>
          <th>B</th>
          {!showOrder && <th>oWAR</th>}
          {!showOrder && <th>PA</th>}
          {!showOrder && <th>AB</th>}
          <th>HR</th>
          {!showOrder && <th>RBI</th>}
          {!showOrder && <th>BB</th>}
          {!showOrder && <th>K</th>}
          <th>AVG</th>
          <th>OBP</th>
          <th>SLG</th>
          <th>OPS</th>
          {!showOrder && <th>wOBA</th>}
        </tr>
      </thead>
      <tbody>
        {sorted.map((b, i) => {
          const r = leagueRanks?.[b.batterId]
          const star = isStar(b)
          return (
            <tr key={b.batterId} className={i % 2 === 1 ? 'row-odd' : 'row-even'}>
              {showOrder && <td className="col-sticky-rank td-muted">{i + 1}</td>}
              <td className={`${showOrder ? 'col-sticky-team' : 'col-sticky'} td-left td-primary`}
                  style={star ? { fontWeight: 700 } : undefined}>
                {b.batterName}
              </td>
              <td className="td-muted">{b.position}</td>
              <td className="td-muted">{b.batHand ?? '—'}</td>
              {!showOrder && <td className={hiColor(b.oWar, 1, 0)}>{b.oWar.toFixed(1)}</td>}
              {!showOrder && <td>{b.plateAppearances}</td>}
              {!showOrder && <td>{b.atBats}</td>}
              <td>{b.homeRuns}</td>
              {!showOrder && <td>{b.rbi}</td>}
              {!showOrder && <td>{b.walks}</td>}
              {!showOrder && <td>{b.strikeouts}</td>}
              <td className={qColor(r?.avg, 100)}>{fmtRate(b.avg)}</td>
              <td className={qColor(r?.obp, 100)}>{fmtRate(b.obp)}</td>
              <td className={qColor(r?.slg, 100)}>{fmtRate(b.slg)}</td>
              <td className={qColor(r?.ops, 100)}>{fmtRate(b.ops)}</td>
              {!showOrder && <td className={hiColor(b.woba, 0.370, 0.290)}>{fmtRate(b.woba)}</td>}
            </tr>
          )
        })}
        <tr>
          <td colSpan={99} className="table-footnote">Green = top 25% · Red = bottom 25% among ranked MLB players</td>
        </tr>
      </tbody>
    </table>
    </div>
  )
}
