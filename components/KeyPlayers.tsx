import type { ReactNode } from 'react'
import type { BatterStats, StarterStats, BatterLeagueRanks, PitcherLeagueRanks } from '@/lib/types'

interface Props {
  batters: BatterStats[]
  rotation: StarterStats[]
  bullpen: StarterStats[]
  batterRanks?: Record<number, BatterLeagueRanks>
  pitcherRanks?: Record<number, PitcherLeagueRanks>
  label?: string
  starter?: StarterStats | null
}

function fmtRate(v: number): string {
  return v.toFixed(3).replace(/^0/, '')
}

function RankBadge({ rank }: { rank: number | undefined }) {
  if (!rank) return null
  return <span className="metric-rank" aria-label={`Rank ${rank}`}>{rank}</span>
}

function assignBatterRole(b: BatterStats, ranks?: BatterLeagueRanks): string {
  const iso = b.slg - b.avg
  const kPct = b.plateAppearances > 0 ? b.strikeouts / b.plateAppearances : 1
  const opsRank = ranks?.ops ?? 999
  const obpRank = ranks?.obp ?? 999
  if (opsRank <= 20) return 'Complete Hitter'
  if (iso > 0.18) return 'Power'
  if (obpRank <= 20) return 'OBP Machine'
  if (kPct < 0.18 && b.avg >= 0.275) return 'Contact'
  return 'Lineup Anchor'
}

interface Row {
  id: number
  name: string
  pos: string
  role: string
  stats: ReactNode
}

export default function KeyPlayers({ batters, rotation, bullpen, batterRanks, pitcherRanks, label, starter }: Props) {
  const rows: Row[] = []

  const sortedBatters = [...batters].sort((a, b) => b.oWar - a.oWar)
  for (let i = 0; i < Math.min(2, sortedBatters.length); i++) {
    const b = sortedBatters[i]
    if (i === 1 && b.oWar < 0.5) break
    const ranks = batterRanks?.[b.batterId]
    rows.push({
      id: b.batterId,
      name: b.batterName,
      pos: b.position,
      role: assignBatterRole(b, ranks),
      stats: (
        <>
          <span className="kp-stat">{b.oWar.toFixed(1)} oWAR</span>
          <span className="kp-stat">{b.homeRuns} HR</span>
          <span className="kp-stat">{fmtRate(b.avg)}<RankBadge rank={ranks?.avg} /></span>
          <span className="kp-stat">{fmtRate(b.obp)}<RankBadge rank={ranks?.obp} /></span>
          <span className="kp-stat">{fmtRate(b.slg)}<RankBadge rank={ranks?.slg} /></span>
        </>
      ),
    })
  }

  const starterToShow = starter !== undefined ? starter : (rotation.length > 0 ? [...rotation].sort((a, b) => b.war - a.war)[0] : null)
  if (starterToShow) {
    const ranks = pitcherRanks?.[starterToShow.pitcherId]
    const isGameStarter = starter !== undefined
    rows.push({
      id: starterToShow.pitcherId,
      name: starterToShow.pitcherName,
      pos: 'SP',
      role: isGameStarter ? "Today's Starter" : (starterToShow.strikeoutsPer9 >= 10.5 ? 'Strikeout Ace' : 'Ace'),
      stats: (
        <>
          <span className="kp-stat">{starterToShow.war.toFixed(1)} WAR</span>
          <span className="kp-stat">{starterToShow.fip.toFixed(2)} FIP</span>
          <span className="kp-stat">{starterToShow.strikeoutsPer9.toFixed(1)} K/9<RankBadge rank={ranks?.k9} /></span>
          <span className="kp-stat">{starterToShow.walksPer9.toFixed(1)} BB/9</span>
          {starterToShow.era !== undefined && <span className="kp-stat">{starterToShow.era.toFixed(2)} ERA<RankBadge rank={ranks?.era} /></span>}
        </>
      ),
    })
  }

  if (bullpen.length > 0) {
    const fireman = [...bullpen].sort((a, b) => b.war - a.war)[0]
    const ranks = pitcherRanks?.[fireman.pitcherId]
    rows.push({
      id: fireman.pitcherId,
      name: fireman.pitcherName,
      pos: 'RP',
      role: 'Fireman',
      stats: (
        <>
          <span className="kp-stat">{fireman.war.toFixed(1)} WAR</span>
          <span className="kp-stat">{fireman.fip.toFixed(2)} FIP</span>
          <span className="kp-stat">{fireman.strikeoutsPer9.toFixed(1)} K/9<RankBadge rank={ranks?.k9} /></span>
          {fireman.era !== undefined && <span className="kp-stat">{fireman.era.toFixed(2)} ERA<RankBadge rank={ranks?.era} /></span>}
        </>
      ),
    })
  }

  if (rows.length === 0) return null

  return (
    <div className="key-players">
      {label && <div className="section-label kp-label">Key Players — {label}</div>}
      <div className="kp-rows">
        {rows.map(row => (
          <div key={row.id} className="kp-row">
            <div className="kp-role">{row.role}</div>
            <div className="kp-name">
              {row.name}
              <span className="kp-pos">{row.pos}</span>
            </div>
            <div className="kp-stats">{row.stats}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
