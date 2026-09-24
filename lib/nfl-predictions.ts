import type { NflGame } from './nfl-api'
import type { NflEpaTeam } from './nfl-epa'

export interface PredictionTeamInput {
  id: string
  abbreviation: string
  wins: number
  losses: number
  ties: number
  games: number
  offensiveEpaPerPlay: number | null
  defensiveEpaPerPlay: number | null
  netEpaPerPlay: number | null
  offensiveSuccessRate: number | null
  defensiveSuccessRate: number | null
  pointsPerGame: number | null
  pointsAllowedPerGame: number | null
  pointDifferentialPerGame: number | null
  epaGames: number
  offensivePlays: number
  defensivePlays: number
}

export interface PredictionInput {
  version: 1
  season: number
  gameId: string
  kickoff: string
  home: PredictionTeamInput
  away: PredictionTeamInput
  homeField: true
  epaSnapshotVersion: number
  epaThroughWeek: number
}

export interface NflGamePrediction {
  gameId: string
  homeTeamId: string
  awayTeamId: string
  homeWinProbability: number
  baselineHomeWinProbability: number | null
  modelVersion: string
  generatedAt: string
  input: PredictionInput
}

export function validProbability(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1
}

function teamInput(team: NflEpaTeam): PredictionTeamInput {
  return {
    id: team.id, abbreviation: team.abbreviation, wins: team.wins, losses: team.losses,
    ties: team.ties, games: team.games, offensiveEpaPerPlay: team.offense,
    defensiveEpaPerPlay: team.defense, netEpaPerPlay: team.net,
    offensiveSuccessRate: team.offSuccess, defensiveSuccessRate: team.defSuccess,
    pointsPerGame: team.scored, pointsAllowedPerGame: team.allowed,
    pointDifferentialPerGame: team.margin, epaGames: team.epaGames,
    offensivePlays: team.offPlays, defensivePlays: team.defPlays,
  }
}

export function predictionInput(
  game: NflGame, season: number, teams: ReadonlyMap<string, NflEpaTeam>,
  epaSnapshot: { version: number; throughWeek: number }, now = new Date(), allowTbdKickoff = false,
): PredictionInput | null {
  const home = teams.get(game.homeId), away = teams.get(game.awayId)
  if (game.state !== 'pre' || game.completed || /postpon|cancel|delay|suspend/i.test(game.status)
    || (!allowTbdKickoff && /tbd/i.test(game.status))
    || Date.parse(game.date) <= now.getTime()
    || !home || !away || home.games === 0 || away.games === 0
    || home.epaGames === 0 || away.epaGames === 0) return null
  return {
    version: 1, season, gameId: game.id, kickoff: game.date,
    home: teamInput(home), away: teamInput(away), homeField: true,
    epaSnapshotVersion: epaSnapshot.version, epaThroughWeek: epaSnapshot.throughWeek,
  }
}

/** Transparent, deliberately uncalibrated comparator: +0.17 home log odds and 4 log odds per net EPA/play difference. */
export function baselineHomeWinProbability(input: PredictionInput): number | null {
  const home = input.home.netEpaPerPlay, away = input.away.netEpaPerPlay
  if (home === null || away === null || !Number.isFinite(home) || !Number.isFinite(away)) return null
  return 1 / (1 + Math.exp(-(0.17 + 4 * (home - away))))
}

export function parseJevNoul(value: unknown): { homeWinProbability: number; modelVersion: string } | null {
  if (!value || typeof value !== 'object') return null
  const response = value as Record<string, unknown>
  const answer = (response.answers as Record<string, unknown> | null)?.home_win
  if (!answer || typeof answer !== 'object') return null
  const noul = answer as Record<string, unknown>
  if (noul.type !== 'noul' || !validProbability(noul.noul)
    || typeof response.model !== 'string' || !response.model.trim()) return null
  return { homeWinProbability: noul.noul, modelVersion: response.model }
}

export function parseStoredPrediction(value: unknown): NflGamePrediction | null {
  if (!value || typeof value !== 'object') return null
  const row = value as Record<string, unknown>
  if (typeof row.gameId !== 'string' || typeof row.homeTeamId !== 'string'
    || typeof row.awayTeamId !== 'string' || !validProbability(row.homeWinProbability)
    || (row.baselineHomeWinProbability !== null && !validProbability(row.baselineHomeWinProbability))
    || typeof row.modelVersion !== 'string' || !row.modelVersion
    || typeof row.generatedAt !== 'string' || !Number.isFinite(Date.parse(row.generatedAt))
    || !row.input || typeof row.input !== 'object') return null
  const input = row.input as Record<string, unknown>
  if (input.gameId !== row.gameId || typeof input.kickoff !== 'string'
    || !Number.isFinite(Date.parse(input.kickoff))) return null
  return row as unknown as NflGamePrediction
}

export interface PredictionMetrics {
  games: number
  brierScore: number | null
  logLoss: number | null
  accuracy: number | null
  calibration: { from: number; to: number; games: number; meanPrediction: number; homeWinRate: number }[]
}

export function evaluatePredictions(
  games: readonly NflGame[], predictions: ReadonlyMap<string, NflGamePrediction>,
  source: 'jev' | 'baseline',
): PredictionMetrics {
  const rows = games.flatMap(game => {
    const prediction = predictions.get(game.id)
    const homeScore = Number(game.homeScore), awayScore = Number(game.awayScore)
    if (!game.completed || !prediction || !Number.isFinite(homeScore) || !Number.isFinite(awayScore)
      || game.homeScore === null || game.awayScore === null || homeScore === awayScore
      || prediction.homeTeamId !== game.homeId || prediction.awayTeamId !== game.awayId
      || Date.parse(prediction.generatedAt) >= Date.parse(game.date)) return []
    const probability = source === 'jev' ? prediction.homeWinProbability : prediction.baselineHomeWinProbability
    return validProbability(probability) ? [{ probability, outcome: homeScore > awayScore ? 1 : 0 }] : []
  })
  const gamesCount = rows.length
  if (!gamesCount) return { games: 0, brierScore: null, logLoss: null, accuracy: null, calibration: [] }
  const buckets = Array.from({ length: 10 }, (_, index) => {
    const members = rows.filter(row => Math.min(9, Math.floor(row.probability * 10)) === index)
    return members.length ? {
      from: index / 10, to: (index + 1) / 10, games: members.length,
      meanPrediction: members.reduce((sum, row) => sum + row.probability, 0) / members.length,
      homeWinRate: members.reduce((sum, row) => sum + row.outcome, 0) / members.length,
    } : null
  }).filter((bucket): bucket is NonNullable<typeof bucket> => bucket !== null)
  return {
    games: gamesCount,
    brierScore: rows.reduce((sum, row) => sum + (row.probability - row.outcome) ** 2, 0) / gamesCount,
    logLoss: rows.reduce((sum, row) => {
      const p = Math.min(1 - 1e-15, Math.max(1e-15, row.probability))
      return sum - (row.outcome * Math.log(p) + (1 - row.outcome) * Math.log(1 - p))
    }, 0) / gamesCount,
    accuracy: rows.reduce((sum, row) => sum + (Number(row.probability >= 0.5) === row.outcome ? 1 : 0), 0) / gamesCount,
    calibration: buckets,
  }
}
