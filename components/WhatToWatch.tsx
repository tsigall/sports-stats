import type { ReactNode } from 'react'
import type { BatterStats, StarterStats, ScheduleGame, BatterLeagueRanks, PitcherLeagueRanks } from '@/lib/types'

interface Props {
  homeTeamId: number
  awayTeamId: number
  homeName: string
  awayName: string
  homeAbbrev: string
  awayAbbrev: string
  homeNetRank: number
  awayNetRank: number
  homeOffRank: number
  awayOffRank: number
  homePitRank: number
  awayPitRank: number
  homeStarter: StarterStats | null
  awayStarter: StarterStats | null
  pitcherRanks: Record<number, PitcherLeagueRanks>
  homeBatters: BatterStats[]
  awayBatters: BatterStats[]
  batterRanks: Record<number, BatterLeagueRanks>
  homeRecentResults: ScheduleGame[]
  awayRecentResults: ScheduleGame[]
  narrative?: string | null
  upcomingGame?: boolean
}

function computeStreak(results: ScheduleGame[], teamId: number): { type: string; n: number } {
  if (results.length === 0) return { type: '', n: 0 }
  const isWin = (g: ScheduleGame) =>
    g.homeTeamId === teamId
      ? (g.homeScore ?? 0) > (g.awayScore ?? 0)
      : (g.awayScore ?? 0) > (g.homeScore ?? 0)
  const first = isWin(results[0]) ? 'W' : 'L'
  let n = 0
  for (const g of results) {
    if ((isWin(g) ? 'W' : 'L') === first) n++
    else break
  }
  return { type: first, n }
}

export default function WhatToWatch({
  homeTeamId, awayTeamId,
  homeName, awayName, homeAbbrev, awayAbbrev,
  homeNetRank, awayNetRank,
  homeOffRank, awayOffRank,
  homePitRank, awayPitRank,
  homeStarter, awayStarter,
  pitcherRanks, homeBatters, awayBatters, batterRanks,
  homeRecentResults, awayRecentResults,
  narrative,
  upcomingGame,
}: Props) {
  const bullets: string[] = []

  const homeStreak = computeStreak(homeRecentResults, homeTeamId)
  const awayStreak = computeStreak(awayRecentResults, awayTeamId)

  // Elite batter in either lineup (OPS top 10) — highest-signal callout
  const allBatters = [
    ...homeBatters.map(b => ({ ...b, teamAbbrev: homeAbbrev })),
    ...awayBatters.map(b => ({ ...b, teamAbbrev: awayAbbrev })),
  ]
  for (const b of allBatters) {
    const rank = batterRanks[b.batterId]?.ops
    if (rank && rank <= 10) {
      bullets.push(`Watch ${b.batterName} (${b.teamAbbrev}) — OPS #${rank} in MLB.`)
      break // one player callout is enough
    }
  }

  // Elite probable starters (ERA top 10)
  for (const { s, abbrev } of [
    { s: awayStarter, abbrev: awayAbbrev },
    { s: homeStarter, abbrev: homeAbbrev },
  ]) {
    if (!s) continue
    const rank = pitcherRanks[s.pitcherId]?.era
    if (rank && rank <= 10) {
      bullets.push(`${s.pitcherName} (${abbrev}) on the mound — ERA rank #${rank} in MLB.`)
    }
  }

  // Top-5 team offense
  if (homeOffRank <= 5) bullets.push(`${homeName} are the #${homeOffRank} offense in baseball.`)
  if (awayOffRank <= 5) bullets.push(`${awayName} are the #${awayOffRank} offense in baseball.`)

  // Top-5 team pitching
  if (homePitRank <= 5) bullets.push(`${homeName}'s staff ranks #${homePitRank} in MLB.`)
  if (awayPitRank <= 5) bullets.push(`${awayName}'s staff ranks #${awayPitRank} in MLB.`)

  // Bottom-5 pitching (run-scoring opportunity)
  if (homePitRank >= 26) bullets.push(`${homeName}'s pitching ranks #${homePitRank} — ${awayAbbrev} bats could have a field day.`)
  if (awayPitRank >= 26) bullets.push(`${awayName}'s pitching ranks #${awayPitRank} — ${homeAbbrev} bats could have a field day.`)

  // Win streaks (≥ 3)
  if (awayStreak.type === 'W' && awayStreak.n >= 3)
    bullets.push(`${awayName} roll in riding a ${awayStreak.n}-game win streak.`)
  if (homeStreak.type === 'W' && homeStreak.n >= 3)
    bullets.push(`${homeName} come in riding a ${homeStreak.n}-game win streak.`)

  // Losing streaks (≥ 4)
  if (awayStreak.type === 'L' && awayStreak.n >= 4)
    bullets.push(`${awayName} have dropped ${awayStreak.n} straight — looking to stop the slide.`)
  if (homeStreak.type === 'L' && homeStreak.n >= 4)
    bullets.push(`${homeName} have dropped ${homeStreak.n} straight — looking to stop the slide.`)

  // Quality contrast
  const rankGap = Math.abs(homeNetRank - awayNetRank)
  if (homeNetRank <= 5 && awayNetRank <= 5) {
    bullets.push(`Marquee matchup — #${awayNetRank} vs. #${homeNetRank} overall in baseball.`)
  } else if (rankGap >= 15) {
    const [better, worse, betterRank, worseRank] = homeNetRank < awayNetRank
      ? [homeName, awayName, homeNetRank, awayNetRank]
      : [awayName, homeName, awayNetRank, homeNetRank]
    bullets.push(`Clear quality gap — ${better} (#${betterRank} overall) faces ${worse} (#${worseRank}).`)
  }

  const wrapper = (children: ReactNode) => (
    <div style={{
      margin: '0 0 14px',
      padding: '10px 12px',
      background: 'var(--color-row-alt)',
      borderLeft: '3px solid var(--color-accent)',
    }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: '6px' }}>
        <div style={{
          fontSize: '10px',
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: '0.9px',
          color: 'var(--color-text-muted)',
        }}>
          What to Watch
        </div>
        {narrative && !upcomingGame && (
          <div
            title="Generated by an AI model from the stats on this page"
            style={{ fontSize: '9px', color: 'var(--color-text-muted)', letterSpacing: '0.5px' }}
          >
            AI Generated
          </div>
        )}
      </div>
      {children}
    </div>
  )

  if (upcomingGame) {
    // Future games: show the rule-based bullets (built from season stats that
    // already exist) with a note that the AI preview lands on game day.
    const upcoming = bullets.slice(0, 5)
    if (upcoming.length === 0) {
      return wrapper(
        <p style={{ margin: 0, fontSize: '12px', color: 'var(--color-text-muted)', fontStyle: 'italic' }}>
          AI overview available on gameday.
        </p>
      )
    }
    return wrapper(
      <div>
        <ul style={{ margin: 0, padding: '0 0 0 16px', listStyle: 'disc' }}>
          {upcoming.map((b, i) => (
            <li key={i} style={{ fontSize: '12px', color: 'var(--color-text-secondary)', lineHeight: 1.65, marginBottom: '1px' }}>
              {b}
            </li>
          ))}
        </ul>
        <p style={{ margin: '6px 0 0', fontSize: '10px', color: 'var(--color-text-muted)', fontStyle: 'italic' }}>
          AI preview available on game day.
        </p>
      </div>
    )
  }

  if (narrative) {
    const parts = narrative.split('\n').map(l => l.trim()).filter(Boolean)
    const intro = parts.find(l => !l.startsWith('•'))
    const bullets2 = parts.filter(l => l.startsWith('•')).map(l => l.slice(1).trim())
    return wrapper(
      <div>
        {intro && (
          <p style={{ margin: '0 0 6px', fontSize: '12px', color: 'var(--color-text-secondary)', lineHeight: 1.65 }}>
            {intro}
          </p>
        )}
        {bullets2.length > 0 && (
          <ul style={{ margin: 0, padding: '0 0 0 16px', listStyle: 'disc' }}>
            {bullets2.map((b, i) => (
              <li key={i} style={{ fontSize: '12px', color: 'var(--color-text-secondary)', lineHeight: 1.65, marginBottom: '1px' }}>
                {b}
              </li>
            ))}
          </ul>
        )}
      </div>
    )
  }

  const displayed = bullets.slice(0, 5)
  if (displayed.length === 0) return null

  return wrapper(
    <ul style={{ margin: 0, padding: '0 0 0 16px', listStyle: 'disc' }}>
      {displayed.map((b, i) => (
        <li key={i} style={{ fontSize: '12px', color: 'var(--color-text-secondary)', lineHeight: 1.65, marginBottom: '1px' }}>
          {b}
        </li>
      ))}
    </ul>
  )
}
