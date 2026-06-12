import { unstable_cache } from 'next/cache'
import type { StarterStats, ScheduleGame, BatterStats, BatterLeagueRanks, PitcherLeagueRanks, TeamHittingSplit } from './types'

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
  batterRanks: Record<number, BatterLeagueRanks>
  homeRecentResults: ScheduleGame[]
  awayRecentResults: ScheduleGame[]
  homeBullpen: StarterStats[]
  awayBullpen: StarterStats[]
  homeHittingSplits: { vsL: TeamHittingSplit | null; vsR: TeamHittingSplit | null }
  awayHittingSplits: { vsL: TeamHittingSplit | null; vsR: TeamHittingSplit | null }
  homeLineupOrdered: BatterStats[]
  awayLineupOrdered: BatterStats[]
}

function formatStarter(s: StarterStats, abbrev: string, ranks: Record<number, PitcherLeagueRanks>): string {
  const eraRank = ranks[s.pitcherId]?.era
  const k9Rank = ranks[s.pitcherId]?.k9
  const hand = s.pitchHand ? ` (${s.pitchHand})` : ''
  return `${s.pitcherName}${hand} (${abbrev}): ERA ${s.era?.toFixed(2) ?? 'N/A'}${eraRank ? ` (#${eraRank} MLB)` : ''}, FIP ${s.fip.toFixed(2)}, K/9 ${s.strikeoutsPer9.toFixed(1)}${k9Rank ? ` (#${k9Rank} MLB)` : ''}, BB/9 ${s.walksPer9.toFixed(1)}, WAR ${s.war.toFixed(1)}`
}

function formatLineup(
  batters: BatterStats[],
  teamAbbrev: string,
  split: TeamHittingSplit | null,
  vsLabel: string,
  batterRanks: Record<number, BatterLeagueRanks>,
): string[] {
  const lines: string[] = []
  const splitStr = split ? ` | as team ${vsLabel}: .${Math.round(split.avg * 1000)} AVG, ${split.ops.toFixed(3)} OPS` : ''
  lines.push(`LINEUP — ${teamAbbrev}${splitStr}`)
  batters.slice(0, 9).forEach((b, i) => {
    const kPct = b.plateAppearances > 0 ? Math.round((b.strikeouts / b.plateAppearances) * 100) : 0
    const hand = b.batHand ? ` (${b.batHand})` : ''
    const opsRank = batterRanks[b.batterId]?.ops
    const rankStr = opsRank ? `, OPS #${opsRank} MLB` : ''
    lines.push(`${i + 1}. ${b.batterName}${hand}: .${Math.round(b.avg * 1000)} AVG, ${b.obp.toFixed(3)} OBP, ${b.woba.toFixed(3)} wOBA, ${kPct}% K${rankStr}`)
  })
  return lines
}

function formatBullpen(bullpen: StarterStats[], teamAbbrev: string): string {
  if (bullpen.length === 0) return `BULLPEN — ${teamAbbrev}: data unavailable`
  const arms = bullpen.slice(0, 2).map(p => {
    const hand = p.pitchHand ? ` (${p.pitchHand})` : ''
    return `${p.pitcherName}${hand}: ${p.era?.toFixed(2) ?? 'N/A'} ERA, ${p.fip.toFixed(2)} FIP, ${p.war.toFixed(1)} WAR`
  }).join(' | ')
  return `BULLPEN — ${teamAbbrev}: ${arms}`
}

async function generateGameNarrativeRaw(ctx: GameNarrativeContext): Promise<string | null> {
  const apiKey = process.env.GROQ_API_KEY
  if (!apiKey) return null

  const lines: string[] = []

  // Teams overview
  lines.push(`TEAMS`)
  lines.push(`${ctx.awayName}: #${ctx.awayNetRank} overall, #${ctx.awayOffRank} offense, #${ctx.awayPitRank} pitching`)
  lines.push(`${ctx.homeName}: #${ctx.homeNetRank} overall, #${ctx.homeOffRank} offense, #${ctx.homePitRank} pitching (home)`)

  // Starters with handedness
  lines.push(`\nSTARTERS`)
  for (const { s, abbrev } of [{ s: ctx.awayStarter, abbrev: ctx.awayAbbrev }, { s: ctx.homeStarter, abbrev: ctx.homeAbbrev }]) {
    if (s) {
      lines.push(formatStarter(s, abbrev, ctx.pitcherRanks))
    } else {
      lines.push(`${abbrev} starter: TBD`)
    }
  }

  // Lineups in batting order, with handedness, wOBA, K%, and team split vs starter hand
  const homeVsStarter = ctx.awayStarter?.pitchHand === 'L' ? ctx.homeHittingSplits.vsL : ctx.homeHittingSplits.vsR
  const homeVsLabel = ctx.awayStarter?.pitchHand === 'L' ? 'vs LHP' : 'vs RHP'
  const awayVsStarter = ctx.homeStarter?.pitchHand === 'L' ? ctx.awayHittingSplits.vsL : ctx.awayHittingSplits.vsR
  const awayVsLabel = ctx.homeStarter?.pitchHand === 'L' ? 'vs LHP' : 'vs RHP'

  lines.push('')
  lines.push(...formatLineup(ctx.awayLineupOrdered, ctx.awayAbbrev, awayVsStarter, awayVsLabel, ctx.batterRanks))
  lines.push('')
  lines.push(...formatLineup(ctx.homeLineupOrdered, ctx.homeAbbrev, homeVsStarter, homeVsLabel, ctx.batterRanks))

  // Bullpens
  lines.push('')
  lines.push(formatBullpen(ctx.awayBullpen, ctx.awayAbbrev))
  lines.push(formatBullpen(ctx.homeBullpen, ctx.homeAbbrev))

  const systemPrompt = `You are a baseball analyst preparing a viewer who is about to watch this game. Your job is to tell them what to look for ON THE FIELD — specific matchups and dynamics that will determine the outcome.

Think like this: in football you'd say "watch how the cornerbacks handle the 2-TE sets" or "this linebacker is crucial because the QB loves the middle of the field." Do the same for baseball — pitcher vs. lineup interactions, a specific batter who is the key threat given the opposing starter's profile, a tactical angle that will matter.

Format your response EXACTLY like this:
1 sentence naming the central on-field dynamic to watch
• Bullet one: address the AWAY starter specifically — how does his profile (K rate, command, FIP) match up against the home lineup? Use batter handedness, team split vs. starter handedness, and lineup position.
• Bullet two: address the HOME starter specifically — how does his profile match up against the away lineup? Use batter handedness, team split vs. starter handedness, and lineup position.
• Bullet three: the key individual matchup — one specific batter who is the pivotal threat given the opposing pitcher's profile, and exactly why (cite wOBA, K%, handedness advantage)
• Bullet four: one crucial situational angle — use the provided bullpen data to assess exposure risk, OR name a specific lineup vulnerability, platoon edge, or other deciding factor

Rules:
- NEVER mention standings, win streaks, or what a win means for the standings
- NEVER say "reeling", "momentum", "statement game", or anything about records
- Each bullet is one focused idea — no run-ons
- Synthesize: Bad: "Sasaki has a 6.11 ERA." Good: "Sasaki's shaky command (6.0 BB/9) could hand Chicago a short outing and early bullpen exposure."
- Use player names and specific stats to justify every claim
- Total response under 130 words`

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
        max_tokens: 260,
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

export function generateGameNarrative(gameId: number, ctx: GameNarrativeContext, gameDate?: string): Promise<string | null> {
  // On game day, refresh hourly so a narrative generated at noon isn't stale mid-game
  const todayET = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
  const revalidate = gameDate === todayET ? 3600 : 86400
  return unstable_cache(
    () => generateGameNarrativeRaw(ctx),
    ['game-narrative', gameId.toString()],
    { revalidate, tags: [`game-narrative-${gameId}`] },
  )()
}
