/** ESPN's public NBA feeds are an unofficial integration; validate at the boundary. Team ids are ESPN id strings. */
export interface NbaStanding {
  teamId: string
  conference: 'East' | 'West'
  wins: number
  losses: number
  winPct: number | null
  gamesBehind: number | null
  seed: number | null
  streak: string | null
  home: string | null
  road: string | null
  lastTen: string | null
  pointsFor: number | null
  pointsAgainst: number | null
}

export interface NbaLiveGame {
  id: string
  date: string
  homeId: string
  awayId: string
  completed: boolean
  state: string
  status: string
  homeScore: number | null
  awayScore: number | null
  neutral: boolean
  note: string | null
  broadcast: string
  seasonType: number | null
  /** NBA Cup championship game: played, but not part of the regular-season record. */
  cupFinal: boolean
}

type Json = Record<string, unknown>
const object = (value: unknown): Json => value && typeof value === 'object' ? value as Json : {}
const array = (value: unknown): unknown[] => Array.isArray(value) ? value : []
const string = (value: unknown): string => typeof value === 'string' ? value : ''
const finite = (value: unknown): number | null => typeof value === 'number' && Number.isFinite(value) ? value : null

export function parseNbaStandings(input: unknown): NbaStanding[] {
  const teams = new Map<string, NbaStanding>()
  function visit(value: unknown, conference: 'East' | 'West' | '' = '') {
    const node = object(value)
    const label = string(node.abbreviation)
    if (label === 'East' || label === 'West') conference = label
    for (const entry of array(object(node.standings).entries)) {
      const row = object(entry), id = string(object(row.team).id)
      if (!id || !conference) continue
      const stats = array(row.stats).map(object)
      const stat = (name: string): number | null => finite(stats.find(s => s.name === name)?.value)
      const record = (type: string): string | null => {
        const text = stats.find(s => s.type === type)?.displayValue
        return typeof text === 'string' && /^\d+-\d+$/.test(text) ? text : null
      }
      const wins = stat('wins'), losses = stat('losses')
      if (wins === null || losses === null) continue
      const seed = stat('playoffSeed')
      const streakStat = stats.find(s => s.name === 'streak')
      const streak = string(streakStat?.displayValue)
      teams.set(id, {
        teamId: id, conference, wins, losses,
        winPct: stat('winPercent'), gamesBehind: stat('gamesBehind'),
        seed: seed !== null && Number.isInteger(seed) && seed >= 1 && seed <= 15 ? seed : null,
        streak: /^[WL]\d+$/.test(streak) ? streak : null,
        home: record('home'), road: record('road'), lastTen: record('lasttengames'),
        pointsFor: stat('pointsFor'), pointsAgainst: stat('pointsAgainst'),
      })
    }
    array(node.children).forEach(child => visit(child, conference))
  }
  visit(input)
  return [...teams.values()]
}

/** Seed order for one conference; null when seeds are missing or duplicated. Never falls back to win percentage. */
export function nbaConferenceOrder(standings: readonly NbaStanding[], conference: 'East' | 'West'): NbaStanding[] | null {
  const members = standings.filter(team => team.conference === conference)
  if (members.length !== 15) return null
  const seeds = members.map(team => team.seed)
  if (seeds.some(seed => seed === null) || new Set(seeds).size !== 15) return null
  return [...members].sort((a, b) => a.seed! - b.seed!)
}

const NOT_PLAYED = /postponed|cancelled|canceled|suspended/i

export function parseNbaScoreboard(input: unknown): NbaLiveGame[] {
  return array(object(input).events).flatMap((value): NbaLiveGame[] => {
    const event = object(value), competition = object(array(event.competitions)[0])
    const competitors = array(competition.competitors).map(object)
    const home = competitors.find(c => c.homeAway === 'home')
    const away = competitors.find(c => c.homeAway === 'away')
    const id = string(event.id), date = string(event.date)
    if (!id || !home || !away || !Number.isFinite(Date.parse(date))) return []
    const homeTeam = object(home.team), awayTeam = object(away.team)
    const homeId = string(homeTeam.id), awayId = string(awayTeam.id)
    const placeholder = (teamId: string, team: Json) => !teamId || teamId.startsWith('-') || string(team.abbreviation) === 'TBD'
    if (placeholder(homeId, homeTeam) || placeholder(awayId, awayTeam)) return []
    const status = object(object(competition.status ?? event.status).type)
    const state = string(status.state)
    // The scoreboard sends a string; the team schedule feed sends { value, displayValue }.
    const score = (raw: unknown): number | null => {
      if (state === 'pre') return null
      const text = typeof raw === 'string' ? raw : typeof raw === 'number' ? String(raw)
        : typeof object(raw).displayValue === 'string' ? string(object(raw).displayValue) : ''
      const n = text.trim() === '' ? NaN : Number(text)
      return Number.isFinite(n) ? n : null
    }
    const text = `${string(status.name)} ${string(status.detail)} ${string(status.description)}`
    const note = array(competition.notes).map(n => string(object(n).headline)).find(Boolean) ?? null
    const seasonType = finite(object(event.season).type)
    return [{
      id, date, homeId, awayId,
      completed: status.completed === true && !NOT_PLAYED.test(text),
      state,
      status: (state === 'in' ? string(status.shortDetail) : '') || string(status.detail) || string(status.shortDetail) || string(status.description) || 'Status unavailable',
      homeScore: score(home.score), awayScore: score(away.score),
      neutral: competition.neutralSite === true,
      note,
      broadcast: array(competition.broadcasts).flatMap(b => array(object(b).names)).filter(n => typeof n === 'string').join(' / '),
      seasonType,
      cupFinal: string(object(competition.type).abbreviation) === 'CC',
    }]
  }).sort((a, b) => Date.parse(a.date) - Date.parse(b.date) || a.id.localeCompare(b.id))
}

/** Live games first, then upcoming, then finals; by time. Never mutates the source slate. */
export function orderNbaGames(games: readonly NbaLiveGame[]): NbaLiveGame[] {
  const group = (game: NbaLiveGame) => game.completed ? 2 : game.state === 'in' ? 0 : 1
  return [...games].sort((a, b) => group(a) - group(b) || Date.parse(a.date) - Date.parse(b.date) || a.id.localeCompare(b.id))
}

function easternParts(now: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', hourCycle: 'h23',
  }).formatToParts(now)
  const get = (type: string) => Number(parts.find(p => p.type === type)?.value)
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour') }
}

/** ESPN season year is the end year: Oct-Dec belong to year + 1. */
export function nbaSeason(now = new Date()): number {
  const { year, month } = easternParts(now)
  return month >= 10 ? year + 1 : year
}

export function isNbaDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
}

/** Calendar arithmetic in UTC, so daylight saving never shifts the day. */
export function shiftNbaDay(day: string, days: number): string {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** Slate date in US Eastern. Before 5 AM it is still the previous day, so late West-coast games stay on screen. */
export function nbaToday(now = new Date()): string {
  const { year, month, day, hour } = easternParts(now)
  const today = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  return hour < 5 ? shiftNbaDay(today, -1) : today
}

export function formatNbaRecord(team: { wins: number; losses: number }): string {
  return `${team.wins}–${team.losses}`
}

async function readFeed(url: string, revalidate: number): Promise<Json> {
  const res = await fetch(url, { next: { revalidate }, signal: AbortSignal.timeout(12000) })
  if (!res.ok) throw new Error(`NBA feed returned ${res.status}`)
  return object(await res.json())
}

export async function fetchNbaStandings(season: number): Promise<NbaStanding[]> {
  const data = await readFeed(`https://site.api.espn.com/apis/v2/sports/basketball/nba/standings?season=${season}&seasontype=2&level=2`, 60)
  const standings = parseNbaStandings(data)
  if (standings.length !== 30) throw new Error('NBA standings are incomplete')
  return standings
}

export async function fetchNbaScoreboard(day: string): Promise<NbaLiveGame[]> {
  if (!isNbaDay(day)) throw new Error('NBA scoreboard day must be YYYY-MM-DD')
  const data = await readFeed(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=${day.replaceAll('-', '')}`, 30)
  if (!Array.isArray(data.events)) throw new Error('NBA scoreboard is unavailable')
  return parseNbaScoreboard(data)
}

/** One request returns a team's whole regular season, past and future. */
export async function fetchNbaTeamSchedule(season: number, teamId: string): Promise<NbaLiveGame[]> {
  const data = await readFeed(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/${encodeURIComponent(teamId)}/schedule?season=${season}&seasontype=2`, 300)
  const games = parseNbaScoreboard(data)
  if (games.length === 0) throw new Error('NBA team schedule is unavailable')
  return games
}
