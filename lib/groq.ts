import { unstable_cache } from 'next/cache'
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

async function generateGameNarrativeRaw(ctx: GameNarrativeContext): Promise<string | null> {
  const apiKey = process.env.GROQ_API_KEY
  if (!apiKey) return null

  const awayStreak = computeStreak(ctx.awayRecentResults, ctx.awayTeamId)
  const homeStreak = computeStreak(ctx.homeRecentResults, ctx.homeTeamId)

  const lines: string[] = []

  // Teams overview
  lines.push(`TEAMS`)
  lines.push(`${ctx.awayName}: #${ctx.awayNetRank} overall, #${ctx.awayOffRank} offense, #${ctx.awayPitRank} pitching`)
  lines.push(`${ctx.homeName}: #${ctx.homeNetRank} overall, #${ctx.homeOffRank} offense, #${ctx.homePitRank} pitching (home)`)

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

  const systemPrompt = `You are a baseball analyst preparing a viewer who is about to watch this game. Your job is to tell them what to look for ON THE FIELD — specific matchups and dynamics that will determine the outcome.

Think like this: in football you'd say "watch how the cornerbacks handle the 2-TE sets" or "this linebacker is crucial because the QB loves the middle of the field." Do the same for baseball — pitcher vs. lineup interactions, a specific batter who is the key threat given the opposing starter's profile, a tactical angle that will matter.

Format your response EXACTLY like this:
1 sentence naming the central on-field dynamic to watch
• Bullet one: address the AWAY starter specifically — how does his profile (K rate, command, FIP) set up against the home lineup?
• Bullet two: address the HOME starter specifically — how does his profile set up against the away lineup?
• Bullet three: the key individual matchup — one specific batter who is the pivotal threat given the opposing pitcher's profile, and exactly why
• Bullet four: one crucial situational angle (bullpen exposure risk, a lineup vulnerability, a platoon edge, or something else that will likely decide the game)

Rules:
- NEVER mention standings, win streaks, or what a win means for the standings
- NEVER say "reeling", "momentum", "statement game", or anything about records
- Each bullet is one focused idea — no run-ons
- Synthesize: Bad: "Sasaki has a 6.11 ERA." Good: "Sasaki's shaky command (6.0 BB/9) could hand Chicago a short outing and early bullpen exposure."
- Use player names and specific stats to justify every claim
- Total response under 120 words`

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
        max_tokens: 220,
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

export function generateGameNarrative(gameId: number, ctx: GameNarrativeContext): Promise<string | null> {
  return unstable_cache(
    () => generateGameNarrativeRaw(ctx),
    ['game-narrative', gameId.toString()],
    { revalidate: 86400, tags: [`game-narrative-${gameId}`] },
  )()
}
