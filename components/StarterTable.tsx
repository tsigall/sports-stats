import type { StarterStats } from '@/lib/types'

interface Props {
  starters: StarterStats[]
}

function formatIP(ip: number): string {
  const whole = Math.floor(ip)
  const outs = Math.round((ip - whole) * 3)
  return `${whole}.${outs}`
}

export default function StarterTable({ starters }: Props) {
  if (starters.length === 0) {
    return <p style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>No starter data available.</p>
  }

  const sorted = [...starters].sort((a, b) => b.war - a.war)

  return (
    <table className="data-table">
      <thead>
        <tr>
          <th className="th-left">Pitcher</th>
          <th>WAR</th>
          <th>FIP</th>
          <th>IP</th>
          <th>K/9</th>
          <th>BB/9</th>
        </tr>
      </thead>
      <tbody>
        {sorted.map((s, i) => (
          <tr key={s.pitcherId} className={i % 2 === 1 ? 'row-alt' : ''}>
            <td className="td-left td-primary">{s.pitcherName}</td>
            <td className={s.war >= 1 ? 'td-metric-pos' : s.war < 0.3 ? 'td-metric-neg' : ''} style={{ fontWeight: 700 }}>
              {s.war.toFixed(1)}
            </td>
            <td>{s.fip.toFixed(2)}</td>
            <td>{formatIP(s.inningsPitched)}</td>
            <td>{s.strikeoutsPer9.toFixed(1)}</td>
            <td>{s.walksPer9.toFixed(1)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
