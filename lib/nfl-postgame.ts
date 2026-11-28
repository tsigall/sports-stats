import model from '../data/nfl-postgame-model.json'
import { aliases, nflEpaSnapshot } from './nfl-epa'
import type { NflGame } from './nfl-api'

/** One completed game's stats from data/nfl-epa.json (see game_summaries in scripts/update_nfl_epa.py). */
export interface NflGameSummary {
  home: string
  away: string
  neutral: boolean
  homeEpa: number
  awayEpa: number
}

export const nflPostgameModel = model

/**
 * Postgame win expectancy: the home team's chance of winning given its EPA/play margin, with the
 * score left out. Logistic model fitted by scripts/nfl_postgame.py; no home term at neutral sites.
 * There is no intercept, so the away team's chance is exactly 1 minus this.
 */
export function postgameHomeWinProbability(game: Pick<NflGameSummary, 'neutral' | 'homeEpa' | 'awayEpa'>,
  coefficients: { home: number; epaMargin: number } = model.coefficients): number {
  const z = (game.neutral ? 0 : coefficients.home) + coefficients.epaMargin * (game.homeEpa - game.awayEpa)
  return 1 / (1 + Math.exp(-z))
}

/**
 * ESPN game id → postgame home win expectancy for the completed regular-season games of a week
 * that the EPA snapshot covers. Games without stats are left out.
 */
export function nflPostgameProbabilities(games: readonly NflGame[], season: number, seasonType: number, week: number,
  data: { season: number; games: Record<string, NflGameSummary> } = nflEpaSnapshot): Map<string, number> {
  const result = new Map<string, number>()
  if (seasonType !== 2 || data.season !== season) return result
  for (const game of games) {
    if (!game.completed) continue
    const home = aliases[game.homeAbbreviation] ?? game.homeAbbreviation
    const away = aliases[game.awayAbbreviation] ?? game.awayAbbreviation
    const summary = data.games[`${season}_${String(week).padStart(2, '0')}_${away}_${home}`]
    if (summary && summary.home === home && summary.away === away) result.set(game.id, postgameHomeWinProbability(summary))
  }
  return result
}
