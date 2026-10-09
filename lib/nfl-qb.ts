import snapshot from '../data/nfl-qb.json'

/** Per-quarterback dropback stats from scripts/update_nfl_epa.py. */
export interface NflQb {
  id: string
  name: string
  /** nflverse abbreviation of the latest team the QB dropped back for. */
  team: string
  epa: number
  success: number
  cpoe: number | null
  dropbacks: number
  games: number
}

export interface NflQbSnapshot {
  season: number
  throughWeek: number
  minDropbacks: number
  dropbacksPerTeamGame: number
  qbs: NflQb[]
}

export const nflQbSnapshot: NflQbSnapshot = snapshot

/** nflverse uses LA and WAS; ESPN-based colors and team pages use LAR and WSH. */
export function espnAbbreviation(team: string): string {
  return ({ LA: 'LAR', WAS: 'WSH' } as Record<string, string>)[team] ?? team
}
