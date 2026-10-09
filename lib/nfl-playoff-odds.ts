import type { NflGame, NflTeam } from './nfl-api'
import { NFL_PREDICTION_MODEL_VERSION, validProbability, type PredictionInput } from './nfl-predictions'

export const PLAYOFF_ODDS_VERSION = 1
export const PLAYOFF_SIMULATIONS = 25_000

export interface PlayoffGame {
  id: string
  date: string
  homeId: string
  awayId: string
  completed: boolean
  homeScore: number | null
  awayScore: number | null
  homeWinProbability: number | null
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
  epaSnapshotVersion: number
  epaThroughWeek: number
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

type SimTeam = Pick<NflTeam, 'id' | 'conference' | 'division'> & { net?: number | null }

export function simulatePlayoffOdds(
  teams: readonly SimTeam[], games: readonly PlayoffGame[], iterations = PLAYOFF_SIMULATIONS, seed = 1,
): NflPlayoffOdds[] {
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > 100_000) throw new Error('Invalid simulation count')
  const index = new Map(teams.map((team, i) => [team.id, i]))
  if (teams.length !== 32 || index.size !== 32 || games.length !== 272) throw new Error('Incomplete simulation input')
  const home = games.map(game => index.get(game.homeId) ?? -1)
  const away = games.map(game => index.get(game.awayId) ?? -1)
  if (home.includes(-1) || away.includes(-1) || games.some(game => !game.completed && !validProbability(game.homeWinProbability))) throw new Error('Invalid simulation game')
  const teamGames = teams.map(() => [] as number[])
  games.forEach((_, i) => { teamGames[home[i]].push(i); teamGames[away[i]].push(i) })
  const random = seededRandom(seed)
  const outcomes = new Int8Array(games.length)
  const wins = new Int16Array(teams.length), losses = new Int16Array(teams.length), ties = new Int16Array(teams.length)
  const totals = teams.map(team => ({ teamId: team.id, wins: 0, losses: 0, playoff: 0, division: 0, oneSeed: 0 }))

  const opponent = (team: number, game: number) => home[game] === team ? away[game] : home[game]
  const result = (team: number, game: number) => home[game] === team ? outcomes[game] : -outcomes[game]
  const pct = (w: number, t: number, played: number) => played ? (w + t / 2) / played : null
  const record = (team: number, include: (opponent: number) => boolean): number | null => {
    let w = 0, t = 0, played = 0
    for (const game of teamGames[team]) {
      if (!include(opponent(team, game))) continue
      played++
      if (result(team, game) > 0) w++
      else if (result(team, game) === 0) t++
    }
    return pct(w, t, played)
  }
  const commonOpponents = (group: number[]): Set<number> => {
    const sets = group.map(team => new Set(teamGames[team].map(game => opponent(team, game))))
    return new Set([...sets[0]].filter(other => sets.every(set => set.has(other))))
  }
  const strength = (team: number, victoriesOnly: boolean): number => {
    let w = 0, t = 0, played = 0
    for (const game of teamGames[team]) {
      if (victoriesOnly && result(team, game) !== 1) continue
      const other = opponent(team, game)
      w += wins[other]; t += ties[other]; played += 17
    }
    return pct(w, t, played) ?? 0
  }
  const bestBy = (group: number[], score: (team: number) => number | null): number[] => {
    const values = group.map(score)
    if (values.some(value => value === null)) return group
    const best = Math.max(...values as number[])
    return group.filter((_, i) => values[i] === best)
  }
  const common = (group: number[], minGames: number): number[] => {
    const opponents = commonOpponents(group)
    if (group.some(team => teamGames[team].filter(game => opponents.has(opponent(team, game))).length < minGames)) return group
    return bestBy(group, team => record(team, other => opponents.has(other)))
  }
  const headToHeadSweep = (group: number[]): number[] => {
    if (group.length === 2) return bestBy(group, team => record(team, other => group.includes(other)))
    const swept = group.filter(team => group.every(other => {
      if (other === team) return true
      const meetings = teamGames[team].filter(game => opponent(team, game) === other)
      return meetings.length > 0 && meetings.every(game => result(team, game) === 1)
    }))
    if (swept.length === 1) return swept
    const sweptAgainst = group.filter(team => group.every(other => {
      if (other === team) return true
      const meetings = teamGames[team].filter(game => opponent(team, game) === other)
      return meetings.length > 0 && meetings.every(game => result(team, game) === -1)
    }))
    return sweptAgainst.length === 1 ? group.filter(team => team !== sweptAgainst[0]) : group
  }
  const pick = (candidates: number[], mode: 'division' | 'wild'): number => {
    let group = bestBy(candidates, team => pct(wins[team], ties[team], 17))
    for (let pass = 0; pass < 32 && group.length > 1; pass++) {
      if (mode === 'wild') {
        const reduced = [...new Set(group.map(team => teams[team].division))].map(division => {
          const members = group.filter(team => teams[team].division === division)
          return members.length === 1 ? members[0] : pick(members, 'division')
        })
        if (reduced.length < group.length) { group = reduced; if (group.length === 1) break }
      }
      const criteria: ((members: number[]) => number[])[] = mode === 'division' ? [
        members => bestBy(members, team => record(team, other => members.includes(other))),
        members => bestBy(members, team => record(team, other => teams[other].division === teams[team].division)),
        members => common(members, 1),
        members => bestBy(members, team => record(team, other => teams[other].conference === teams[team].conference)),
      ] : [
        headToHeadSweep,
        members => bestBy(members, team => record(team, other => teams[other].conference === teams[team].conference)),
        members => common(members, 4),
      ]
      criteria.push(
        members => bestBy(members, team => strength(team, true)),
        members => bestBy(members, team => strength(team, false)),
      )
      let narrowed = false
      for (const criterion of criteria) {
        const next = criterion(group)
        if (next.length < group.length) { group = next; narrowed = true; break }
      }
      if (!narrowed) break
    }
    // Simulated games have no points, touchdowns or coin toss. EPA is the named fallback, then stable team ID.
    return group.sort((a, b) => (teams[b].net ?? -Infinity) - (teams[a].net ?? -Infinity) || teams[a].id.localeCompare(teams[b].id))[0]
  }

  for (let run = 0; run < iterations; run++) {
    wins.fill(0); losses.fill(0); ties.fill(0)
    for (let game = 0; game < games.length; game++) {
      const row = games[game]
      const outcome = row.completed ? Math.sign(row.homeScore! - row.awayScore!) : (random() < row.homeWinProbability! ? 1 : -1)
      outcomes[game] = outcome
      if (outcome > 0) { wins[home[game]]++; losses[away[game]]++ }
      else if (outcome < 0) { wins[away[game]]++; losses[home[game]]++ }
      else { ties[home[game]]++; ties[away[game]]++ }
    }
    teams.forEach((_, i) => { totals[i].wins += wins[i]; totals[i].losses += losses[i] })
    for (const conference of ['AFC', 'NFC']) {
      const members = teams.map((team, i) => team.conference === conference ? i : -1).filter(i => i >= 0)
      const divisions = [...new Set(members.map(i => teams[i].division))]
      const leaders = divisions.map(division => pick(members.filter(i => teams[i].division === division), 'division'))
      leaders.forEach(i => { totals[i].division++; totals[i].playoff++ })
      totals[pick(leaders, 'wild')].oneSeed++
      const remaining = members.filter(i => !leaders.includes(i))
      for (let slot = 0; slot < 3; slot++) {
        const selected = pick(remaining, 'wild')
        totals[selected].playoff++
        remaining.splice(remaining.indexOf(selected), 1)
      }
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
