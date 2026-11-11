import type { NflGame, NflTeam } from './nfl-api'
import { normalCdf, type NflRating, type NflRatingsSnapshot } from './nfl-ratings'

/** Stored predictions and playoff snapshots from any other model version are ignored. */
export const NFL_PREDICTION_MODEL_VERSION = 'ratings-v1'

export interface PredictionTeamInput {
  id: string
  abbreviation: string
  wins: number
  losses: number
  ties: number
  /** Power rating in points of scoring margin, and its standard deviation. */
  rating: number
  ratingSd: number
}

export interface PredictionInput {
  version: 2
  season: number
  gameId: string
  kickoff: string
  home: PredictionTeamInput
  away: PredictionTeamInput
  /** No home-field points at a neutral site. */
  neutralSite: boolean
  homeFieldPoints: number
  marginSd: number
  ratingsGeneratedAt: string
  ratingsWeek: number
}

export interface NflGamePrediction {
  gameId: string
  homeTeamId: string
  awayTeamId: string
  homeWinProbability: number
  modelVersion: string
  generatedAt: string
  input: PredictionInput
}

export function validProbability(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1
}

export function predictionInput(
  game: NflGame, season: number, teams: ReadonlyMap<string, Pick<NflTeam, 'id' | 'abbreviation' | 'wins' | 'losses' | 'ties'>>,
  ratings: ReadonlyMap<string, NflRating>, snapshot: Pick<NflRatingsSnapshot, 'homeFieldPoints' | 'marginSd' | 'generatedAt' | 'week'>,
  now = new Date(), allowTbdKickoff = false,
): PredictionInput | null {
  const home = teams.get(game.homeId), away = teams.get(game.awayId)
  const homeRating = home && ratings.get(home.abbreviation), awayRating = away && ratings.get(away.abbreviation)
  if (game.state !== 'pre' || game.completed || /postpon|cancel|delay|suspend/i.test(game.status)
    || (!allowTbdKickoff && /tbd/i.test(game.status))
    || Date.parse(game.date) <= now.getTime()
    || !home || !away || !homeRating || !awayRating
    || !Number.isFinite(snapshot.homeFieldPoints) || !(snapshot.marginSd > 0)) return null
  const side = (team: NonNullable<typeof home>, rating: NflRating): PredictionTeamInput => ({
    id: team.id, abbreviation: team.abbreviation, wins: team.wins, losses: team.losses, ties: team.ties,
    rating: rating.rating, ratingSd: rating.sd,
  })
  return {
    version: 2, season, gameId: game.id, kickoff: game.date,
    home: side(home, homeRating), away: side(away, awayRating), neutralSite: game.neutralSite === true,
    homeFieldPoints: snapshot.homeFieldPoints, marginSd: snapshot.marginSd,
    ratingsGeneratedAt: snapshot.generatedAt, ratingsWeek: snapshot.week,
  }
}

/** Expected home scoring margin: rating difference plus home field (none at a neutral site). */
export function expectedHomeMargin(input: PredictionInput): number {
  return input.home.rating - input.away.rating + (input.neutralSite ? 0 : input.homeFieldPoints)
}

/** Chance the home team wins. The spread of the margin is game noise plus the uncertainty of both ratings. */
export function homeWinProbability(input: PredictionInput): number | null {
  const margin = expectedHomeMargin(input)
  const sd = Math.sqrt(input.marginSd ** 2 + input.home.ratingSd ** 2 + input.away.ratingSd ** 2)
  if (!Number.isFinite(margin) || !Number.isFinite(sd) || sd <= 0) return null
  return normalCdf(margin / sd)
}

export function parseStoredPrediction(value: unknown): NflGamePrediction | null {
  if (!value || typeof value !== 'object') return null
  const row = value as Record<string, unknown>
  if (typeof row.gameId !== 'string' || typeof row.homeTeamId !== 'string'
    || typeof row.awayTeamId !== 'string' || !validProbability(row.homeWinProbability)
    || row.modelVersion !== NFL_PREDICTION_MODEL_VERSION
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
): PredictionMetrics {
  const rows = games.flatMap(game => {
    const prediction = predictions.get(game.id)
    const homeScore = Number(game.homeScore), awayScore = Number(game.awayScore)
    if (!game.completed || !prediction || !Number.isFinite(homeScore) || !Number.isFinite(awayScore)
      || game.homeScore === null || game.awayScore === null || homeScore === awayScore
      || prediction.homeTeamId !== game.homeId || prediction.awayTeamId !== game.awayId
      || Date.parse(prediction.generatedAt) >= Date.parse(game.date)) return []
    const probability = prediction.homeWinProbability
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
