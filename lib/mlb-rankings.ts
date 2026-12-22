import { getNflRanks } from './nfl-rankings'
import type { TeamMetrics } from './types'

type RankKey = 'adjRunMarginPerGame' | 'adjRunsScoredPerGame' | 'adjRunsAllowedPerGame'

/** League ranks by team ID for one metric, with shared ranks for equal values as on /mlb. */
export function mlbRanks(teams: readonly TeamMetrics[], key: RankKey): Map<number, number> {
  const rows = teams.map(team => ({ id: String(team.teamId), name: team.teamName, value: team[key] }))
  const ranks = getNflRanks(rows, 'value', key === 'adjRunsAllowedPerGame')
  return new Map([...ranks].flatMap(([id, rank]) => rank === null ? [] : [[Number(id), rank] as const]))
}
