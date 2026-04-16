import type { StarterStats } from '@/lib/types'

interface Props {
  starters: StarterStats[]
}

// Baseball convention: 66.667 innings displays as "66.2" (66 innings + 2 outs)
function formatIP(ip: number): string {
  const whole = Math.floor(ip)
  const outs = Math.round((ip - whole) * 3)
  return `${whole}.${outs}`
}

const th: React.CSSProperties = { padding: '4px 8px', fontSize: '11px', background: '#e8e8e8', borderBottom: '1px solid #999', textAlign: 'center' }
const td: React.CSSProperties = { padding: '3px 8px', fontSize: '12px', textAlign: 'center', borderBottom: '1px solid #ddd' }

export default function StarterTable({ starters }: Props) {
  if (starters.length === 0) {
    return <p style={{ fontSize: '12px', color: '#888' }}>No starter data available.</p>
  }

  const sorted = [...starters].sort((a, b) => b.war - a.war)

  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
      <thead>
        <tr>
          <th style={{ ...th, textAlign: 'left' }}>Pitcher</th>
          <th style={th}>WAR</th>
          <th style={th}>FIP</th>
          <th style={th}>IP</th>
          <th style={th}>K/9</th>
          <th style={th}>BB/9</th>
        </tr>
      </thead>
      <tbody>
        {sorted.map((s, i) => (
          <tr key={s.pitcherId} style={{ background: i % 2 === 1 ? '#f5f5f5' : '#fff' }}>
            <td style={{ ...td, textAlign: 'left' }}>{s.pitcherName}</td>
            <td style={{ ...td, fontWeight: 700, color: s.war >= 1 ? '#006600' : s.war < 0.3 ? '#cc0000' : '#444' }}>
              {s.war.toFixed(1)}
            </td>
            <td style={td}>{s.fip.toFixed(2)}</td>
            <td style={td}>{formatIP(s.inningsPitched)}</td>
            <td style={td}>{s.strikeoutsPer9.toFixed(1)}</td>
            <td style={td}>{s.walksPer9.toFixed(1)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
