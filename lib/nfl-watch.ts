import { fetchNflWeek, orderNflGames, type NflGame } from './nfl-api'

/** Each team's Adj Net EPA/play by team id; null or absent when unavailable. */
export type NflNetRatings = ReadonlyMap<string, number | null | undefined>

/**
 * Same formula as MLB's matchupQuality: the average of both teams minus half the gap
 * between them, so two strong, even teams score highest. Null when a rating is missing.
 */
export function nflGameQuality(game: Pick<NflGame, 'homeId' | 'awayId'>, nets: NflNetRatings): number | null {
  const home = nets.get(game.homeId), away = nets.get(game.awayId)
  if (home == null || away == null) return null
  return (home + away) / 2 - 0.5 * Math.abs(home - away)
}

/** Games still to watch: live or upcoming, and not called off. */
export function isWatchable(game: NflGame): boolean {
  return !game.completed && (game.state === 'pre' || game.state === 'in') && !/postpon|cancel|suspend/i.test(game.status)
}

/** Watchable games first, best quality first; unrated games go last in their group. */
export function orderNflGamesByQuality(games: readonly NflGame[], nets: NflNetRatings): NflGame[] {
  const quality = (game: NflGame) => nflGameQuality(game, nets) ?? -Infinity
  // orderNflGames breaks ties by kickoff; sort() is stable.
  return orderNflGames(games).sort((a, b) => {
    const group = Number(isWatchable(b)) - Number(isWatchable(a))
    const qa = quality(a), qb = quality(b)
    return group || (qa === qb ? 0 : qb - qa)
  })
}

export function bestNflGames(games: readonly NflGame[], nets: NflNetRatings, count = 3): NflGame[] {
  return orderNflGamesByQuality(games.filter(game => isWatchable(game) && nflGameQuality(game, nets) !== null), nets).slice(0, count)
}

/** ESPN keeps a finished week current until midweek; move to the next week once nothing is left to watch. */
export async function fetchNflWatchWeek(season: number) {
  const slate = await fetchNflWeek(season)
  return slate.seasonType === 2 && slate.week < 18 && !slate.games.some(isWatchable)
    ? fetchNflWeek(slate.season, slate.week + 1, 2) : slate
}
