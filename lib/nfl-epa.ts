import snapshot from '../data/nfl-epa.json'
import type { NflTeam } from './nfl-api'

export interface EpaStats {
  offense: number | null
  defense: number | null
  net: number | null
  offSuccess: number | null
  defSuccess: number | null
  offPlays: number
  defPlays: number
  epaGames: number
}
export type NflEpaTeam = NflTeam & EpaStats

export function mergeNflEpa(teams: NflTeam[], season: number, data = snapshot): NflEpaTeam[] {
  const aliases: Record<string, string> = { LAR: 'LA', WSH: 'WAS' }
  const stats = new Map(data.season === season ? data.teams.map(t => [t.team, t]) : [])
  return teams.map(team => {
    const { games: epaGames, ...epa } = stats.get(aliases[team.abbreviation] ?? team.abbreviation) ?? {
      offense: null, defense: null, net: null, offSuccess: null, defSuccess: null,
      offPlays: 0, defPlays: 0, games: 0,
    }
    return { ...team, ...epa, epaGames }
  })
}
export const nflEpaSnapshot = snapshot
