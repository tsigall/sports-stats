/** ESPN's public feeds are an unofficial integration; validate at the boundary. */
export interface NflTeam {
  id: string
  name: string
  abbreviation: string
  conference: string
  division: string | null
  playoffSeed: number | null
  wins: number
  losses: number
  ties: number
  games: number
  pointsFor: number | null
  pointsAgainst: number | null
  margin: number | null
  scored: number | null
  allowed: number | null
}
export interface NflGame {
  id: string
  date: string
  home: string
  away: string
  homeId: string
  awayId: string
  homeAbbreviation: string
  awayAbbreviation: string
  completed: boolean
  homeScore: string | null
  awayScore: string | null
  state: string
  status: string
  broadcast: string
  /** ESPN's neutral-site flag (international games). Absent means a normal home game. */
  neutralSite?: boolean
}

type Json = Record<string, unknown>
const object = (value: unknown): Json => value && typeof value === 'object' ? value as Json : {}
const array = (value: unknown): unknown[] => Array.isArray(value) ? value : []
const string = (value: unknown): string => typeof value === 'string' ? value : ''

export function parseNflStandings(input: unknown): NflTeam[] {
  const teams = new Map<string, NflTeam>()
  function visit(value: unknown, conference = '', division: string | null = null) {
    const node = object(value)
    const label = string(node.abbreviation)
    if (label === 'AFC' || label === 'NFC') conference = label
    const name = string(node.name)
    if (/^(AFC|NFC) (East|North|South|West)$/.test(name) && name.startsWith(`${conference} `)) division = name
    for (const entry of array(object(node.standings).entries)) {
      const row = object(entry), team = object(row.team)
      const id = string(team.id), name = string(team.displayName)
      if (!id || !name) continue
      const stats = array(row.stats).map(object)
      const stat = (key: string): number | null => {
        const value = stats.find(s => s.name === key)?.value
        return typeof value === 'number' && Number.isFinite(value) ? value : null
      }
      const wins = stat('wins'), losses = stat('losses'), ties = stat('ties')
      if (wins === null || losses === null || ties === null) continue
      const games = wins + losses + ties
      const pointsFor = stat('pointsFor'), pointsAgainst = stat('pointsAgainst')
      const seed = stat('playoffSeed')
      teams.set(id, {
        id, name, abbreviation: string(team.abbreviation), conference, division,
        playoffSeed: seed !== null && Number.isInteger(seed) && seed >= 1 && seed <= 16 ? seed : null,
        wins, losses, ties, games, pointsFor, pointsAgainst,
        scored: games > 0 && pointsFor !== null ? pointsFor / games : null,
        allowed: games > 0 && pointsAgainst !== null ? pointsAgainst / games : null,
        margin: games > 0 && pointsFor !== null && pointsAgainst !== null ? (pointsFor - pointsAgainst) / games : null,
      })
    }
    array(node.children).forEach(child => visit(child, conference, division))
  }
  visit(input)
  return [...teams.values()]
}

export function parseNflScoreboard(input: unknown): NflGame[] {
  return array(object(input).events).flatMap(value => {
    const event = object(value), competition = object(array(event.competitions)[0])
    const competitors = array(competition.competitors).map(object)
    const home = competitors.find(c => c.homeAway === 'home')
    const away = competitors.find(c => c.homeAway === 'away')
    const id = string(event.id), date = string(event.date)
    if (!id || !home || !away || !Number.isFinite(Date.parse(date))) return []
    const status = object(object(competition.status ?? event.status).type)
    const state = string(status.state)
    // The scoreboard sends a string; the team schedule feed sends { value, displayValue }.
    const score = (value: unknown) => typeof value === 'string' || typeof value === 'number' ? String(value)
      : typeof object(value).displayValue === 'string' ? string(object(value).displayValue) : null
    return [{
      id, date, home: string(object(home.team).displayName), away: string(object(away.team).displayName),
      homeId: string(object(home.team).id), awayId: string(object(away.team).id),
      homeAbbreviation: string(object(home.team).abbreviation), awayAbbreviation: string(object(away.team).abbreviation),
      completed: status.completed === true && !/postponed|cancelled|canceled|suspended/i.test(`${string(status.name)} ${string(status.detail)} ${string(status.description)}`),
      homeScore: state === 'pre' ? null : score(home.score),
      awayScore: state === 'pre' ? null : score(away.score),
      state, status: string(status.detail) || string(status.description) || 'Status unavailable',
      broadcast: array(competition.broadcasts).flatMap(b => array(object(b).names)).filter(n => typeof n === 'string').join(' / '),
      ...(competition.neutralSite === true ? { neutralSite: true } : {}),
    }]
  }).sort((a, b) => a.date.localeCompare(b.date))
}

/** Keep live and unplayed games above results; never mutate the source slate. */
export function orderNflGames(games: readonly NflGame[]): NflGame[] {
  const group = (game: NflGame) => game.completed ? 2 : game.state === 'in' ? 0 : 1
  return [...games].sort((a, b) => group(a) - group(b) || Date.parse(a.date) - Date.parse(b.date) || a.id.localeCompare(b.id))
}

export function nflSeason(now = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: 'numeric' }).formatToParts(now)
  const year = Number(parts.find(p => p.type === 'year')?.value)
  const month = Number(parts.find(p => p.type === 'month')?.value)
  return month < 8 ? year - 1 : year
}

async function readFeed(url: string, revalidate: number): Promise<Json> {
  const res = await fetch(url, { next: { revalidate }, signal: AbortSignal.timeout(12000) })
  if (!res.ok) throw new Error(`NFL feed returned ${res.status}`)
  return object(await res.json())
}

export async function fetchNflStandings(season: number): Promise<NflTeam[]> {
  const data = await readFeed(`https://site.api.espn.com/apis/v2/sports/football/nfl/standings?season=${season}&seasontype=2&level=3`, 60)
  const teams = parseNflStandings(data)
  if (teams.length !== 32) throw new Error('NFL standings are incomplete')
  return teams
}

export function nflTeamHref(abbreviation: string): string {
  return `/nfl/teams/${encodeURIComponent(abbreviation.toLowerCase())}`
}

export interface NflTeamWeek { week: number; game: NflGame | null }

/** One row per week; a week without a game for the team is its bye. */
export function nflTeamSchedule(weeks: readonly { week: number; games: readonly NflGame[] }[], teamId: string): NflTeamWeek[] {
  return weeks.map(({ week, games }) => ({ week, game: games.find(game => game.homeId === teamId || game.awayId === teamId) ?? null }))
}

/** Parse ESPN's per-team schedule feed into all 18 regular-season weeks. */
export function parseNflTeamSchedule(input: unknown, teamId: string): NflTeamWeek[] {
  const weekById = new Map(array(object(input).events).map(value => {
    const event = object(value)
    return [string(event.id), Number(object(event.week).number)] as const
  }))
  const games = parseNflScoreboard(input)
  return nflTeamSchedule(Array.from({ length: 18 }, (_, index) => ({
    week: index + 1, games: games.filter(game => weekById.get(game.id) === index + 1),
  })), teamId)
}

/** One request for a team's season, instead of one scoreboard request per week. */
export async function fetchNflTeamSchedule(season: number, teamId: string): Promise<NflTeamWeek[]> {
  const data = await readFeed(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/teams/${encodeURIComponent(teamId)}/schedule?season=${season}&seasontype=2`, 60)
  const schedule = parseNflTeamSchedule(data, teamId)
  if (!schedule.some(row => row.game)) throw new Error('NFL team schedule is unavailable')
  return schedule
}

export function formatNflRecord(team: Pick<NflTeam, 'wins' | 'losses' | 'ties'>): string {
  return `${team.wins}–${team.losses}${team.ties ? `–${team.ties}` : ''}`
}

/** Never substitute win percentage or feed order for the provider's tiebreakers. */
export function conferencePlayoffOrder(teams: NflTeam[], conference: 'AFC' | 'NFC'): NflTeam[] | null {
  const members = teams.filter(team => team.conference === conference)
  if (members.length !== 16 || !members.some(team => team.games > 0)) return null
  const seeds = members.map(team => team.playoffSeed)
  if (seeds.some(seed => seed === null || !Number.isInteger(seed) || seed < 1 || seed > 16)
    || new Set(seeds).size !== 16 || new Set(members.map(team => team.id)).size !== 16) return null
  return members.sort((a, b) => a.playoffSeed! - b.playoffSeed!)
}

export async function fetchNflWeek(season: number, week?: number, seasonType = 2) {
  const base = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard'
  // The default feed can contain only today's games. Resolve its week, then request the whole slate.
  if (week === undefined) {
    const current = await readFeed(base, 60)
    const currentSeason = object(current.season)
    season = Number(currentSeason.year) || season
    seasonType = Number(currentSeason.type) || 2
    week = Number(object(current.week).number) || 1
  }
  const data = await readFeed(`${base}?dates=${season}&seasontype=${seasonType}&week=${week}&limit=100`, 60)
  if (!Array.isArray(data.events)) throw new Error('NFL scoreboard is unavailable')
  return { season, week, seasonType, games: parseNflScoreboard(data) }
}

/** ESPN's weekly feed is used instead of assuming its default scoreboard includes the season. */
export async function fetchNflRegularSeason(season: number): Promise<NflGame[]> {
  const weeks = await Promise.all(Array.from({ length: 18 }, (_, index) => fetchNflWeek(season, index + 1, 2)))
  if (weeks.some(week => week.season !== season || week.seasonType !== 2)) throw new Error('NFL regular-season schedule is unavailable')
  return weeks.flatMap(week => week.games).sort((a, b) => a.date.localeCompare(b.date))
}
