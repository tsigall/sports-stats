import { fetchRecentResults, fetchTeamSchedule } from './mlb-api'
import { calculateRecentRunMargin, blendRunMargin, type ProjectionTeam, type RemainingGame } from './metrics'
import type { TeamMetrics } from './types'

// Inputs for the Monte Carlo season projection, shared by the rankings page and
// the divisions pages so projected records agree site-wide (same fetches, same
// blend, same seed downstream). Extracted unchanged from app/page.tsx.
export interface ProjectionInputs {
  recentMargins: Record<number, number | null>
  remainingGames: RemainingGame[]
  projectionTeams: ProjectionTeam[]
}

export async function buildProjectionInputs(teams: TeamMetrics[]): Promise<ProjectionInputs> {
  // Last-15-games park-adjusted run margin per team, for the recent-form blend
  const recentEntries = await Promise.all(
    teams.map(async t => {
      const games = await fetchRecentResults(t.teamId, 15)
      const recent = calculateRecentRunMargin(games, t.teamId)
      return [t.teamId, recent?.margin ?? null] as const
    })
  )
  const recentMargins: Record<number, number | null> = Object.fromEntries(recentEntries)

  // Every remaining (not-yet-played) game in the league, deduped by gameId
  const teamSchedules = await Promise.all(teams.map(t => fetchTeamSchedule(t.teamId)))
  const remainingMap = new Map<number, RemainingGame>()
  for (const sched of teamSchedules) {
    for (const g of sched) {
      if (g.homeScore !== undefined || g.awayScore !== undefined) continue // already played
      if (!remainingMap.has(g.gameId)) {
        remainingMap.set(g.gameId, { homeTeamId: g.homeTeamId, awayTeamId: g.awayTeamId })
      }
    }
  }
  const remainingGames = [...remainingMap.values()]

  // Each team's quality is its season AdjRM/G blended with its last-15 recent form
  const projectionTeams: ProjectionTeam[] = teams.map(t => ({
    teamId: t.teamId,
    wins: t.wins,
    losses: t.losses,
    quality: blendRunMargin(t.adjRunMarginPerGame, recentMargins[t.teamId] ?? null),
  }))

  return { recentMargins, remainingGames, projectionTeams }
}
