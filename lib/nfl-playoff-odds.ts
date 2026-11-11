import type { NflGame, NflTeam } from './nfl-api'
import { NFL_PREDICTION_MODEL_VERSION, expectedHomeMargin, validProbability, type PredictionInput } from './nfl-predictions'
import { computeNflPlayoffStandings, type TiebreakResult, type TiebreakTeam } from './nfl-tiebreakers'

/** Version 2: ratings model, simulated scores, sampled team strength, full tiebreak procedure. */
export const PLAYOFF_ODDS_VERSION = 2
export const PLAYOFF_SIMULATIONS = 25_000
/** Game-to-game noise of the final margin, in points. Matches scripts/update_nfl_ratings.py. */
export const PLAYOFF_MARGIN_SD = 13.5
const PLAYOFF_TEAMS_PER_CONFERENCE = 7
const OVERTIME_TIE_RATE = 0.1

export interface PlayoffGame {
  id: string
  date: string
  homeId: string
  awayId: string
  completed: boolean
  homeScore: number | null
  awayScore: number | null
  homeWinProbability: number | null
  /** Expected home scoring margin in points; null for a completed game. */
  expectedHomeMargin: number | null
  input: PredictionInput | null
}

export interface NflPlayoffOdds {
  teamId: string
  projectedWins: number
  projectedLosses: number
  playoffPct: number
  divisionPct: number
  oneSeedPct: number
}

export interface PlayoffOddsSnapshot {
  version: typeof PLAYOFF_ODDS_VERSION
  season: number
  generatedAt: string
  inputHash: string
  modelVersion: string
  ratingsGeneratedAt: string
  ratingsWeek: number
  simulations: number
  seed: number
  teams: Pick<NflTeam, 'id' | 'abbreviation' | 'conference' | 'division' | 'wins' | 'losses' | 'ties'>[]
  games: PlayoffGame[]
  odds: NflPlayoffOdds[]
}

export function playoffGame(game: NflGame, probability: number | null, input: PredictionInput | null): PlayoffGame {
  return {
    id: game.id, date: game.date, homeId: game.homeId, awayId: game.awayId,
    completed: game.completed,
    homeScore: game.completed && game.homeScore !== null ? Number(game.homeScore) : null,
    awayScore: game.completed && game.awayScore !== null ? Number(game.awayScore) : null,
    homeWinProbability: game.completed ? null : probability,
    expectedHomeMargin: game.completed || !input ? null : expectedHomeMargin(input),
    input: game.completed ? null : input,
  }
}

/** A partial or stale slate must never produce plausible-looking league odds. */
export function validatePlayoffSlate(
  teams: readonly Pick<NflTeam, 'id' | 'conference' | 'division' | 'wins' | 'losses' | 'ties'>[],
  games: readonly PlayoffGame[], now = new Date(), requireInputs = true,
): void {
  if (teams.length !== 32 || games.length !== 272 || new Set(teams.map(team => team.id)).size !== 32
    || new Set(games.map(game => game.id)).size !== games.length) throw new Error('NFL season schedule is incomplete')
  const byId = new Map(teams.map(team => [team.id, team]))
  const appearances = new Map(teams.map(team => [team.id, 0]))
  const divisions = new Map<string, number>()
  for (const team of teams) {
    if (!['AFC', 'NFC'].includes(team.conference) || !team.division?.startsWith(`${team.conference} `)) throw new Error('NFL team conference or division is unavailable')
    divisions.set(team.division, (divisions.get(team.division) ?? 0) + 1)
  }
  if (divisions.size !== 8 || [...divisions.values()].some(count => count !== 4)) throw new Error('NFL divisions are incomplete')
  const completed = new Map(teams.map(team => [team.id, { wins: 0, losses: 0, ties: 0 }]))
  for (const game of games) {
    if (!byId.has(game.homeId) || !byId.has(game.awayId) || game.homeId === game.awayId || !Number.isFinite(Date.parse(game.date))) throw new Error(`Invalid NFL game ${game.id}`)
    appearances.set(game.homeId, appearances.get(game.homeId)! + 1)
    appearances.set(game.awayId, appearances.get(game.awayId)! + 1)
    if (game.completed) {
      if (!Number.isInteger(game.homeScore) || !Number.isInteger(game.awayScore) || game.homeScore! < 0 || game.awayScore! < 0) throw new Error(`Final score unavailable for ${game.id}`)
      const home = completed.get(game.homeId)!, away = completed.get(game.awayId)!
      if (game.homeScore! > game.awayScore!) { home.wins++; away.losses++ }
      else if (game.homeScore! < game.awayScore!) { away.wins++; home.losses++ }
      else { home.ties++; away.ties++ }
    } else if (Date.parse(game.date) <= now.getTime() || !validProbability(game.homeWinProbability)
      || typeof game.expectedHomeMargin !== 'number' || !Number.isFinite(game.expectedHomeMargin)
      || (requireInputs && (!game.input || game.input.gameId !== game.id || game.input.home.id !== game.homeId || game.input.away.id !== game.awayId))) {
      throw new Error(`Pregame probability or input unavailable for ${game.id}`)
    }
  }
  if ([...appearances.values()].some(count => count !== 17)) throw new Error('NFL schedule does not give every team 17 games')
  for (const team of teams) {
    const actual = completed.get(team.id)!
    if (actual.wins !== team.wins || actual.losses !== team.losses || actual.ties !== team.ties) throw new Error(`Standings and completed games disagree for ${team.id}`)
  }
}

/** Mulberry32: identical input, seed and simulation version give identical odds. */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6D2B79F5) >>> 0
    let value = Math.imul(state ^ (state >>> 15), 1 | state)
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

/** `ratingSd` is the uncertainty of the team's power rating in points; absent means its strength is taken as known. */
export type SimTeam = TiebreakTeam & { ratingSd?: number | null }

/**
 * Plays the rest of the season many times.
 *
 * Each run first draws every team's true strength around its rating (one draw per
 * team per run, so a team that is better than rated is better in all its remaining
 * games). Each unplayed game then gets a home margin drawn around its expected
 * margin, and a final score. Seeds come from the full NFL tiebreak procedure in
 * lib/nfl-tiebreakers.ts, the same code that seeds the standings page.
 */
export function simulatePlayoffOdds(
  teams: readonly SimTeam[], games: readonly PlayoffGame[], iterations = PLAYOFF_SIMULATIONS, seed = 1,
  marginSd = PLAYOFF_MARGIN_SD,
): NflPlayoffOdds[] {
  if (teams.length !== 32 || games.length !== 272) throw new Error('Incomplete simulation input')
  return simulateSeason(teams, games, iterations, seed, marginSd)
}

/** The simulation itself, without the current-format checks, so past seasons can be backtested. */
export function simulateSeason(
  teams: readonly SimTeam[], games: readonly Pick<PlayoffGame, 'homeId' | 'awayId' | 'completed' | 'homeScore' | 'awayScore' | 'expectedHomeMargin'>[],
  iterations: number, seed: number, marginSd = PLAYOFF_MARGIN_SD, playoffTeams = PLAYOFF_TEAMS_PER_CONFERENCE,
): NflPlayoffOdds[] {
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > 100_000) throw new Error('Invalid simulation count')
  const index = new Map(teams.map((team, i) => [team.id, i]))
  if (index.size !== teams.length || !(marginSd > 0)) throw new Error('Incomplete simulation input')
  const completed: TiebreakResult[] = [], open: { homeId: string; awayId: string; home: number; away: number; margin: number }[] = []
  for (const game of games) {
    const home = index.get(game.homeId), away = index.get(game.awayId)
    if (home === undefined || away === undefined) throw new Error('Invalid simulation game')
    if (game.completed) completed.push({ homeId: game.homeId, awayId: game.awayId, homeScore: game.homeScore!, awayScore: game.awayScore! })
    else if (typeof game.expectedHomeMargin !== 'number' || !Number.isFinite(game.expectedHomeMargin)) throw new Error('Invalid simulation game')
    else open.push({ homeId: game.homeId, awayId: game.awayId, home, away, margin: game.expectedHomeMargin })
  }
  const random = seededRandom(seed)
  // Box-Muller: one standard normal from two uniform draws of the seeded stream.
  const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random())
  const sd = teams.map(team => Number.isFinite(team.ratingSd) && team.ratingSd! > 0 ? team.ratingSd! : 0)
  const strength = new Float64Array(teams.length)
  const totals = teams.map(team => ({ teamId: team.id, wins: 0, losses: 0, playoff: 0, division: 0, oneSeed: 0 }))

  for (let run = 0; run < iterations; run++) {
    for (let i = 0; i < teams.length; i++) strength[i] = sd[i] ? sd[i] * normal() : 0
    const results = completed.slice()
    for (const game of open) {
      const exact = game.margin + strength[game.home] - strength[game.away] + marginSd * normal()
      let margin = Math.round(exact)
      // A level game goes to overtime: about one in ten stays tied, the rest end by a field goal.
      if (margin === 0 && random() >= OVERTIME_TIE_RATE) margin = exact >= 0 ? 3 : -3
      // Total points only feed the points-based tiebreak steps.
      const total = Math.max(Math.abs(margin), Math.round(45 + 10 * normal()))
      const homeScore = Math.round((total + margin) / 2)
      results.push({ homeId: game.homeId, awayId: game.awayId, homeScore, awayScore: homeScore - margin })
    }
    const standings = computeNflPlayoffStandings(teams, results)
    for (const conference of ['AFC', 'NFC'] as const) for (const row of standings[conference]) {
      const total = totals[index.get(row.teamId)!]
      total.wins += row.wins; total.losses += row.losses
      if (row.seed <= playoffTeams) total.playoff++
      if (row.divisionRank === 1) total.division++
      if (row.seed === 1) total.oneSeed++
    }
  }
  return totals.map(row => ({
    teamId: row.teamId,
    projectedWins: row.wins / iterations, projectedLosses: row.losses / iterations,
    playoffPct: 100 * row.playoff / iterations, divisionPct: 100 * row.division / iterations,
    oneSeedPct: 100 * row.oneSeed / iterations,
  }))
}

export function parsePlayoffOddsSnapshot(value: unknown): PlayoffOddsSnapshot | null {
  if (!value || typeof value !== 'object') return null
  const row = value as Partial<PlayoffOddsSnapshot>
  if (row.version !== PLAYOFF_ODDS_VERSION || !Number.isInteger(row.season)
    || typeof row.inputHash !== 'string' || !row.inputHash
    || row.modelVersion !== NFL_PREDICTION_MODEL_VERSION
    || !Number.isFinite(Date.parse(row.generatedAt ?? ''))
    || !Number.isFinite(Date.parse(row.ratingsGeneratedAt ?? '')) || !Number.isInteger(row.ratingsWeek)
    || !Number.isInteger(row.simulations) || !Number.isInteger(row.seed)
    || !Array.isArray(row.teams) || row.teams.length !== 32
    || !Array.isArray(row.games) || row.games.length !== 272
    || !Array.isArray(row.odds) || row.odds.length !== 32
    || new Set(row.odds.map(item => item.teamId)).size !== 32
    || row.odds.some(item => !row.teams!.some(team => team.id === item.teamId)
      || !Number.isFinite(item.projectedWins) || !Number.isFinite(item.projectedLosses)
      || [item.playoffPct, item.divisionPct, item.oneSeedPct].some(pct => !Number.isFinite(pct) || pct < 0 || pct > 100))) return null
  return row as PlayoffOddsSnapshot
}
