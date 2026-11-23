import snapshot from '../data/nfl-qb.json'

/** Per-quarterback stats from scripts/update_nfl_epa.py. Rates are null when undefined. */
export interface NflQb {
  id: string
  name: string
  /** nflverse abbreviation of the latest team the QB dropped back for. */
  team: string
  /** Has dropbacksPerTeamGame dropbacks for each game his listed team has played. */
  qualified: boolean
  /** Raw QB EPA per dropback; not displayed. */
  epa: number
  /** EPA per dropback adjusted for the pass defenses faced. */
  adjEpa: number | null
  success: number
  cpoe: number | null
  /** Adjusted EPA per dropback over the latest three games; null until a fourth game. */
  recentEpa: number | null
  adot: number | null
  anya: number | null
  sackRate: number
  intRate: number | null
  tds: number
  ints: number
  /** Total EPA on scrambles and designed runs. */
  rushEpa: number
  /** Total EPA on dropbacks and designed runs. */
  totalEpa: number
  dropbacks: number
  games: number
}

export interface NflQbSnapshot {
  season: number
  throughWeek: number
  lastGameDate: string
  dropbacksPerTeamGame: number
  minListedDropbacks: number
  qbs: NflQb[]
}

export const nflQbSnapshot: NflQbSnapshot = snapshot

/** nflverse uses LA and WAS; ESPN-based colors and team pages use LAR and WSH. */
export function espnAbbreviation(team: string): string {
  return ({ LA: 'LAR', WAS: 'WSH' } as Record<string, string>)[team] ?? team
}
