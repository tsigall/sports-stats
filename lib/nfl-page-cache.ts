import { unstable_cache } from 'next/cache'
import { readNflPredictions } from './nfl-prediction-store'
import { readPlayoffOdds } from './nfl-playoff-odds-store'
import { fetchNflRegularSeason } from './nfl-api'
import type { TiebreakResult } from './nfl-tiebreakers'

/**
 * Cross-request caches for page renders only. The Redis reader uses `cache: 'no-store'`,
 * so every page view paid one or two Upstash round trips. Predictions and odds are written
 * by daily crons and predictions are immutable once saved, so a 5-minute cache only delays
 * a brand-new record. Cron routes keep using the uncached readers.
 * Errors are not cached: they propagate to the page's own fallback.
 */
const PAGE_CACHE_SECONDS = 300

// unstable_cache stores JSON, so the Map travels as entries.
const cachedPredictionEntries = unstable_cache(
  async (gameIds: string[]) => [...(await readNflPredictions(gameIds)).entries()],
  ['nfl-page-predictions-v1'],
  { revalidate: PAGE_CACHE_SECONDS },
)

export async function readCachedNflPredictions(gameIds: readonly string[]) {
  return new Map(await cachedPredictionEntries([...gameIds]))
}

export const readCachedPlayoffOdds = unstable_cache(
  readPlayoffOdds,
  ['nfl-page-playoff-odds-v1'],
  { revalidate: PAGE_CACHE_SECONDS },
)

/**
 * Completed regular-season results for the tiebreaker engine. The season is 18 weekly
 * feeds, so the compact result list is cached for one minute, the same as the standings feed.
 */
export const readCachedNflResults = unstable_cache(
  async (season: number): Promise<TiebreakResult[]> => (await fetchNflRegularSeason(season))
    .filter(game => game.completed && game.homeScore !== null && game.awayScore !== null)
    .map(game => ({ homeId: game.homeId, awayId: game.awayId, homeScore: Number(game.homeScore), awayScore: Number(game.awayScore) })),
  ['nfl-page-results-v1'],
  { revalidate: 60 },
)
