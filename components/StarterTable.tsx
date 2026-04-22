import type { StarterStats, PitcherLeagueRanks } from '@/lib/types'

interface Props {
  starters: StarterStats[]
  leagueRanks?: Record<number, PitcherLeagueRanks>
}

function formatIP(ip: number): string {
  const whole = Math.floor(ip)
  const outs = Math.round((ip - whole) * 3)
  return `${whole}.${outs}`
}

function RankBadge({ rank }: { rank: number | undefined }) {
  if (!rank) return null
  return (
    <span style={{ fontSize: '10px', color: 'var(--color-text-muted)', marginLeft: '3px' }}>
      #{rank}
    </span>
  )
}

export default function StarterTable({ starters, leagueRanks }: Props) {
  if (starters.length === 0) {
    return <p style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>No starter data available.</p>
  }

  const sorted = [...starters].sort((a, b) => b.war - a.war)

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
          const ranks = leagueRanks?.[s.pitcherId]
          const star = isStar(s)
          return (
            <tr key={s.pitcherId} className={i % 2 === 1 ? 'row-odd' : 'row-even'}>
              <td className="col-sticky td-left td-primary" style={star ? { fontWeight: 700 } : undefined}>
                {s.pitcherName}
              </td>
              <td className={s.war >= 1 ? 'td-metric-pos' : s.war < 0.3 ? 'td-metric-neg' : ''}>
                {s.war.toFixed(1)}
              </td>
              <td>{s.fip.toFixed(2)}</td>
              <td>{formatIP(s.inningsPitched)}</td>
              <td style={{ whiteSpace: 'nowrap' }}>{s.strikeoutsPer9.toFixed(1)}<RankBadge rank={ranks?.k9} /></td>
              <td>{s.walksPer9.toFixed(1)}</td>
              <td className="td-muted" style={{ whiteSpace: 'nowrap' }}>
                {s.era !== undefined ? s.era.toFixed(2) : '—'}
                {ranks?.era && <RankBadge rank={ranks.era} />}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
    </div>
  )
}
