import type { CSSProperties } from 'react'
import type { BatterLineupEntry, BatterStats, BatterLeagueRanks } from '@/lib/types'

interface Props {
  lineups: BatterLineupEntry[][]      // each is a 9-deep batting order, most recent first
  batters: BatterStats[]              // team's batters (any depth) for name + woba lookup
  leagueRanks?: Record<number, BatterLeagueRanks>
  maxLineups?: number                 // cap displayed unique lineups, shown as columns (default 4)
}

interface AggregatedLineup {
  signature: string
  order: BatterLineupEntry[]
  count: number
}

// Green tint strength for a wOBA: .260 and below is 5%, .400 and above is 38%.
function heat(woba: number | undefined): string {
  if (woba === undefined || woba <= 0) return '0%'
  const t = Math.max(0, Math.min(1, (woba - 0.260) / 0.140))
  return `${Math.round(5 + t * 33)}%`
}

function aggregate(lineups: BatterLineupEntry[][]): AggregatedLineup[] {
  const map = new Map<string, AggregatedLineup>()
  for (const lineup of lineups) {
    const sig = lineup.map(e => e.batterId).join('-')
    const existing = map.get(sig)
    if (existing) {
      existing.count++
    } else {
      map.set(sig, { signature: sig, order: lineup, count: 1 })
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count)
}

function fmtRate(v: number): string {
  return v.toFixed(3).replace(/^0/, '')
}

export default function LineupGrid({ lineups, batters, leagueRanks, maxLineups = 4 }: Props) {
  if (lineups.length === 0) {
    return <p className="mlb-note">No recent lineups available yet.</p>
  }

  const totalGames = lineups.length
  const aggregated = aggregate(lineups).slice(0, maxLineups)
  const batterMap = new Map<number, BatterStats>(batters.map(b => [b.batterId, b]))
  const slots = [1, 2, 3, 4, 5, 6, 7, 8, 9]

  return <>
    <table className="data-table nfl-table mlb-table mlb-lineups">
      <caption className="sr-only">Most-used batting orders this season</caption>
      <thead><tr>
        <th scope="col" className="mlb-rank" aria-label="Batting order">#</th>
        {aggregated.map(agg => <th key={agg.signature} scope="col" className="th-left">{agg.count} of {totalGames} ({((agg.count / totalGames) * 100).toFixed(0)}%)</th>)}
      </tr></thead>
      <tbody>{slots.map(slot => <tr key={slot}>
        <td className="mlb-rank">{slot}</td>
        {aggregated.map(agg => {
          const entry = agg.order[slot - 1]
          const b = entry ? batterMap.get(entry.batterId) : undefined
          const ranks = entry ? leagueRanks?.[entry.batterId] : undefined
          const hand = b?.batHand ?? entry?.batHand
          // Surname only; fall back to the boxscore name for players no longer on the roster.
          const fullName = b?.batterName ?? entry?.batterName ?? `#${entry?.batterId ?? ''}`
          const topRank = [ranks?.ops, ranks?.obp, ranks?.slg, ranks?.avg]
            .filter((r): r is number => typeof r === 'number')
            .sort((x, y) => x - y)[0]
          return <td key={agg.signature} style={{ '--heat': heat(b?.woba) } as CSSProperties}>
            <span className="mlb-lineup-cell">
              <span className="mlb-lineup-name" title={fullName}>{fullName.replace(/ (Jr|Sr)\.$/, '').split(' ').slice(-1)[0]}</span>
              <span className="mlb-lineup-pos">{entry?.position || '—'}{hand ? `/${hand}` : ''}</span>
              <span className="mlb-lineup-ops">{b ? fmtRate(b.ops) : ''}<span className="metric-rank">{topRank}</span></span>
            </span>
          </td>
        })}
      </tr>)}</tbody>
    </table>
    <p className="mlb-note">Position/bats, then season OPS and the player&apos;s best league rank in AVG, OBP, SLG or OPS. Darker green is a higher wOBA.</p>
  </>
}
