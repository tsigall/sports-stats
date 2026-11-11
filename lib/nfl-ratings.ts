import snapshot from '../data/nfl-ratings.json'

/**
 * Team power ratings from scripts/update_nfl_ratings.py, in points of scoring margin.
 * `sd` is how uncertain the rating is. Fitting happens offline; this file only reads the result.
 */
export interface NflRating { rating: number; sd: number }

export interface NflRatingsSnapshot {
  version: number
  modelVersion: string
  season: number
  /** Ratings are for games of this week: only earlier results are used. */
  week: number
  completedGames: number
  homeFieldPoints: number
  marginSd: number
  generatedAt: string
  teams: { team: string; rating: number; sd: number }[]
}

export const nflRatingsSnapshot: NflRatingsSnapshot = snapshot

/** Ratings by ESPN abbreviation (nflverse uses LA and WAS). Empty when the snapshot is for another season. */
export function nflRatings(season: number, data: NflRatingsSnapshot = nflRatingsSnapshot): Map<string, NflRating> {
  const espn: Record<string, string> = { LA: 'LAR', WAS: 'WSH' }
  if (data.season !== season) return new Map()
  return new Map(data.teams.filter(team => Number.isFinite(team.rating) && Number.isFinite(team.sd) && team.sd >= 0)
    .map(team => [espn[team.team] ?? team.team, { rating: team.rating, sd: team.sd }]))
}

/** Standard normal CDF (Abramowitz and Stegun 7.1.26; absolute error below 1e-7). */
export function normalCdf(x: number): number {
  const z = Math.abs(x) / Math.SQRT2
  const t = 1 / (1 + 0.3275911 * z)
  const erf = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z)
  return x >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf)
}
