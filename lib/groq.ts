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

function topBattersForTeam(
  batters: BatterStats[],
  batterRanks: Record<number, BatterLeagueRanks>,
  teamAbbrev: string,
  n: number,
): string[] {
  const ranked = batters
    .map(b => ({ b, opsRank: batterRanks[b.batterId]?.ops ?? 999 }))
    .sort((a, z) => a.opsRank - z.opsRank)
    .slice(0, n)

  return ranked.map(({ b, opsRank }) => {
    const rankStr = opsRank < 999 ? ` (OPS #${opsRank} MLB)` : ''
    return `  ${b.batterName} (${teamAbbrev}): .${Math.round(b.avg * 1000)} AVG, ${b.homeRuns} HR, ${b.rbi} RBI, ${b.ops.toFixed(3)} OPS${rankStr}`
  })
}

export async function generateGameNarrative(ctx: GameNarrativeContext): Promise<string | null> {
  const apiKey = process.env.GROQ_API_KEY
  if (!apiKey) return null

  const awayStreak = computeStreak(ctx.awayRecentResults, ctx.awayTeamId)
  const homeStreak = computeStreak(ctx.homeRecentResults, ctx.homeTeamId)

  const lines: string[] = []

  // Teams overview
  lines.push(`TEAMS`)
  lines.push(`${ctx.awayName} (${ctx.awayWins}-${ctx.awayLosses}): #${ctx.awayNetRank} overall, #${ctx.awayOffRank} offense, #${ctx.awayPitRank} pitching${awayStreak ? `, streak: ${awayStreak}` : ''}`)
  lines.push(`${ctx.homeName} (${ctx.homeWins}-${ctx.homeLosses}): #${ctx.homeNetRank} overall, #${ctx.homeOffRank} offense, #${ctx.homePitRank} pitching${homeStreak ? `, streak: ${homeStreak}` : ''} (home)`)

  // Starters
  lines.push(`\nSTARTERS`)
  for (const { s, abbrev } of [{ s: ctx.awayStarter, abbrev: ctx.awayAbbrev }, { s: ctx.homeStarter, abbrev: ctx.homeAbbrev }]) {
    if (s) {
      const eraRank = ctx.pitcherRanks[s.pitcherId]?.era
      const k9Rank = ctx.pitcherRanks[s.pitcherId]?.k9
      lines.push(`${s.pitcherName} (${abbrev}): ERA ${s.era?.toFixed(2) ?? 'N/A'}${eraRank ? ` (#${eraRank} MLB)` : ''}, FIP ${s.fip.toFixed(2)}, K/9 ${s.strikeoutsPer9.toFixed(1)}${k9Rank ? ` (#${k9Rank} MLB)` : ''}, BB/9 ${s.walksPer9.toFixed(1)}, WAR ${s.war.toFixed(1)}`)
    } else {
      lines.push(`${abbrev} starter: TBD`)
    }
  }

  // Top batters per team
  const awayTop = topBattersForTeam(ctx.awayBatters, ctx.batterRanks, ctx.awayAbbrev, 3)
  const homeTop = topBattersForTeam(ctx.homeBatters, ctx.batterRanks, ctx.homeAbbrev, 3)
  lines.push(`\nKEY BATTERS — ${ctx.awayAbbrev}`)
  lines.push(...awayTop)
  lines.push(`\nKEY BATTERS — ${ctx.homeAbbrev}`)
  lines.push(...homeTop)

  const systemPrompt = `You are a sharp baseball analyst writing a game preview for a knowledgeable fan.

Format your response EXACTLY like this — no deviations:
1 sentence of narrative context (the single most interesting storyline of this game)
• Bullet one: a pitching angle — compare or contrast the two starters, or flag a vulnerability
• Bullet two: an offensive angle — who in the lineup is the key threat and why, given the opposing pitcher
• Bullet three: context — standings, streak, or what's at stake

Rules:
- Synthesize, don't recite. Bad: "Colin Rea has a 3.00 ERA." Good: "Rea's 3.27 FIP gives Chicago a clear edge on the mound."
- Each bullet is one focused clause — no run-ons, no "and" chaining two ideas
- Use names and ranks; skip generic phrases like "both teams", "this matchup", "key players"
- Do not start the opening sentence with "In this matchup", "This game", or "Here's"
- Total response under 90 words`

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
          { role: 'system', content: systemPrompt },
          { role: 'user', content: lines.join('\n') },
        ],
        max_tokens: 180,
        temperature: 0.65,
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
