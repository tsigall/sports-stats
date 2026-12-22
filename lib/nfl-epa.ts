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
  /** Opponent-adjusted EPA/play (see scripts/update_nfl_epa.py); null when unavailable. */
  adjOffense?: number | null
  adjDefense?: number | null
  adjNet?: number | null
}
export type NflEpaTeam = NflTeam & EpaStats & {
  /** Wins above or below what the team's play earned (nflLuck in lib/nfl-postgame.ts). */
  luck?: number | null
}

/** ESPN abbreviations to nflverse. */
export const aliases: Record<string, string> = { LAR: 'LA', WSH: 'WAS' }

export function mergeNflEpa(teams: NflTeam[], season: number, data = snapshot): NflEpaTeam[] {
  const stats = new Map(data.season === season ? data.teams.map(t => [t.team, t]) : [])
  return teams.map(team => {
    const { games: epaGames, ...epa } = stats.get(aliases[team.abbreviation] ?? team.abbreviation) ?? {
      offense: null, defense: null, net: null, offSuccess: null, defSuccess: null,
      offPlays: 0, defPlays: 0, games: 0, adjOffense: null, adjDefense: null, adjNet: null,
    }
    return { ...team, ...epa, epaGames }
  })
}

/** Adj Net league rank before a week's games; null for weeks the snapshot does not cover. */
export function nflEnteringRank(abbreviation: string, season: number, week: number): number | null {
  if (snapshot.season !== season) return null
  const ranks: Record<string, Record<string, number>> = snapshot.enteringRanks
  return ranks[week]?.[aliases[abbreviation] ?? abbreviation] ?? null
}
export const nflEpaSnapshot = snapshot
