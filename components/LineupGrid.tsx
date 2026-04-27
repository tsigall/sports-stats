import type { BatterLineupEntry, BatterStats, BatterLeagueRanks } from '@/lib/types'

interface Props {
  lineups: BatterLineupEntry[][]      // each is a 9-deep batting order, most recent first
  batters: BatterStats[]              // team's batters (any depth) for name + woba lookup
  leagueRanks?: Record<number, BatterLeagueRanks>
  maxRows?: number                    // cap displayed unique lineups (default 6)
}

interface AggregatedLineup {
  signature: string
  order: BatterLineupEntry[]
  count: number
}

// Map a wOBA value to a green-tint background. Lighter = below avg, darker = elite.
// MLB league wOBA averages ~0.315; ~0.380 is elite, ~0.270 is poor.
function wobaToBg(woba: number | undefined, isDark: boolean): string {
  if (woba === undefined || woba <= 0) return 'transparent'
  // Normalize 0.260..0.400 -> 0..1
  const t = Math.max(0, Math.min(1, (woba - 0.260) / 0.140))
  if (isDark) {
    // Dark theme: dim green overlay, opacity scales with t
    const a = 0.05 + t * 0.30
    return `rgba(76, 175, 125, ${a.toFixed(2)})`
  } else {
    // Light theme: pale to medium green
    const a = 0.07 + t * 0.40
    return `rgba(26, 122, 58, ${a.toFixed(2)})`
  }
}

// Border style by handedness — strategic matchup signal in baseball.
// L = solid blue (lefty bat), R = solid charcoal (default), S = dashed accent (switch).
function handBorder(hand: string | undefined): { borderStyle: string; borderColor: string; borderWidth: string } {
  if (hand === 'L') return { borderStyle: 'solid', borderColor: '#4a7fb5', borderWidth: '2px' }
  if (hand === 'S') return { borderStyle: 'dashed', borderColor: '#c8432d', borderWidth: '2px' }
  return { borderStyle: 'solid', borderColor: 'var(--color-border)', borderWidth: '1px' }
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

export default function LineupGrid({ lineups, batters, leagueRanks, maxRows = 6 }: Props) {
  if (lineups.length === 0) {
    return (
      <p style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
        No recent lineups available yet.
      </p>
    )
  }

  const totalGames = lineups.length
  const aggregated = aggregate(lineups).slice(0, maxRows)
  const batterMap = new Map<number, BatterStats>(batters.map(b => [b.batterId, b]))

  return (
    <div className="lineup-grid-wrap">
      <div className="table-scroll">
        <table className="lineup-grid">
          <thead>
            <tr>
              <th style={{ width: '24px' }}></th>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => (
                <th key={n} className="lineup-slot-header">{n}</th>
              ))}
              <th className="lineup-pct-header">Pct</th>
            </tr>
          </thead>
          <tbody>
            {aggregated.map((agg, idx) => (
              <tr key={agg.signature}>
                <td className="lineup-rownum">{idx + 1}</td>
                {agg.order.map((entry, i) => {
                  const b = batterMap.get(entry.batterId)
                  const ranks = leagueRanks?.[entry.batterId]
                  const bg = wobaToBg(b?.woba, false)
                  const bgDark = wobaToBg(b?.woba, true)
                  const hand = b?.batHand ?? entry.batHand
                  const border = handBorder(hand)
                  // Surname only for compact display; fall back to boxscore name for off-roster players
                  const fullName = b?.batterName ?? entry.batterName ?? `#${entry.batterId}`
                  const surname = fullName.split(' ').slice(-1)[0]
                  // Show topmost rank if any in top 100
                  const topRank = [ranks?.ops, ranks?.obp, ranks?.slg, ranks?.avg]
                    .filter((r): r is number => typeof r === 'number')
                    .sort((a, b) => a - b)[0]
                  return (
                    <td key={i} className="lineup-cell-td">
                      <div
                        className="lineup-cell"
                        style={{
                          ['--lc-bg' as string]: bg,
                          ['--lc-bg-dark' as string]: bgDark,
                          borderStyle: border.borderStyle,
                          borderColor: border.borderColor,
                          borderWidth: border.borderWidth,
                        }}
                      >
                        <div className="lineup-cell-pos">{entry.position || '—'}</div>
                        <div className="lineup-cell-name" title={fullName}>
                          {surname}
                        </div>
                        <div className="lineup-cell-stat">
                          {b ? fmtRate(b.ops) : ''}
                          {topRank !== undefined && (
                            <span className="lineup-cell-rank"> #{topRank}</span>
                          )}
                        </div>
                      </div>
                    </td>
                  )
                })}
                <td className="lineup-pct">
                  {((agg.count / totalGames) * 100).toFixed(0)}%
                  <span className="lineup-pct-sub">{agg.count}/{totalGames}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="lineup-legend">
        Background green proportional to wOBA (darker = better hitter). Border:{' '}
        <span className="legend-swatch legend-swatch-r"></span> R-hand{' '}
        <span className="legend-swatch legend-swatch-l"></span> L-hand{' '}
        <span className="legend-swatch legend-swatch-s"></span> Switch.
        Pct = share of {totalGames} games this season.
      </div>
    </div>
  )
}
