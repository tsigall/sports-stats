import type { NflGame, NflTeam, NflTeamWeek } from './nfl-api'
import { expectedHomeMargin, homeWinProbability, type PredictionInput } from './nfl-predictions'

/** Games of shrinkage for a team's scoring total; chosen on 2011–2018 and tested on 2019–2025 (docs/nfl-epa.md). */
const TOTAL_PRIOR_GAMES = 16

type ScoringTeam = Pick<NflTeam, 'games' | 'pointsFor' | 'pointsAgainst'>

/** Expected combined points: the league average plus each team's regressed lean. Null before any game is played. */
export function projectedTotal(home: ScoringTeam, away: ScoringTeam, league: readonly ScoringTeam[]): number | null {
  const played = league.filter(team => team.games > 0 && team.pointsFor !== null)
  const games = played.reduce((sum, team) => sum + team.games, 0)
  if (!games) return null
  const average = 2 * played.reduce((sum, team) => sum + team.pointsFor!, 0) / games
  const lean = (team: ScoringTeam) => team.pointsFor === null || team.pointsAgainst === null ? 0
    : (team.pointsFor + team.pointsAgainst - average * team.games) / (team.games + TOTAL_PRIOR_GAMES)
  return average + lean(home) + lean(away)
}

export interface NflProjection { probability: number; win: boolean; /** Winner's points first; null without a projected total. */ score: [number, number] | null }

/** One team's win chance and projected score. The score uses the same margin as the probability. */
export function projectGame(input: PredictionInput, teamId: string, total: number | null): NflProjection | null {
  const homeProbability = homeWinProbability(input)
  if (homeProbability === null) return null
  const home = input.home.id === teamId
  const probability = home ? homeProbability : 1 - homeProbability
  const win = probability >= 0.5
  if (total === null) return { probability, win, score: null }
  const margin = Math.abs(expectedHomeMargin(input))
  const low = Math.max(0, Math.round((total - margin) / 2))
  return { probability, win, score: [Math.max(low + 1, Math.round((total + margin) / 2)), low] }
}

/** Win (W), loss (L) or tie (T) of a completed game; null when the score is missing. */
export function gameOutcome(game: NflGame, teamId: string): { outcome: 'W' | 'L' | 'T'; high: number; low: number } | null {
  if (!game.completed || game.homeScore === null || game.awayScore === null) return null
  const home = Number(game.homeScore), away = Number(game.awayScore)
  if (!Number.isFinite(home) || !Number.isFinite(away)) return null
  const diff = game.homeId === teamId ? home - away : away - home
  return { outcome: diff > 0 ? 'W' : diff < 0 ? 'L' : 'T', high: Math.max(home, away), low: Math.min(home, away) }
}

export type GameSite = 'Home' | 'Away' | 'Neutral'
/** KenPom-style tiers from the opponent's current rank; the same opponent is harder on the road. */
export const tierLimits: Record<GameSite, { A: number; B: number }> = {
  Home: { A: 6, B: 13 }, Neutral: { A: 8, B: 16 }, Away: { A: 10, B: 19 },
}
export function gameTier(opponentRank: number | null, site: GameSite): 'A' | 'B' | null {
  if (opponentRank === null) return null
  return opponentRank <= tierLimits[site].A ? 'A' : opponentRank <= tierLimits[site].B ? 'B' : null
}

export interface RecordCount { wins: number; losses: number; ties: number }
export interface TeamScheduleRow {
  week: number
  game: NflGame
  opponentId: string
  site: GameSite
  division: boolean
  result: ReturnType<typeof gameOutcome>
  projection: NflProjection | null
  /** The team's record after the game; null until it is played. */
  record: RecordCount | null
}

export function teamScheduleRows(
  schedule: readonly NflTeamWeek[], teamId: string, divisionIds: ReadonlySet<string>,
  project: (game: NflGame) => NflProjection | null,
): (TeamScheduleRow | { week: number; game: null })[] {
  const record = { wins: 0, losses: 0, ties: 0 }
  return schedule.map(({ week, game }) => {
    if (!game) return { week, game: null }
    const result = gameOutcome(game, teamId)
    if (result) record[result.outcome === 'W' ? 'wins' : result.outcome === 'L' ? 'losses' : 'ties'] += 1
    const home = game.homeId === teamId
    const opponentId = home ? game.awayId : game.homeId
    return {
      week, game, opponentId, site: game.neutralSite ? 'Neutral' : home ? 'Home' : 'Away',
      division: divisionIds.has(opponentId), result,
      projection: game.completed ? null : project(game),
      record: result ? { ...record } : null,
    }
  })
}

/** Final record from results plus summed win chances. Null when a game has neither, so it is never counted as a loss. */
export function projectedRecord(rows: readonly TeamScheduleRow[]): RecordCount | null {
  if (!rows.length || rows.some(row => !row.result && !row.projection)) return null
  const count = (outcome: 'W' | 'L' | 'T') => rows.filter(row => row.result?.outcome === outcome).length
  const wins = Math.round(count('W') + rows.reduce((sum, row) => sum + (row.projection?.probability ?? 0), 0))
  return { wins, losses: rows.length - wins - count('T'), ties: count('T') }
}
