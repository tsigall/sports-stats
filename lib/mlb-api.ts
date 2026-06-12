import type {
  TeamBattingStats,
  TeamPitchingStats,
  ScheduleGame,
  StarterStats,
  Linescore,
  BatterStats,
  BoxscoreLineup,
  BatterLineupEntry,
  StandingRecord,
  PlayerLeagueRanks,
  BatterLeagueRanks,
  PitcherLeagueRanks,
  TeamHittingSplits,
  TeamHittingSplit,
  InjuredPlayer,
} from './types'
import { FIP_CONSTANT, REPLACEMENT_FIP, RUNS_PER_WIN } from './constants'
import { calculateWoba, calculateOffensiveWarForPlayer } from './metrics'
import { todayEastern } from './dates'

const BASE_URL = 'https://statsapi.mlb.com/api/v1'
const SEASON = '2026'

// MLB API team IDs for all 30 teams
export const TEAM_IDS: Record<string, number> = {
  ARI: 109, AZ:  109,
  ATL: 144, BAL: 110, BOS: 111, CHC: 112,
  CWS: 145, CHA: 145,
  CIN: 113, CLE: 114, COL: 115, DET: 116,
  HOU: 117, KC:  118, KCR: 118,
  LAA: 108, LAD: 119, MIA: 146,
  MIL: 158, MIN: 142, NYM: 121, NYY: 147,
  OAK: 133, ATH: 133,
  PHI: 143, PIT: 134, SDP: 135, SF:  137, SEA: 136,
  STL: 138, TB:  139, TBR: 139,
  TEX: 140, TOR: 141, WSH: 120, WAS: 120,
}

// Convert MLB API innings pitched string "241.2" to decimal 241.667
export function parseInningsPitched(ip: string): number {
  const [whole, thirds] = ip.split('.').map(Number)
  return whole + (thirds || 0) / 3
}

// Parse team batting stats from MLB API team stats response
// Returns null if the API response has no stats (e.g. early season, no games played)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parseTeamBattingStats(apiTeam: any): TeamBattingStats | null {
  const stat = apiTeam.stats?.[0]?.splits?.[0]?.stat
  if (!stat) return null
  return {
    teamId: apiTeam.id,
    teamName: apiTeam.name,
    nickname: apiTeam.nickname ?? apiTeam.name,
    abbreviation: apiTeam.abbreviation === 'SD' ? 'SDP' : apiTeam.abbreviation,
    gamesPlayed: stat.gamesPlayed ?? 0,
    plateAppearances: stat.plateAppearances ?? 0,
    atBats: stat.atBats ?? 0,
    hits: stat.hits ?? 0,
    doubles: stat.doubles ?? 0,
    triples: stat.triples ?? 0,
    homeRuns: stat.homeRuns ?? 0,
    walks: stat.baseOnBalls ?? 0,
    intentionalWalks: stat.intentionalWalks ?? 0,
    hitByPitch: stat.hitByPitch ?? 0,
    sacFlies: stat.sacFlies ?? 0,
    strikeouts: stat.strikeOuts ?? 0,
    runsScoredPerGame: stat.gamesPlayed > 0 ? stat.runs / stat.gamesPlayed : 0,
  }
}

// Parse team pitching stats from MLB API team stats response
// Returns null if the API response has no stats
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parseTeamPitchingStats(apiTeam: any): TeamPitchingStats | null {
  const stat = apiTeam.stats?.[0]?.splits?.[0]?.stat
  if (!stat) return null
  return {
    teamId: apiTeam.id,
    gamesPlayed: stat.gamesPlayed ?? 0,
    inningsPitched: parseInningsPitched(stat.inningsPitched ?? '0.0'),
    homeRunsAllowed: stat.homeRuns ?? 0,
    walksAllowed: stat.baseOnBalls ?? 0,
    hitByPitchAllowed: stat.hitByPitch ?? 0,
    strikeoutsRecorded: stat.strikeOuts ?? 0,
    earnedRunAverage: stat.gamesPlayed > 0 ? stat.runs / stat.gamesPlayed : 0,
  }
}

// Fetch one team's batting splits vs LHP and vs RHP.
// Uses statSplits with sitCodes=vl,vr — one call returns both splits.
export async function fetchTeamHittingSplits(teamId: number): Promise<TeamHittingSplits> {
  try {
    const res = await fetch(
      `${BASE_URL}/teams/${teamId}/stats?stats=statSplits&season=${SEASON}&group=hitting&sitCodes=vl,vr`,
      { next: { revalidate: 3600 } }
    )
    const data = await res.json()
    const splits = data.stats?.[0]?.splits ?? []
    const parseSplit = (code: string): TeamHittingSplit | null => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const s = splits.find((x: any) => x.split?.code === code)
      if (!s?.stat) return null
      return {
        avg: parseFloat(s.stat.avg ?? '0') || 0,
        obp: parseFloat(s.stat.obp ?? '0') || 0,
        slg: parseFloat(s.stat.slg ?? '0') || 0,
        ops: parseFloat(s.stat.ops ?? '0') || 0,
        plateAppearances: s.stat.plateAppearances ?? 0,
      }
    }
    return { vsL: parseSplit('vl'), vsR: parseSplit('vr') }
  } catch {
    return { vsL: null, vsR: null }
  }
}

// Fetch team batting splits vs LHP and vs RHP for all 30 teams.
export async function fetchAllTeamHittingSplits(): Promise<Record<number, TeamHittingSplits>> {
  const teamIds = [...new Set(Object.values(TEAM_IDS))]
  const result: Record<number, TeamHittingSplits> = {}
  await Promise.all(
    teamIds.map(async (id) => {
      result[id] = await fetchTeamHittingSplits(id)
    })
  )
  return result
}

// Reverse lookup: teamId -> abbreviation (schedule API doesn't return abbreviation)
const ID_TO_ABBREV: Record<number, string> = Object.fromEntries(
  Object.entries(TEAM_IDS).map(([abbrev, id]) => [id, abbrev])
)

// Parse schedule API response into ScheduleGame[]
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parseSchedule(apiResponse: any): ScheduleGame[] {
  const games: ScheduleGame[] = []
  for (const date of apiResponse.dates ?? []) {
    for (const game of date.games ?? []) {
      const gameDate = game.officialDate ?? game.gameDate?.slice(0, 10) ?? ''
      const timeUtc = new Date(game.gameDate)
      const gameTime = timeUtc.toLocaleTimeString('en-US', {
        timeZone: 'America/New_York',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }) + ' ET'

      const homeId = game.teams.home.team.id
      const awayId = game.teams.away.team.id
      // Present only when the fetch hydrates probablePitcher / linescore
      const homePP = game.teams.home.probablePitcher
      const awayPP = game.teams.away.probablePitcher

      games.push({
        gameId: game.gamePk,
        gameDate,
        gameTime,
        status: game.status?.abstractGameState ?? 'Unknown',
        homeTeamId: homeId,
        homeTeamName: game.teams.home.team.name,
        homeTeamAbbreviation: ID_TO_ABBREV[homeId] ?? '',
        awayTeamId: awayId,
        awayTeamName: game.teams.away.team.name,
        awayTeamAbbreviation: ID_TO_ABBREV[awayId] ?? '',
        homeScore: game.teams.home.score,
        awayScore: game.teams.away.score,
        homeProbablePitcher: homePP ? { id: homePP.id, name: homePP.fullName } : undefined,
        awayProbablePitcher: awayPP ? { id: awayPP.id, name: awayPP.fullName } : undefined,
        currentInning: game.linescore?.currentInning,
        inningState: game.linescore?.inningState,
      })
    }
  }
  return games
}

// Fetch all 30 teams with batting stats for the current season
export async function fetchAllTeamBattingStats(): Promise<TeamBattingStats[]> {
  const teamIds = [...new Set(Object.values(TEAM_IDS))]
  const results = await Promise.all(
    teamIds.map(async (id) => {
      const [statsRes, teamRes] = await Promise.all([
        fetch(`${BASE_URL}/teams/${id}/stats?stats=season&season=${SEASON}&group=hitting`, { next: { revalidate: 3600 } }),
        fetch(`${BASE_URL}/teams/${id}`, { next: { revalidate: 86400 } }),
      ])
      const [data, teamData] = await Promise.all([statsRes.json(), teamRes.json()])
      return parseTeamBattingStats({
        ...data,
        id,
        name: teamData.teams[0].name,
        nickname: teamData.teams[0].teamName,
        abbreviation: teamData.teams[0].abbreviation,
      })
    })
  )
  return results.filter((r): r is TeamBattingStats => r !== null)
}

// Fetch all 30 teams with pitching stats for the current season
export async function fetchAllTeamPitchingStats(): Promise<TeamPitchingStats[]> {
  const teamIds = [...new Set(Object.values(TEAM_IDS))]
  const results = await Promise.all(
    teamIds.map(async (id) => {
      const res = await fetch(
        `${BASE_URL}/teams/${id}/stats?stats=season&season=${SEASON}&group=pitching`,
        { next: { revalidate: 3600 } }
      )
      const data = await res.json()
      return parseTeamPitchingStats({ ...data, id })
    })
  )
  return results.filter((r): r is TeamPitchingStats => r !== null)
}

// Returns map of teamId -> { wins, losses }
export async function fetchStandings(): Promise<Record<number, { wins: number; losses: number }>> {
  const res = await fetch(
    `${BASE_URL}/standings?leagueId=103,104&season=${SEASON}&standingsType=regularSeason`,
    { next: { revalidate: 3600 } }
  )
  const data = await res.json()
  const result: Record<number, { wins: number; losses: number }> = {}
  for (const record of data.records ?? []) {
    for (const teamRecord of record.teamRecords ?? []) {
      result[teamRecord.team.id] = {
        wins: teamRecord.wins,
        losses: teamRecord.losses,
      }
    }
  }
  return result
}

const DIVISION_NAMES: Record<number, string> = {
  200: 'American League West',
  201: 'American League East',
  202: 'American League Central',
  203: 'National League West',
  204: 'National League East',
  205: 'National League Central',
}

// Returns map of teamId -> StandingRecord (wins, losses, division name, games back)
export async function fetchStandingsWithDivisions(): Promise<Record<number, StandingRecord>> {
  const res = await fetch(
    `${BASE_URL}/standings?leagueId=103,104&season=${SEASON}&standingsType=regularSeason`,
    { next: { revalidate: 3600 } }
  )
  const data = await res.json()
  const result: Record<number, StandingRecord> = {}
  for (const record of data.records ?? []) {
    const divisionId: number = record.division?.id ?? 0
    const divisionName: string = DIVISION_NAMES[divisionId] ?? ''
    for (const teamRecord of record.teamRecords ?? []) {
      // Find this team's record specifically within their division
      const divRecord = (teamRecord.records?.divisionRecords ?? [])
        .find((r: { division: { id: number }; wins: number; losses: number }) => r.division?.id === divisionId)
      // Last-10 record from the same response's split records
      const lastTen = (teamRecord.records?.splitRecords ?? [])
        .find((r: { type: string }) => r.type === 'lastTen')
      result[teamRecord.team.id] = {
        wins: teamRecord.wins,
        losses: teamRecord.losses,
        divisionName,
        gamesBack: teamRecord.divisionGamesBack ?? '-',
        divisionWins: divRecord?.wins ?? 0,
        divisionLosses: divRecord?.losses ?? 0,
        // Race fields (verified against the live API response 2026-06-10):
        // divisionRank/wildCardRank arrive as strings ("1"); wildCardRank is
        // absent for division leaders; wildCardGamesBack is '+x.x' (cushion),
        // '-' (at the cut / leader), or 'x.x' (chasing).
        divisionRank: teamRecord.divisionRank !== undefined ? Number(teamRecord.divisionRank) : undefined,
        wildCardRank: teamRecord.wildCardRank !== undefined ? Number(teamRecord.wildCardRank) : undefined,
        wildCardGamesBack: teamRecord.wildCardGamesBack,
        divisionLeader: teamRecord.divisionLeader,
        streakCode: teamRecord.streak?.streakCode,
        clinchIndicator: teamRecord.clinchIndicator,
        lastTenWins: lastTen?.wins,
        lastTenLosses: lastTen?.losses,
      }
    }
  }
  return result
}

// Fetch schedule for a given date (YYYY-MM-DD)
export async function fetchScheduleForDate(date: string): Promise<ScheduleGame[]> {
  const res = await fetch(
    `${BASE_URL}/schedule?sportId=1&date=${date}&hydrate=probablePitcher,linescore`,
    { next: { revalidate: 1800 } }
  )
  const data = await res.json()
  return parseSchedule(data)
}

// Fetch upcoming schedule for a team from today through end of season
export async function fetchTeamSchedule(teamId: number): Promise<ScheduleGame[]> {
  const today = todayEastern()
  const endOfSeason = `${SEASON}-10-05`
  const res = await fetch(
    `${BASE_URL}/schedule?sportId=1&teamId=${teamId}&startDate=${today}&endDate=${endOfSeason}&gameType=R`,
    { next: { revalidate: 3600 } }
  )
  const data = await res.json()
  return parseSchedule(data)
}

// Shared helper: fetch one pitcher's season stats and compute FIP/WAR
async function fetchPitcherStats(pitcherId: number, pitcherName: string, teamId: number): Promise<StarterStats | null> {
  const [statsRes, personRes] = await Promise.all([
    fetch(
      `${BASE_URL}/people/${pitcherId}/stats?stats=season&season=${SEASON}&group=pitching`,
      { next: { revalidate: 3600 } }
    ),
    fetch(
      `${BASE_URL}/people/${pitcherId}`,
      { next: { revalidate: 86400 } }
    ),
  ])
  const [statsData, personData] = await Promise.all([statsRes.json(), personRes.json()])
  const stat = statsData.stats?.[0]?.splits?.[0]?.stat
  if (!stat) return null

  const ip = parseInningsPitched(stat.inningsPitched ?? '0.0')
  const fip = ip > 0
    ? (13 * (stat.homeRuns ?? 0) + 3 * ((stat.baseOnBalls ?? 0) + (stat.hitByPitch ?? 0)) - 2 * (stat.strikeOuts ?? 0)) / ip + FIP_CONSTANT
    : REPLACEMENT_FIP
  const war = ((REPLACEMENT_FIP - fip) / 9) * ip / RUNS_PER_WIN
  const eraRaw = stat.era
  const era = typeof eraRaw === 'number' ? eraRaw : (typeof eraRaw === 'string' ? parseFloat(eraRaw) : undefined)
  const pitchHand: string | undefined = personData.people?.[0]?.pitchHand?.code

  return {
    pitcherId,
    pitcherName,
    teamId,
    war: Math.round(war * 10) / 10,
    fip: Math.round(fip * 100) / 100,
    inningsPitched: Math.round(ip * 3) / 3,
    strikeoutsPer9: ip > 0 ? Math.round((stat.strikeOuts / ip) * 9 * 10) / 10 : 0,
    walksPer9: ip > 0 ? Math.round((stat.baseOnBalls / ip) * 9 * 10) / 10 : 0,
    era: era !== undefined && !isNaN(era) ? Math.round(era * 100) / 100 : undefined,
    pitchHand,
    gamesStarted: stat.gamesStarted ?? 0,
    gamesPlayed: stat.gamesPlayed ?? 0,
  }
}

// Fetch every pitcher on a team's active roster with computed FIP/WAR and
// gamesStarted/gamesPlayed. Callers split into rotation vs. bullpen at the page level.
export async function fetchTeamPitchers(teamId: number): Promise<StarterStats[]> {
  const rosterRes = await fetch(
    `${BASE_URL}/teams/${teamId}/roster?rosterType=40Man&season=${SEASON}`,
    { next: { revalidate: 3600 } }
  )
  const rosterData = await rosterRes.json()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pitchers = (rosterData.roster ?? []).filter((p: any) => p.position?.abbreviation === 'P' || p.position?.abbreviation === 'TWP')

  const results = await Promise.all(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    pitchers.map((p: any) => fetchPitcherStats(p.person.id, p.person.fullName, teamId))
  )
  return results.filter((r): r is StarterStats => r !== null)
}

// Fetch one batter's season hitting stats; compute wOBA and per-player oWAR locally.
// homeAbbrev is used for park-factor adjustment.
async function fetchBatterStats(
  batterId: number,
  batterName: string,
  teamId: number,
  position: string,
  homeAbbrev: string,
  batHand?: string,
): Promise<BatterStats | null> {
  const res = await fetch(
    `${BASE_URL}/people/${batterId}/stats?stats=season&season=${SEASON}&group=hitting`,
    { next: { revalidate: 3600 } }
  )
  const data = await res.json()
  const stat = data.stats?.[0]?.splits?.[0]?.stat
  if (!stat) return null

  const pa = stat.plateAppearances ?? 0
  const ab = stat.atBats ?? 0
  const walks = stat.baseOnBalls ?? 0
  const intentionalWalks = stat.intentionalWalks ?? 0
  const hbp = stat.hitByPitch ?? 0
  const hits = stat.hits ?? 0
  const doubles = stat.doubles ?? 0
  const triples = stat.triples ?? 0
  const homeRuns = stat.homeRuns ?? 0
  const sacFlies = stat.sacFlies ?? 0
  const nonIbbWalks = walks - intentionalWalks
  const singles = hits - doubles - triples - homeRuns

  const woba = calculateWoba(
    nonIbbWalks, hbp, singles, doubles, triples, homeRuns,
    ab, nonIbbWalks, sacFlies, hbp,
  )
  const oWar = calculateOffensiveWarForPlayer(woba, pa, homeAbbrev)

  // MLB API returns avg/obp/slg/ops as strings like ".287"; parseFloat handles both.
  const parseRate = (v: unknown) => {
    if (typeof v === 'number') return v
    if (typeof v === 'string') return parseFloat(v) || 0
    return 0
  }

  return {
    batterId,
    batterName,
    teamId,
    position,
    batHand,
    plateAppearances: pa,
    atBats: ab,
    homeRuns,
    rbi: stat.rbi ?? 0,
    walks,
    strikeouts: stat.strikeOuts ?? 0,
    gamesPlayed: stat.gamesPlayed ?? 0,
    avg: parseRate(stat.avg),
    obp: parseRate(stat.obp),
    slg: parseRate(stat.slg),
    ops: parseRate(stat.ops),
    woba: Math.round(woba * 1000) / 1000,
    oWar: Math.round(oWar * 10) / 10,
  }
}

// Fetch every non-pitcher on a team's active roster with season batting stats.
export async function fetchTeamBatters(teamId: number, homeAbbrev: string): Promise<BatterStats[]> {
  const rosterRes = await fetch(
    `${BASE_URL}/teams/${teamId}/roster?rosterType=40Man&season=${SEASON}`,
    { next: { revalidate: 3600 } }
  )
  const rosterData = await rosterRes.json()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const positionPlayers = (rosterData.roster ?? []).filter(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (p: any) => p.position?.abbreviation && p.position.abbreviation !== 'P'
  )

  // Bulk-fetch bat side for all position players in one call (cached 24h — hand doesn't change)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ids = positionPlayers.map((p: any) => p.person.id).join(',')
  const batSideById = new Map<number, string>()
  if (ids) {
    try {
      const peopleRes = await fetch(
        `${BASE_URL}/people?personIds=${ids}`,
        { next: { revalidate: 86400 } }
      )
      const peopleData = await peopleRes.json()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      for (const person of peopleData.people ?? []) {
        if (person.batSide?.code) batSideById.set(person.id, person.batSide.code)
      }
    } catch { /* non-fatal — batHand will just be undefined */ }
  }

  const results = await Promise.all(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    positionPlayers.map((p: any) =>
      fetchBatterStats(p.person.id, p.person.fullName, teamId, p.position.abbreviation, homeAbbrev, batSideById.get(p.person.id))
    )
  )
  return results.filter((r): r is BatterStats => r !== null)
}

// Pull the IL players out of a roster API response. MLB marks injured-list
// players with status codes D7/D10/D15/D60 (concussion/10-day/15-day/60-day);
// everyone else is A (active), RM (reassigned), etc. Pure function for testability.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parseInjuredRosterEntries(rosterData: any): Array<{
  playerId: number
  playerName: string
  position: string
  statusCode: string
  statusDescription: string
}> {
  const injured = []
  for (const p of rosterData.roster ?? []) {
    const code: string = p.status?.code ?? ''
    if (!code.startsWith('D')) continue
    if (!p.person?.id) continue
    injured.push({
      playerId: p.person.id,
      playerName: p.person.fullName ?? '',
      position: p.position?.abbreviation ?? '',
      statusCode: code,
      statusDescription: p.status?.description ?? '',
    })
  }
  return injured
}

// Fetch a team's current IL players with their established season WAR (oWAR for
// batters, FIP WAR for pitchers, both for two-way players). Players with no stats
// this season carry war 0 — no established production means no measurable loss.
// Reuses the same roster + player-stat URLs the team/matchup pages already fetch,
// so Next's fetch cache dedupes nearly all of these calls.
export async function fetchTeamInjuredPlayers(teamId: number): Promise<InjuredPlayer[]> {
  const rosterRes = await fetch(
    `${BASE_URL}/teams/${teamId}/roster?rosterType=40Man&season=${SEASON}`,
    { next: { revalidate: 3600 } }
  )
  const rosterData = await rosterRes.json()
  const entries = parseInjuredRosterEntries(rosterData)
  const homeAbbrev = CANONICAL_TEAM_ABBREV[teamId] ?? 'NYY'

  const results = await Promise.all(
    entries.map(async (e): Promise<InjuredPlayer> => {
      const isPitcher = e.position === 'P' || e.position === 'TWP'
      const isBatter = e.position !== 'P'
      const [pitching, batting] = await Promise.all([
        isPitcher ? fetchPitcherStats(e.playerId, e.playerName, teamId).catch(() => null) : Promise.resolve(null),
        isBatter ? fetchBatterStats(e.playerId, e.playerName, teamId, e.position, homeAbbrev).catch(() => null) : Promise.resolve(null),
      ])
      const war = (pitching?.war ?? 0) + (batting?.oWar ?? 0)
      return { ...e, war: Math.round(war * 10) / 10 }
    })
  )
  return results
}

// Fetch announced batting order from the live boxscore for a game.
// MLB posts lineups ~2 hours before first pitch; before that, returns posted:false.
export async function fetchGameLineups(gameId: number): Promise<BoxscoreLineup> {
  const res = await fetch(
    `${BASE_URL}/game/${gameId}/boxscore`,
    { next: { revalidate: 600 } }
  )
  const data = await res.json()

  const readSide = (side: 'home' | 'away'): BatterLineupEntry[] => {
    const team = data.teams?.[side]
    if (!team) return []
    const players = team.players ?? {}
    // Build the announced STARTING lineup from each player's batting-order code.
    // Starters carry codes 100, 200, … 900 (multiples of 100); substitutes are
    // 101, 902, etc. Reading team.battingOrder instead returns the *latest*
    // occupant of each slot, which captures pinch hitters and defensive
    // replacements rather than the player who actually started there.
    const starters: { slot: number; entry: BatterLineupEntry }[] = []
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for (const player of Object.values<any>(players)) {
      const code = parseInt(player?.battingOrder ?? '', 10)
      if (!Number.isFinite(code) || code % 100 !== 0) continue
      const slot = code / 100
      if (slot < 1 || slot > 9) continue
      starters.push({
        slot,
        entry: {
          batterId: player.person?.id,
          position: player.position?.abbreviation ?? '',
          battingOrder: slot,
          batterName: player.person?.fullName,
          batHand: player.person?.batSide?.code,
        },
      })
    }
    return starters.sort((a, b) => a.slot - b.slot).map(s => s.entry)
  }

  const home = readSide('home')
  const away = readSide('away')
  return { home, away, posted: home.length >= 9 || away.length >= 9 }
}

// Fetch the announced probable pitchers for a specific game with their season stats
export async function fetchProbablePitchers(gameId: number): Promise<{ home: StarterStats | null; away: StarterStats | null }> {
  const res = await fetch(
    `${BASE_URL}/schedule?sportId=1&gamePk=${gameId}&hydrate=probablePitcher`,
    { next: { revalidate: 1800 } }
  )
  const data = await res.json()
  const game = data.dates?.[0]?.games?.[0]
  if (!game) return { home: null, away: null }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const hp: any = game.teams.home.probablePitcher
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ap: any = game.teams.away.probablePitcher
  const homeTeamId: number = game.teams.home.team.id
  const awayTeamId: number = game.teams.away.team.id

  const [home, away] = await Promise.all([
    hp ? fetchPitcherStats(hp.id, hp.fullName, homeTeamId) : Promise.resolve(null),
    ap ? fetchPitcherStats(ap.id, ap.fullName, awayTeamId) : Promise.resolve(null),
  ])
  return { home, away }
}

// Fetch a single game's basic info by game ID
export async function fetchGameById(gameId: number): Promise<ScheduleGame | null> {
  const res = await fetch(
    `${BASE_URL}/schedule?sportId=1&gamePk=${gameId}`,
    { next: { revalidate: 1800 } }
  )
  const data = await res.json()
  const game = data.dates?.[0]?.games?.[0]
  if (!game) return null

  const timeUtc = new Date(game.gameDate)
  const gameTime = timeUtc.toLocaleTimeString('en-US', {
    timeZone: 'America/New_York',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }) + ' ET'

  const homeId: number = game.teams.home.team.id
  const awayId: number = game.teams.away.team.id

  return {
    gameId,
    gameDate: game.officialDate ?? '',
    gameTime,
    status: game.status?.abstractGameState ?? 'Unknown',
    homeTeamId: homeId,
    homeTeamName: game.teams.home.team.name,
    homeTeamAbbreviation: ID_TO_ABBREV[homeId] ?? '',
    awayTeamId: awayId,
    awayTeamName: game.teams.away.team.name,
    awayTeamAbbreviation: ID_TO_ABBREV[awayId] ?? '',
  }
}

// Fetch line score (inning-by-inning breakdown) for a live or completed game
export async function fetchLinescore(gameId: number): Promise<Linescore | null> {
  const res = await fetch(
    `${BASE_URL}/game/${gameId}/linescore`,
    { next: { revalidate: 60 } }
  )
  const data = await res.json()
  if (!data.innings) return null
  return {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    innings: data.innings.map((inn: any) => ({
      num: inn.num,
      home: { runs: inn.home?.runs, hits: inn.home?.hits, errors: inn.home?.errors },
      away: { runs: inn.away?.runs, hits: inn.away?.hits, errors: inn.away?.errors },
    })),
    homeTotal: data.teams?.home ?? { runs: 0, hits: 0, errors: 0 },
    awayTotal: data.teams?.away ?? { runs: 0, hits: 0, errors: 0 },
    currentInning: data.currentInning,
    inningState: data.inningState,
  }
}

// Assign competition ranks (best = 1, ties share a rank) for one stat.
// Values are rounded to display precision before ranking so two players
// showing the same number on the site always get the same rank and color.
export function assignStatRanks<T>(
  items: T[],
  getValue: (item: T) => number | undefined,
  setRank: (item: T, rank: number) => void,
  lowerIsBetter = false,
): void {
  const ranked = items
    .map(item => ({ item, value: getValue(item) }))
    .filter((x): x is { item: T; value: number } => x.value !== undefined && !isNaN(x.value))
    .sort((a, b) => (lowerIsBetter ? a.value - b.value : b.value - a.value))
  let prevValue: number | undefined
  let prevRank = 0
  ranked.forEach((x, i) => {
    const rank = x.value === prevValue ? prevRank : i + 1
    setRank(x.item, rank)
    prevValue = x.value
    prevRank = rank
  })
}

// Fetch league-wide player rank lookups, computed locally from the bulk
// season-stats endpoint (one call per stat group, full player pool).
// Batters are ranked among players with 100+ PA; pitchers among 20+ IP —
// the same qualification thresholds as fetchLeagueBatters/fetchLeaguePitchers.
// (The /stats/leaders endpoint caps results at 100 and its playerPool=All ERA
// list is flooded by tiny-sample 0.00 ERAs, which made rank-based coloring wrong.)
// Returns empty maps on failure so pages degrade gracefully.
export async function fetchLeaguePlayerRanks(): Promise<PlayerLeagueRanks> {
  try {
    const [batterRes, pitcherRes] = await Promise.all([
      fetch(
        `${BASE_URL}/stats?stats=season&group=hitting&season=${SEASON}&playerPool=ALL&limit=5000&sportId=1`,
        { next: { revalidate: 3600 } }
      ),
      fetch(
        `${BASE_URL}/stats?stats=season&group=pitching&season=${SEASON}&playerPool=ALL&limit=5000&sportId=1`,
        { next: { revalidate: 3600 } }
      ),
    ])
    const [batterData, pitcherData] = await Promise.all([batterRes.json(), pitcherRes.json()])

    const parseRate = (v: unknown): number | undefined => {
      if (typeof v === 'number') return v
      if (typeof v === 'string') {
        const n = parseFloat(v)
        return isNaN(n) ? undefined : n
      }
      return undefined
    }

    // Qualified batters: 100+ PA. wOBA is computed the same way as fetchBatterStats
    // so ranks line up with the values displayed in tables.
    interface BatterRow { id: number; avg?: number; obp?: number; slg?: number; ops?: number; woba: number }
    const batterRows: BatterRow[] = []
    for (const split of batterData.stats?.[0]?.splits ?? []) {
      const id: number = split.player?.id
      const stat = split.stat
      if (!id || !stat || (stat.plateAppearances ?? 0) < 100) continue
      const nonIbbWalks = (stat.baseOnBalls ?? 0) - (stat.intentionalWalks ?? 0)
      const singles = (stat.hits ?? 0) - (stat.doubles ?? 0) - (stat.triples ?? 0) - (stat.homeRuns ?? 0)
      const woba = calculateWoba(
        nonIbbWalks, stat.hitByPitch ?? 0, singles, stat.doubles ?? 0, stat.triples ?? 0, stat.homeRuns ?? 0,
        stat.atBats ?? 0, nonIbbWalks, stat.sacFlies ?? 0, stat.hitByPitch ?? 0,
      )
      batterRows.push({
        id,
        avg: parseRate(stat.avg),
        obp: parseRate(stat.obp),
        slg: parseRate(stat.slg),
        ops: parseRate(stat.ops),
        woba: Math.round(woba * 1000) / 1000,
      })
    }

    const batters: Record<number, BatterLeagueRanks> = {}
    const batterRank = (id: number) => (batters[id] ??= {})
    assignStatRanks(batterRows, r => r.avg, (r, rank) => { batterRank(r.id).avg = rank })
    assignStatRanks(batterRows, r => r.obp, (r, rank) => { batterRank(r.id).obp = rank })
    assignStatRanks(batterRows, r => r.slg, (r, rank) => { batterRank(r.id).slg = rank })
    assignStatRanks(batterRows, r => r.ops, (r, rank) => { batterRank(r.id).ops = rank })
    assignStatRanks(batterRows, r => r.woba, (r, rank) => { batterRank(r.id).woba = rank })

    // Qualified pitchers: 20+ IP. FIP/K9/BB9 use the same formulas and rounding
    // as fetchPitcherStats so ranks line up with displayed values.
    interface PitcherRow { id: number; era?: number; k9: number; bb9: number; fip: number }
    const pitcherRows: PitcherRow[] = []
    for (const split of pitcherData.stats?.[0]?.splits ?? []) {
      const id: number = split.player?.id
      const stat = split.stat
      if (!id || !stat) continue
      const ip = parseInningsPitched(stat.inningsPitched ?? '0.0')
      if (ip < 20) continue
      const fip = (13 * (stat.homeRuns ?? 0) + 3 * ((stat.baseOnBalls ?? 0) + (stat.hitByPitch ?? 0)) - 2 * (stat.strikeOuts ?? 0)) / ip + FIP_CONSTANT
      const era = parseRate(stat.era)
      pitcherRows.push({
        id,
        era: era !== undefined ? Math.round(era * 100) / 100 : undefined,
        k9: Math.round(((stat.strikeOuts ?? 0) / ip) * 9 * 10) / 10,
        bb9: Math.round(((stat.baseOnBalls ?? 0) / ip) * 9 * 10) / 10,
        fip: Math.round(fip * 100) / 100,
      })
    }

    const pitchers: Record<number, PitcherLeagueRanks> = {}
    const pitcherRank = (id: number) => (pitchers[id] ??= {})
    assignStatRanks(pitcherRows, r => r.era, (r, rank) => { pitcherRank(r.id).era = rank }, true)
    assignStatRanks(pitcherRows, r => r.k9, (r, rank) => { pitcherRank(r.id).k9 = rank })
    assignStatRanks(pitcherRows, r => r.fip, (r, rank) => { pitcherRank(r.id).fip = rank }, true)
    assignStatRanks(pitcherRows, r => r.bb9, (r, rank) => { pitcherRank(r.id).bb9 = rank }, true)

    return { batters, pitchers }
  } catch {
    return { batters: {}, pitchers: {} }
  }
}

// Fetch last `count` completed games for a team, most recent first
// Fetch this team's batting orders from the last `count` completed games.
// Returns one 9-deep batting order per game (most recent first). Games where
// the team's lineup wasn't fully posted in the boxscore are skipped.
export async function fetchRecentTeamLineups(
  teamId: number,
  count = 10
): Promise<BatterLineupEntry[][]> {
  const recent = await fetchRecentResults(teamId, count)
  if (recent.length === 0) return []

  const boxes = await Promise.all(
    recent.map(g =>
      fetchGameLineups(g.gameId)
        .then(box => ({ game: g, box }))
        .catch(() => null)
    )
  )

  const lineups: BatterLineupEntry[][] = []
  for (const entry of boxes) {
    if (!entry) continue
    const isHome = entry.game.homeTeamId === teamId
    const side = isHome ? entry.box.home : entry.box.away
    if (side.length < 9) continue
    lineups.push(side.slice(0, 9))
  }
  return lineups
}

// Canonical abbreviation per team ID — used for park factor lookups and display
export const CANONICAL_TEAM_ABBREV: Record<number, string> = {
  109: 'ARI', 144: 'ATL', 110: 'BAL', 111: 'BOS', 112: 'CHC',
  145: 'CWS', 113: 'CIN', 114: 'CLE', 115: 'COL', 116: 'DET',
  117: 'HOU', 118: 'KC',  108: 'LAA', 119: 'LAD', 146: 'MIA',
  158: 'MIL', 142: 'MIN', 121: 'NYM', 147: 'NYY', 133: 'ATH',
  143: 'PHI', 134: 'PIT', 135: 'SDP', 137: 'SF',  136: 'SEA',
  138: 'STL', 139: 'TB',  140: 'TEX', 141: 'TOR', 120: 'WSH',
}

// Fetch all qualified batters (100+ PA) across all 30 teams.
// Reuses per-team fetch with cached results — no extra API calls beyond what team pages use.
export async function fetchLeagueBatters(): Promise<BatterStats[]> {
  const teamIds = [...new Set(Object.values(TEAM_IDS))]
  const results = await Promise.all(
    teamIds.map(id => fetchTeamBatters(id, CANONICAL_TEAM_ABBREV[id] ?? 'NYY'))
  )
  return results.flat().filter(b => b.plateAppearances >= 100)
}

// Fetch all qualified pitchers (20+ IP) across all 30 teams.
export async function fetchLeaguePitchers(): Promise<StarterStats[]> {
  const teamIds = [...new Set(Object.values(TEAM_IDS))]
  const results = await Promise.all(
    teamIds.map(id => fetchTeamPitchers(id))
  )
  return results.flat().filter(p => p.inningsPitched >= 20)
}

export async function fetchRecentResults(teamId: number, count = 5): Promise<ScheduleGame[]> {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date())
  const startOfSeason = `${SEASON}-03-01`
  const res = await fetch(
    `${BASE_URL}/schedule?sportId=1&teamId=${teamId}&startDate=${startOfSeason}&endDate=${today}&gameType=R`,
    { next: { revalidate: 3600 } }
  )
  const data = await res.json()
  const all = parseSchedule(data)
  const completed = all.filter(g => g.status === 'Final').reverse()
  return completed.slice(0, count)
}
