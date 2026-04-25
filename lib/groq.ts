import type { StarterStats, ScheduleGame, BatterStats, BatterLeagueRanks, PitcherLeagueRanks } from './types'

interface GameNarrativeContext {
  awayName: string
  homeName: string
  awayAbbrev: string
  homeAbbrev: string
  awayTeamId: number
  homeTeamId: number
  awayWins: number
  awayLosses: number
  homeWins: number
  homeLosses: number
  awayNetRank: number
  homeNetRank: number
  awayOffRank: number
  homeOffRank: number
  awayPitRank: number
  homePitRank: number
  awayStarter: StarterStats | null
  homeStarter: StarterStats | null
  pitcherRanks: Record<number, PitcherLeagueRanks>
  homeBatters: BatterStats[]
  awayBatters: BatterStats[]
  batterRanks: Record<number, BatterLeagueRanks>
  homeRecentResults: ScheduleGame[]
  awayRecentResults: ScheduleGame[]
}

function computeStreak(results: ScheduleGame[], teamId: number): string {
  if (results.length === 0) return ''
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
  return `${first}${n}`
}

export async function generateGameNarrative(ctx: GameNarrativeContext): Promise<string | null> {
  const apiKey = process.env.GROQ_API_KEY
  if (!apiKey) return null

  const awayStreak = computeStreak(ctx.awayRecentResults, ctx.awayTeamId)
  const homeStreak = computeStreak(ctx.homeRecentResults, ctx.homeTeamId)

  // Find top batter (OPS top 15) across both lineups
  const allBatters = [
    ...ctx.awayBatters.map(b => ({ ...b, teamAbbrev: ctx.awayAbbrev })),
    ...ctx.homeBatters.map(b => ({ ...b, teamAbbrev: ctx.homeAbbrev })),
  ]
  let topBatter: { name: string; teamAbbrev: string; opsRank: number } | null = null
  for (const b of allBatters) {
    const rank = ctx.batterRanks[b.batterId]?.ops
    if (rank && rank <= 15 && (!topBatter || rank < topBatter.opsRank)) {
      topBatter = { name: b.batterName, teamAbbrev: b.teamAbbrev, opsRank: rank }
    }
  }

  const lines: string[] = [
    `${ctx.awayName} (${ctx.awayWins}-${ctx.awayLosses}, #${ctx.awayNetRank} overall, #${ctx.awayOffRank} offense, #${ctx.awayPitRank} pitching) at ${ctx.homeName} (${ctx.homeWins}-${ctx.homeLosses}, #${ctx.homeNetRank} overall, #${ctx.homeOffRank} offense, #${ctx.homePitRank} pitching)`,
  ]

  if (ctx.awayStarter) {
    const eraRank = ctx.pitcherRanks[ctx.awayStarter.pitcherId]?.era
    lines.push(`${ctx.awayAbbrev} starter: ${ctx.awayStarter.pitcherName} (ERA ${ctx.awayStarter.era?.toFixed(2) ?? 'N/A'}${eraRank ? `, #${eraRank} ERA in MLB` : ''}, FIP ${ctx.awayStarter.fip.toFixed(2)})`)
  }
  if (ctx.homeStarter) {
    const eraRank = ctx.pitcherRanks[ctx.homeStarter.pitcherId]?.era
    lines.push(`${ctx.homeAbbrev} starter: ${ctx.homeStarter.pitcherName} (ERA ${ctx.homeStarter.era?.toFixed(2) ?? 'N/A'}${eraRank ? `, #${eraRank} ERA in MLB` : ''}, FIP ${ctx.homeStarter.fip.toFixed(2)})`)
  }

  if (awayStreak) lines.push(`${ctx.awayAbbrev} recent streak: ${awayStreak}`)
  if (homeStreak) lines.push(`${ctx.homeAbbrev} recent streak: ${homeStreak}`)
  if (topBatter) lines.push(`Top batter in game: ${topBatter.name} (${topBatter.teamAbbrev}), #${topBatter.opsRank} OPS in MLB`)

  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        messages: [
          {
            role: 'system',
            content:
              "You are a sharp baseball analyst writing a 2-3 sentence game preview. Be specific, direct, and informative. Write for a fan who knows the game. Do not start with phrases like 'In this matchup' or 'Here's what to watch'. Use the stats to write something insightful about what makes this game interesting.",
          },
          { role: 'user', content: lines.join('\n') },
        ],
        max_tokens: 150,
        temperature: 0.7,
      }),
      cache: 'no-store',
    })

    if (!res.ok) return null
    const data = await res.json()
    return data.choices?.[0]?.message?.content?.trim() ?? null
  } catch {
    return null
  }
}
