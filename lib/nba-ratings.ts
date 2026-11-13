/**
 * KenPom-style NBA team ratings: possession-based efficiency, opponent- and
 * venue-adjusted by a multiplicative iteration. Pure functions, no I/O.
 * Methodology and constants: docs/nba.md.
 */

/** Share of free-throw attempts that end a possession (NBA convention; KenPom uses 0.475 for college). */
export const NBA_FT_POSSESSION_WEIGHT = 0.44
/** Multiplicative home edge on efficiency (~1% each side ≈ 2–2.5 pts/game at ~115 pts/100). Not applied on neutral courts. */
export const NBA_HOME_ADVANTAGE = 0.010
/** Pythagorean exponent for expected win% from points; used only for Luck. */
export const NBA_PYTHAGOREAN_EXPONENT = 14
/** SD (points) of actual margin around projected margin; converts a projected margin to a win probability. */
export const NBA_MARGIN_SD = 12
/**
 * Projections regress each rating toward the league average with weight games / (games + this).
 * Ratings have no preseason prior, so early ones overstate gaps between teams. The value is the
 * ratio of single-game margin variance (~12²) to the variance of true team strength (~4.5²).
 * The published ratings are not regressed.
 */
export const NBA_PROJECTION_PRIOR_GAMES = 7
/** Iteration stops when no rating moves more than this between passes. */
export const NBA_RATING_TOLERANCE = 1e-9
export const NBA_MAX_ITERATIONS = 500

export interface NbaTeamBox { id: string; pts: number; fgm: number; fga: number; fg3m: number; fg3a: number; ftm: number; fta: number; oreb: number; dreb: number; tov: number }
export interface NbaGame { id: string; date: string; neutral: boolean; periods: number; home: NbaTeamBox; away: NbaTeamBox }
export interface NbaFourFactors { efg: number | null; tov: number | null; orb: number | null; ftRate: number | null; threeRate: number | null }
export interface NbaTeamRating {
  id: string; games: number; wins: number; losses: number; pointsFor: number; pointsAgainst: number
  adjEM: number | null; adjO: number | null; adjD: number | null; adjT: number | null
  rawO: number | null; rawD: number | null; rawT: number | null
  luck: number | null; sos: number | null; oppO: number | null; oppD: number | null
  offense: NbaFourFactors; defense: NbaFourFactors
}
export interface NbaRatings {
  leagueOffense: number | null
  leagueTempo: number | null
  games: number
  teams: Map<string, NbaTeamRating>
  /** Passes the adjustment loop ran (0 when there is nothing to rate). */
  iterations: number
  /** False only if the loop hit NBA_MAX_ITERATIONS before the tolerance. */
  converged: boolean
}

/** One team's possession estimate from its own box. */
export function teamPossessions(box: NbaTeamBox): number {
  return box.fga - box.oreb + box.tov + NBA_FT_POSSESSION_WEIGHT * box.fta
}

/** Both teams get the same count: the mean of the two estimates cancels most of each side's noise. */
export function gamePossessions(game: NbaGame): number {
  return (teamPossessions(game.home) + teamPossessions(game.away)) / 2
}

export function gameMinutes(game: NbaGame): number {
  return 48 + 5 * (game.periods - 4)
}

/** Possessions per 48 minutes, so overtime does not inflate pace. */
export function gameTempo(game: NbaGame): number {
  return gamePossessions(game) * 48 / gameMinutes(game)
}

/** Games we can measure; anything else would divide by zero. */
function isValidGame(game: NbaGame): boolean {
  const poss = gamePossessions(game)
  return Number.isFinite(poss) && poss > 0 && gameMinutes(game) > 0 && game.home.id !== game.away.id
}

function ratio(numerator: number, denominator: number): number | null {
  return denominator > 0 && Number.isFinite(numerator) ? numerator / denominator : null
}

const mean = (values: readonly number[]) => values.reduce((sum, v) => sum + v, 0) / values.length

/** Home factor for the offense of the team whose venue is given. */
function venueFactor(game: NbaGame, isHome: boolean): number {
  if (game.neutral) return 1
  return isHome ? 1 + NBA_HOME_ADVANTAGE : 1 - NBA_HOME_ADVANTAGE
}

interface Appearance { game: NbaGame; own: NbaTeamBox; opp: NbaTeamBox; oppId: string; isHome: boolean; poss: number; tempo: number }

function appearances(games: readonly NbaGame[]): Map<string, Appearance[]> {
  const byTeam = new Map<string, Appearance[]>()
  for (const game of games) {
    const poss = gamePossessions(game)
    const tempo = gameTempo(game)
    for (const isHome of [true, false]) {
      const own = isHome ? game.home : game.away
      const opp = isHome ? game.away : game.home
      const list = byTeam.get(own.id) ?? []
      list.push({ game, own, opp, oppId: opp.id, isHome, poss, tempo })
      byTeam.set(own.id, list)
    }
  }
  return byTeam
}

function fourFactors(boxes: readonly NbaTeamBox[], opponents: readonly NbaTeamBox[]): NbaFourFactors {
  const sum = (list: readonly NbaTeamBox[], f: (b: NbaTeamBox) => number) => list.reduce((s, b) => s + f(b), 0)
  const fga = sum(boxes, b => b.fga)
  const oreb = sum(boxes, b => b.oreb)
  return {
    efg: ratio(sum(boxes, b => b.fgm + 0.5 * b.fg3m), fga),
    tov: ratio(sum(boxes, b => b.tov), sum(boxes, teamPossessions)),
    orb: ratio(oreb, oreb + sum(opponents, b => b.dreb)),
    ftRate: ratio(sum(boxes, b => b.fta), fga),
    threeRate: ratio(sum(boxes, b => b.fg3a), fga),
  }
}

const NULL_FACTORS: NbaFourFactors = { efg: null, tov: null, orb: null, ftRate: null, threeRate: null }

function emptyRating(id: string): NbaTeamRating {
  return {
    id, games: 0, wins: 0, losses: 0, pointsFor: 0, pointsAgainst: 0,
    adjEM: null, adjO: null, adjD: null, adjT: null, rawO: null, rawD: null, rawT: null,
    luck: null, sos: null, oppO: null, oppD: null, offense: { ...NULL_FACTORS }, defense: { ...NULL_FACTORS },
  }
}

/** Divides by an opponent rating, treating a degenerate (≤0) rating as league average so nothing blows up. */
function scale(league: number, opponentRating: number): number {
  return opponentRating > 0 && Number.isFinite(opponentRating) ? league / opponentRating : 1
}

/**
 * Season ratings. Games are equally weighted (no recency weights, preseason
 * prior or margin cap). `teamIds` adds null rows for teams without games.
 */
export function computeNbaRatings(games: readonly NbaGame[], teamIds: readonly string[] = []): NbaRatings {
  // Fixed game order so floating-point sums, and therefore results, are identical however the input is ordered.
  const valid = games.filter(isValidGame).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const byTeam = appearances(valid)
  const ids = [...new Set([...teamIds, ...byTeam.keys()])].sort()
  const teams = new Map(ids.map(id => [id, emptyRating(id)]))
  if (valid.length === 0) return { leagueOffense: null, leagueTempo: null, games: 0, teams, iterations: 0, converged: true }

  const totalPoints = valid.reduce((s, g) => s + g.home.pts + g.away.pts, 0)
  const totalPoss = valid.reduce((s, g) => s + 2 * gamePossessions(g), 0)
  const leagueO = 100 * totalPoints / totalPoss
  const leagueT = mean(valid.map(gameTempo))

  // Sorted ids + per-team means make the result independent of game order.
  const rated = ids.filter(id => byTeam.has(id))
  const adjO = new Map<string, number>()
  const adjD = new Map<string, number>()
  const adjT = new Map<string, number>()
  for (const id of rated) {
    const apps = byTeam.get(id)!
    const poss = apps.reduce((s, a) => s + a.poss, 0)
    adjO.set(id, 100 * apps.reduce((s, a) => s + a.own.pts, 0) / poss)
    adjD.set(id, 100 * apps.reduce((s, a) => s + a.opp.pts, 0) / poss)
    adjT.set(id, mean(apps.map(a => a.tempo)))
  }
  const raw = { o: new Map(adjO), d: new Map(adjD), t: new Map(adjT) }

  // Simultaneous updates alone oscillate forever (period 2) on the overall
  // level of O/D and of tempo; moving halfway to each new value removes that
  // mode without changing the fixed point. See docs/nba.md.
  let iterations = 0
  let converged = false
  while (iterations < NBA_MAX_ITERATIONS) {
    iterations++
    const nextO = new Map<string, number>()
    const nextD = new Map<string, number>()
    const nextT = new Map<string, number>()
    for (const id of rated) {
      const apps = byTeam.get(id)!
      const o = mean(apps.map(a => 100 * a.own.pts / a.poss * scale(leagueO, adjD.get(a.oppId)!) / venueFactor(a.game, a.isHome)))
      const d = mean(apps.map(a => 100 * a.opp.pts / a.poss * scale(leagueO, adjO.get(a.oppId)!) / venueFactor(a.game, !a.isHome)))
      const t = mean(apps.map(a => a.tempo * scale(leagueT, adjT.get(a.oppId)!)))
      nextO.set(id, (adjO.get(id)! + o) / 2)
      nextD.set(id, (adjD.get(id)! + d) / 2)
      nextT.set(id, (adjT.get(id)! + t) / 2)
    }
    // O×c with D÷c leaves every prediction unchanged, so the system does not
    // pin the O/D split. Fix it so mean AdjO = mean AdjD (league AdjEM = 0).
    const c = Math.sqrt(mean(rated.map(id => nextD.get(id)!)) / mean(rated.map(id => nextO.get(id)!)))
    let change = 0
    for (const id of rated) {
      const o = nextO.get(id)! * c
      const d = nextD.get(id)! / c
      const t = nextT.get(id)!
      change = Math.max(change, Math.abs(o - adjO.get(id)!), Math.abs(d - adjD.get(id)!), Math.abs(t - adjT.get(id)!))
      adjO.set(id, o)
      adjD.set(id, d)
      adjT.set(id, t)
    }
    if (!(change >= NBA_RATING_TOLERANCE)) { converged = change < NBA_RATING_TOLERANCE; break }
  }

  for (const id of rated) {
    const apps = byTeam.get(id)!
    const pointsFor = apps.reduce((s, a) => s + a.own.pts, 0)
    const pointsAgainst = apps.reduce((s, a) => s + a.opp.pts, 0)
    const wins = apps.filter(a => a.own.pts > a.opp.pts).length
    const pyth = pointsFor + pointsAgainst > 0
      ? 1 / (1 + (pointsAgainst / pointsFor) ** NBA_PYTHAGOREAN_EXPONENT)
      : null
    const o = adjO.get(id)!
    const d = adjD.get(id)!
    teams.set(id, {
      id, games: apps.length, wins, losses: apps.length - wins, pointsFor, pointsAgainst,
      adjEM: o - d, adjO: o, adjD: d, adjT: adjT.get(id)!,
      rawO: raw.o.get(id)!, rawD: raw.d.get(id)!, rawT: raw.t.get(id)!,
      luck: pyth === null || !Number.isFinite(pyth) ? null : wins / apps.length - pyth,
      sos: mean(apps.map(a => adjO.get(a.oppId)! - adjD.get(a.oppId)!)),
      oppO: mean(apps.map(a => adjO.get(a.oppId)!)),
      oppD: mean(apps.map(a => adjD.get(a.oppId)!)),
      offense: fourFactors(apps.map(a => a.own), apps.map(a => a.opp)),
      defense: fourFactors(apps.map(a => a.opp), apps.map(a => a.own)),
    })
  }
  return { leagueOffense: leagueO, leagueTempo: leagueT, games: valid.length, teams, iterations, converged }
}

export interface NbaGameLogRow { gameId: string; date: string; opponentId: string; home: boolean; neutral: boolean; win: boolean; points: number; opponentPoints: number; overtimes: number; possessions: number; tempo: number; offense: number; defense: number }

/** A team's games in date order (ties broken by game id), with per-game pace and efficiency. */
export function nbaGameLog(games: readonly NbaGame[], teamId: string): NbaGameLogRow[] {
  return games
    .filter(g => isValidGame(g) && (g.home.id === teamId || g.away.id === teamId))
    .map(game => {
      const home = game.home.id === teamId
      const own = home ? game.home : game.away
      const opp = home ? game.away : game.home
      const possessions = gamePossessions(game)
      return {
        gameId: game.id, date: game.date, opponentId: opp.id, home, neutral: game.neutral,
        win: own.pts > opp.pts, points: own.pts, opponentPoints: opp.pts, overtimes: Math.max(0, game.periods - 4),
        possessions, tempo: gameTempo(game), offense: 100 * own.pts / possessions, defense: 100 * opp.pts / possessions,
      }
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.gameId.localeCompare(b.gameId))
}

/** erf by Abramowitz & Stegun 7.1.26 (|error| < 1.5e-7); odd by construction so Φ(x) + Φ(−x) = 1. */
function erf(x: number): number {
  if (x === 0) return 0
  const sign = x < 0 ? -1 : 1
  const z = Math.abs(x)
  const t = 1 / (1 + 0.3275911 * z)
  const poly = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))))
  return sign * (1 - poly * Math.exp(-z * z))
}

/** Standard normal CDF. */
export function normalCdf(x: number): number {
  return 0.5 * (1 + erf(x / Math.SQRT2))
}

export interface NbaProjection { homeScore: number; awayScore: number; tempo: number; homeWinProb: number }

/** FanMatch-style projection; null when either team (or the league) has no rating. */
export function projectNbaGame(ratings: NbaRatings, homeId: string, awayId: string, neutral = false, priorGames = NBA_PROJECTION_PRIOR_GAMES): NbaProjection | null {
  const home = ratings.teams.get(homeId)
  const away = ratings.teams.get(awayId)
  const leagueO = ratings.leagueOffense
  const leagueT = ratings.leagueTempo
  if (!home || !away || leagueO === null || leagueT === null) return null
  if (home.adjO === null || home.adjD === null || home.adjT === null || away.adjO === null || away.adjD === null || away.adjT === null) return null
  const regress = (value: number, league: number, games: number) => league + (value - league) * games / (games + priorGames)
  const homeO = regress(home.adjO, leagueO, home.games), homeD = regress(home.adjD, leagueO, home.games)
  const awayO = regress(away.adjO, leagueO, away.games), awayD = regress(away.adjD, leagueO, away.games)
  const hca = neutral ? 0 : NBA_HOME_ADVANTAGE
  const tempo = regress(home.adjT, leagueT, home.games) * regress(away.adjT, leagueT, away.games) / leagueT
  const homeScore = homeO * awayD / leagueO * (1 + hca) * tempo / 100
  const awayScore = awayO * homeD / leagueO * (1 - hca) * tempo / 100
  return { homeScore, awayScore, tempo, homeWinProb: normalCdf((homeScore - awayScore) / NBA_MARGIN_SD) }
}
