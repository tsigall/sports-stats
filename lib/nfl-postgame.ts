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
  /** Final score; absent in snapshots written before scores were stored. */
  homeScore?: number
  awayScore?: number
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

/**
 * Luck by ESPN abbreviation: actual wins minus the sum of postgame win expectancies, so +2 means two
 * more wins than the team's play earned. A tie is half a win. Wins come from the snapshot's own scores,
 * not live records, so both sides always cover the same games. Empty when any score is missing.
 */
export function nflLuck(season: number, data: { season: number; games: Record<string, NflGameSummary> } = nflEpaSnapshot): Map<string, number> {
  const espn = new Map(Object.entries(aliases).map(([abbreviation, team]) => [team, abbreviation]))
  const luck = new Map<string, number>()
  if (data.season !== season) return luck
  for (const game of Object.values(data.games)) {
    if (game.homeScore === undefined || game.awayScore === undefined) return new Map()
    const homeWin = game.homeScore === game.awayScore ? 0.5 : game.homeScore > game.awayScore ? 1 : 0
    const homeLuck = homeWin - postgameHomeWinProbability(game)
    for (const [team, value] of [[game.home, homeLuck], [game.away, -homeLuck]] as const) {
      const key = espn.get(team) ?? team
      luck.set(key, (luck.get(key) ?? 0) + value)
    }
  }
  return luck
}
