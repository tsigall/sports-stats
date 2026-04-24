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
  return (
    <span style={{ fontSize: '10px', color: 'var(--color-text-muted)', marginLeft: '2px' }}>
      #{rank}
    </span>
  )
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

function bestRankTag(ranks?: BatterLeagueRanks): string | null {
  if (!ranks) return null
  const opts = [
    { label: 'OPS', rank: ranks.ops ?? 999 },
    { label: 'OBP', rank: ranks.obp ?? 999 },
    { label: 'SLG', rank: ranks.slg ?? 999 },
  ]
  const best = opts.reduce((a, b) => (a.rank < b.rank ? a : b))
  return best.rank <= 100 ? `${best.label} #${best.rank}` : null
}

interface Card {
  id: number
  name: string
  pos: string
  role: string
  line1: ReactNode
  line2: ReactNode
  rankTag: string | null
}

export default function KeyPlayers({ batters, rotation, bullpen, batterRanks, pitcherRanks, label, starter }: Props) {
  const cards: Card[] = []

  // Top 2 batters by oWAR
  const sortedBatters = [...batters].sort((a, b) => b.oWar - a.oWar)
  for (let i = 0; i < Math.min(2, sortedBatters.length); i++) {
    const b = sortedBatters[i]
    if (i === 1 && b.oWar < 0.5) break
    const ranks = batterRanks?.[b.batterId]
    cards.push({
      id: b.batterId,
      name: b.batterName,
      pos: b.position,
      role: assignBatterRole(b, ranks),
      line1: <>{b.oWar.toFixed(1)} oWAR · {b.homeRuns} HR<RankBadge rank={ranks?.hr} /></>,
      line2: <>{fmtRate(b.avg)}<RankBadge rank={ranks?.avg} /> / {fmtRate(b.obp)}<RankBadge rank={ranks?.obp} /> / {fmtRate(b.slg)}<RankBadge rank={ranks?.slg} /></>,
      rankTag: bestRankTag(ranks),
    })
  }

  // Starting pitcher: use game's probable starter if available, otherwise fall back to ace
  const starterToShow = starter !== undefined ? starter : (rotation.length > 0 ? [...rotation].sort((a, b) => b.war - a.war)[0] : null)
  if (starterToShow) {
    const ranks = pitcherRanks?.[starterToShow.pitcherId]
    const isGameStarter = starter !== undefined
    cards.push({
      id: starterToShow.pitcherId,
      name: starterToShow.pitcherName,
      pos: 'SP',
      role: isGameStarter ? "Today's Starter" : (starterToShow.strikeoutsPer9 >= 10.5 ? 'Strikeout Ace' : 'Ace'),
      line1: <>{starterToShow.war.toFixed(1)} WAR · {starterToShow.fip.toFixed(2)} FIP</>,
      line2: <>{starterToShow.strikeoutsPer9.toFixed(1)} K/9<RankBadge rank={ranks?.k9} /> · {starterToShow.walksPer9.toFixed(1)} BB/9</>,
      rankTag: ranks?.era ? `ERA #${ranks.era}` : null,
    })
  }

  // Fireman
  if (bullpen.length > 0) {
    const fireman = [...bullpen].sort((a, b) => b.war - a.war)[0]
    const ranks = pitcherRanks?.[fireman.pitcherId]
    cards.push({
      id: fireman.pitcherId,
      name: fireman.pitcherName,
      pos: 'RP',
      role: 'Fireman',
      line1: <>{fireman.war.toFixed(1)} WAR · {fireman.fip.toFixed(2)} FIP</>,
      line2: <>{fireman.strikeoutsPer9.toFixed(1)} K/9<RankBadge rank={ranks?.k9} /></>,
      rankTag: ranks?.era ? `ERA #${ranks.era}` : null,
    })
  }

  if (cards.length === 0) return null

  return (
    <div style={{ marginBottom: '14px' }}>
      {label && (
        <div className="section-label" style={{ marginTop: '10px', marginBottom: '6px' }}>
          Key Players — {label}
        </div>
      )}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        {cards.map(card => (
          <div key={card.id} style={{
            flex: '0 0 auto',
            minWidth: '155px',
            maxWidth: '195px',
            padding: '8px 10px',
            borderLeft: '2px solid var(--color-accent)',
            background: 'var(--color-row-alt)',
          }}>
            <div style={{
              fontSize: '9px',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.9px',
              color: 'var(--color-accent)',
              marginBottom: '3px',
            }}>
              {card.role}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '2px' }}>
              <span style={{ fontSize: '12px', fontWeight: 700, fontFamily: 'var(--font-sans)', color: 'var(--color-text-primary)' }}>
                {card.name}
              </span>
              <span style={{ fontSize: '10px', color: 'var(--color-text-muted)', marginLeft: '4px', flexShrink: 0 }}>
                {card.pos}
              </span>
            </div>
            {card.rankTag && (
              <div style={{ fontSize: '10px', fontWeight: 600, color: 'var(--color-metric-pos)', marginBottom: '3px' }}>
                {card.rankTag}
              </div>
            )}
            <div style={{ fontSize: '11px', color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>
              {card.line1}
            </div>
            <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', lineHeight: 1.5 }}>
              {card.line2}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
