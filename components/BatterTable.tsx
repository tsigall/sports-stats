import type { BatterStats, BatterLeagueRanks } from '@/lib/types'


interface Props {
  batters: BatterStats[]
  variant: 'regulars' | 'bench' | 'lineup'
  leagueRanks?: Record<number, BatterLeagueRanks>
}

function fmtRate(v: number): string {
  return v.toFixed(3).replace(/^0/, '')
}

function RankBadge({ rank }: { rank: number | undefined }) {
  if (!rank) return null
  return (
    <span style={{ fontSize: '10px', color: 'var(--color-text-muted)', marginLeft: '3px' }}>
      #{rank}
    </span>
  )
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
          const ranks = leagueRanks?.[b.batterId]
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
              {!showOrder && <td className={b.oWar >= 1 ? 'td-metric-pos' : b.oWar < 0 ? 'td-metric-neg' : ''}>
                {b.oWar.toFixed(1)}
              </td>}
              {!showOrder && <td>{b.plateAppearances}</td>}
              {!showOrder && <td>{b.atBats}</td>}
              <td style={{ whiteSpace: 'nowrap' }}>{b.homeRuns}<RankBadge rank={ranks?.hr} /></td>
              {!showOrder && <td style={{ whiteSpace: 'nowrap' }}>{b.rbi}<RankBadge rank={ranks?.rbi} /></td>}
              {!showOrder && <td style={{ whiteSpace: 'nowrap' }}>{b.walks}<RankBadge rank={ranks?.bb} /></td>}
              {!showOrder && <td>{b.strikeouts}</td>}
              <td style={{ whiteSpace: 'nowrap' }}>
                {fmtRate(b.avg)}<RankBadge rank={ranks?.avg} />
              </td>
              <td style={{ whiteSpace: 'nowrap' }}>
                {fmtRate(b.obp)}<RankBadge rank={ranks?.obp} />
              </td>
              <td style={{ whiteSpace: 'nowrap' }}>
                {fmtRate(b.slg)}<RankBadge rank={ranks?.slg} />
              </td>
              <td style={{ whiteSpace: 'nowrap' }}>
                {fmtRate(b.ops)}<RankBadge rank={ranks?.ops} />
              </td>
              {!showOrder && <td>{fmtRate(b.woba)}</td>}
            </tr>
          )
        })}
      </tbody>
    </table>
    </div>
  )
}
