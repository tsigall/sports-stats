import gamesSnapshot from '../data/nba-games.json'
import teamsSnapshot from '../data/nba-teams.json'
import { getNflRanks } from './nfl-rankings'
import { nbaSeason } from './nba-api'
import { computeNbaRatings, projectNbaGame, type NbaProjection, type NbaFourFactors, type NbaGame, type NbaRatings, type NbaTeamRating } from './nba-ratings'

export interface NbaTeamInfo { id: string; espn: string; abbr: string; slug: string; name: string; short: string; conference: 'East' | 'West'; division: string; primary: string; secondary: string }

export interface NbaSnapshot {
  version: number
  season: number
  seasonLabel: string
  generatedAt: string
  lastGameDate: string | null
  source: string
  skipped: unknown[]
  games: NbaGame[]
}

export const nbaSnapshot = gamesSnapshot as NbaSnapshot
export const nbaTeams = teamsSnapshot as readonly NbaTeamInfo[]

const byId = new Map(nbaTeams.map(team => [team.id, team]))
const bySlug = new Map(nbaTeams.flatMap(team => [team.slug, team.abbr, team.espn].map(key => [key.toLowerCase(), team] as const)))

export function nbaTeamById(id: string): NbaTeamInfo | undefined {
  return byId.get(id)
}

/** Case-insensitive; accepts the slug, display abbreviation or ESPN abbreviation (e.g. "gs" and "gsw"). */
export function nbaTeamBySlug(slug: string): NbaTeamInfo | undefined {
  return bySlug.get(slug.toLowerCase())
}

/** Computed once at module load; the snapshot only changes on deploy. */
export const nbaRatings: NbaRatings = computeNbaRatings(nbaSnapshot.games, nbaTeams.map(team => team.id))

export type NbaRatedTeam = NbaTeamInfo & NbaTeamRating
export const nbaRatedTeams: readonly NbaRatedTeam[] = nbaTeams.map(team => ({ ...team, ...nbaRatings.teams.get(team.id)! }))

export type NbaRankKey = 'adjEM' | 'adjO' | 'adjD' | 'adjT' | 'rawO' | 'rawD' | 'rawT' | 'luck' | 'sos' | 'oppO' | 'oppD' | 'wins'

/** Keys where rank 1 is the lowest value: defenses (points allowed) and opponents' defenses (toughest faced). */
const LOWER_IS_BETTER = new Set<NbaRankKey>(['adjD', 'rawD', 'oppD'])

/** League competition ranks (ties share a rank; null = unrated). Rank 1 is the highest value unless noted above. */
export function nbaRanks(key: NbaRankKey, lowerIsBetter = LOWER_IS_BETTER.has(key)): Map<string, number | null> {
  return getNflRanks(nbaRatedTeams, key, lowerIsBetter)
}

/** Rank 1 = best for that side: on defense, low eFG/OR%/FT rate and high TO% are good. Three-point rate has no "better", so rank 1 = most (offense) or fewest allowed (defense). */
export function nbaFactorRanks(side: 'offense' | 'defense', factor: keyof NbaFourFactors, lowerIsBetter?: boolean): Map<string, number | null> {
  const lower = lowerIsBetter ?? (side === 'offense' ? factor === 'tov' : factor !== 'tov')
  const rows = nbaRatedTeams.map(team => ({ id: team.id, name: team.name, value: team[side][factor] }))
  return getNflRanks(rows, 'value', lower)
}

/** False when the snapshot belongs to another season (e.g. opening week before the first refresh). */
export function nbaSnapshotIsCurrent(now = new Date()): boolean {
  return nbaSnapshot.season === nbaSeason(now)
}

/** Projection from the snapshot ratings; null when they are from another season, so stale ratings never project new games. */
export function nbaProjection(homeId: string, awayId: string, neutral = false): NbaProjection | null {
  return nbaSnapshotIsCurrent() ? projectNbaGame(nbaRatings, homeId, awayId, neutral) : null
}

export function nbaTeamHref(team: Pick<NbaTeamInfo, 'slug'>): string {
  return `/nba/teams/${team.slug}`
}

/** "Nov 12"-style date of the latest game in the snapshot. */
export function nbaDataThrough(): string | undefined {
  if (!nbaSnapshot.games.length || !nbaSnapshot.lastGameDate) return undefined
  return new Date(`${nbaSnapshot.lastGameDate}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}
