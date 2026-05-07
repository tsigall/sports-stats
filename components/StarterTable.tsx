import type { StarterStats, PitcherLeagueRanks } from '@/lib/types'

interface Props {
  starters: StarterStats[]
  leagueRanks?: Record<number, PitcherLeagueRanks>
  variant?: 'starter' | 'bullpen'
}

function formatIP(ip: number): string {
  const whole = Math.floor(ip)
  const outs = Math.round((ip - whole) * 3)
  return `${whole}.${outs}`
}

// Top/bottom quartile coloring based on league rank (out of `total` ranked players)
function qColor(rank: number | undefined, total: number): string {
  if (rank === undefined) return ''
  if (rank <= Math.round(total * 0.25)) return 'td-metric-pos'
  if (rank > Math.round(total * 0.75)) return 'td-metric-neg'
  return ''
}

// Higher is better
function hiColor(val: number, green: number, red: number): string {
  if (val >= green) return 'td-metric-pos'
  if (val < red) return 'td-metric-neg'
  return ''
}

// Lower is better (ERA, FIP, BB/9)
function loColor(val: number, green: number, red: number): string {
  if (val <= green) return 'td-metric-pos'
  if (val > red) return 'td-metric-neg'
  return ''
}

export default function StarterTable({ starters, leagueRanks, variant = 'starter' }: Props) {
  if (starters.length === 0) {
    return <p style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>No starter data available.</p>
  }

  const sorted = [...starters].sort((a, b) => b.war - a.war)

  const isBullpen = variant === 'bullpen'

  // Bullpen: WAR accumulates slower (fewer IP), BB/9 tolerance slightly higher
  const warGreen = isBullpen ? 0.3 : 1.0
  const warRed   = isBullpen ? 0.0 : 0.3
  const bbGreen  = isBullpen ? 3.0 : 2.5
  const bbRed    = isBullpen ? 4.5 : 4.0

  function isStar(s: StarterStats): boolean {
    if (!leagueRanks) return false
    const r = leagueRanks[s.pitcherId]
    return (r?.era ?? 999) <= 20
  }

  return (
    <div className="table-scroll">
    <table className="data-table">
      <thead>
        <tr>
          <th className="col-sticky th-left">Pitcher</th>
          <th>WAR</th>
          <th>FIP</th>
          <th>IP</th>
          <th>K/9</th>
          <th>BB/9</th>
          <th>ERA</th>
        </tr>
      </thead>
      <tbody>
        {sorted.map((s, i) => {
          const r = leagueRanks?.[s.pitcherId]
          const star = isStar(s)
          return (
            <tr key={s.pitcherId} className={i % 2 === 1 ? 'row-odd' : 'row-even'}>
              <td className="col-sticky td-left td-primary" style={star ? { fontWeight: 700 } : undefined}>
                {s.pitcherName}
              </td>
              <td className={hiColor(s.war, warGreen, warRed)}>{s.war.toFixed(1)}</td>
              <td className={loColor(s.fip, 3.50, 4.50)}>{s.fip.toFixed(2)}</td>
              <td>{formatIP(s.inningsPitched)}</td>
              <td className={qColor(r?.k9, 200)}>{s.strikeoutsPer9.toFixed(1)}</td>
              <td className={loColor(s.walksPer9, bbGreen, bbRed)}>{s.walksPer9.toFixed(1)}</td>
              <td className={qColor(r?.era, 200)}>
                {s.era !== undefined ? s.era.toFixed(2) : '—'}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
    </div>
  )
}
