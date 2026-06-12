import type { TeamBattingStats, TeamPitchingStats, TeamMetrics, ScheduleGame } from './types'
import {
  LINEAR_WEIGHTS,
  PARK_FACTORS,
  FIP_CONSTANT,
  REPLACEMENT_FIP,
  RUNS_PER_WIN,
  BATTING_REPLACEMENT_RUNS_PER_600_PA,
  PYTHAGOREAN_EXPONENT,
  WIN_PROB_LOGISTIC_K,
  HOME_FIELD_ADVANTAGE_RUNS_PER_GAME,
  SEASON_SIM_COUNT,
} from './constants'

// Convert park factor integer (100 = neutral) to decimal multiplier
export function calculateParkFactor(abbreviation: string): number {
  const pf = PARK_FACTORS[abbreviation]
  if (!pf) return 1.0
  return pf / 100
}

// A team plays roughly half its games at home, so the season-long park effect on
// its run totals is the average of its home park and a neutral road environment.
// e.g. Coors raw 1.15 → effective 1.075; Petco raw 0.95 → effective 0.975.
export function effectiveParkFactor(abbreviation: string): number {
  return (1 + calculateParkFactor(abbreviation)) / 2
}

// Park-neutralize a team's runs scored/allowed per game by dividing both by the
// effective (half-weighted) park factor. A hitter's park inflates both sides, so
// both rates get the same correction.
export function calculateAdjustedRunRates(
  runsScoredPerGame: number,
  runsAllowedPerGame: number,
  abbreviation: string,
): { adjRS: number; adjRA: number } {
  const pf = effectiveParkFactor(abbreviation)
  return { adjRS: runsScoredPerGame / pf, adjRA: runsAllowedPerGame / pf }
}

// Adjusted Run Margin per game — the headline team-quality metric.
// "How many runs this team would outscore a league-average team by, per game,
// at a neutral park." The baseball analogue of KenPom's AdjEM.
export function calculateAdjRunMargin(adjRS: number, adjRA: number): number {
  return adjRS - adjRA
}

// Expected win% against a league-average team, from park-adjusted run rates
// (Pythagorean). Ranks teams identically to AdjRM/G but reads as a probability.
export function calculateWinPctVsAvg(
  adjRS: number,
  adjRA: number,
  exponent: number = PYTHAGOREAN_EXPONENT,
): number {
  const rs = Math.pow(Math.max(adjRS, 0), exponent)
  const ra = Math.pow(Math.max(adjRA, 0), exponent)
  if (rs + ra === 0) return 0.5
  return rs / (rs + ra)
}

// Matchup quality from both teams' season AdjRM/G: the average strength of the
// two teams minus half the gap between them — rewards two strong, evenly matched
// teams and penalizes mismatches. Shared by the games slate and rankings banner.
export function matchupQuality(homeNet: number, awayNet: number): number {
  return (homeNet + awayNet) / 2 - 0.5 * Math.abs(homeNet - awayNet)
}

// Recent-form run margin from a team's recent completed games, park-adjusted by
// each game's home park. Returns null if no completed games with scores.
// `games` should be recent ScheduleGame[] (any order) involving this team.
export function calculateRecentRunMargin(
  games: ScheduleGame[],
  teamId: number,
): { adjRS: number; adjRA: number; margin: number; gameCount: number } | null {
  let rsSum = 0
  let raSum = 0
  let n = 0
  for (const g of games) {
    if (g.homeScore === undefined || g.awayScore === undefined) continue
    const pf = effectiveParkFactor(g.homeTeamAbbreviation)
    const isHome = g.homeTeamId === teamId
    const forRuns = isHome ? g.homeScore : g.awayScore
    const againstRuns = isHome ? g.awayScore : g.homeScore
    rsSum += forRuns / pf
    raSum += againstRuns / pf
    n++
  }
  if (n === 0) return null
  const adjRS = rsSum / n
  const adjRA = raSum / n
  return { adjRS, adjRA, margin: adjRS - adjRA, gameCount: n }
}

// Blend a season run margin with a recent-form run margin. Falls back to the
// season value when there's no recent data. Default weight leans on the season.
export function blendRunMargin(
  seasonMargin: number,
  recentMargin: number | null,
  recentWeight = 0.3,
): number {
  if (recentMargin === null) return seasonMargin
  return recentWeight * recentMargin + (1 - recentWeight) * seasonMargin
}

// Injury adjustment to a team's current-state run margin (design doc §6).
// Each IL player's established production, spread across the team's games:
//   delta = − Σ ( seasonWAR ÷ teamGamesPlayed × RUNS_PER_WIN )
// WAR is already vs. replacement and a replacement fills the roster spot, so the
// full WAR is what's lost. A starting pitcher's WAR is accumulated across all team
// games, so dividing by team games naturally dilutes his share — no special-casing.
// Usually negative (injuries hurt); a negative-WAR player on the IL nudges it positive.
export function calculateInjuryDelta(
  injured: { war: number }[],
  teamGamesPlayed: number,
): number {
  if (teamGamesPlayed <= 0) return 0
  const totalWar = injured.reduce((sum, p) => sum + p.war, 0)
  if (totalWar === 0) return 0 // also avoids returning -0
  return -(totalWar / teamGamesPlayed) * RUNS_PER_WIN
}

// ── Season projection (Monte Carlo) ───────────────────────────────────────────

// One team's inputs to the season simulation.
export interface ProjectionTeam {
  teamId: number
  wins: number        // games already won (banked, from standings)
  losses: number      // games already lost (banked)
  quality: number     // run-margin rating driving win prob — season AdjRM/G,
                      // optionally blended with recent form
}

// One remaining (not-yet-played) game in the league schedule.
export interface RemainingGame {
  homeTeamId: number
  awayTeamId: number
}

// Single-game probability the home team wins, from each team's quality run margin.
// Same logistic-on-run-margin model the games/matchup pages use to predict a single
// game, so the season projection and the per-game predictions stay consistent.
export function gameWinProb(
  homeQuality: number,
  awayQuality: number,
  k: number = WIN_PROB_LOGISTIC_K,
  hfa: number = HOME_FIELD_ADVANTAGE_RUNS_PER_GAME,
): number {
  const edge = (homeQuality + hfa) - awayQuality
  return 1 / (1 + Math.exp(-k * edge))
}

// Deterministic seeded PRNG (mulberry32). Keeps the projection reproducible across
// renders and tests so the projected W–L doesn't jitter on every page revalidate.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return function () {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Monte Carlo end-of-season projection. Simulates every remaining game `sims` times,
// drawing a winner from each game's home win probability, and returns the mean
// projected final W–L per team. Banked W/L are respected (a played game stays won).
//
// Because every simulated game produces exactly one winner, the league's projected
// wins sum to (games already played) + (remaining games) = the true season total
// (2,430 for a full 30-team MLB season) in *every* simulation — so the means
// reconcile exactly, with no normalization step.
export function simulateSeason(
  teams: ProjectionTeam[],
  remainingGames: RemainingGame[],
  sims: number = SEASON_SIM_COUNT,
  seed: number = 0x5eed,
): Map<number, { projWins: number; projLosses: number }> {
  const rand = mulberry32(seed)
  const qualityById = new Map(teams.map(t => [t.teamId, t.quality]))

  // Each game's home win probability is constant across sims — compute once.
  const gameProbs = remainingGames.map(g =>
    gameWinProb(qualityById.get(g.homeTeamId) ?? 0, qualityById.get(g.awayTeamId) ?? 0),
  )

  // Remaining games per team, to convert projected wins into projected losses.
  const remainingCount = new Map<number, number>()
  for (const g of remainingGames) {
    remainingCount.set(g.homeTeamId, (remainingCount.get(g.homeTeamId) ?? 0) + 1)
    remainingCount.set(g.awayTeamId, (remainingCount.get(g.awayTeamId) ?? 0) + 1)
  }

  // Summed simulated wins across every simulation, per team.
  const winTotals = new Map<number, number>()
  for (const t of teams) winTotals.set(t.teamId, 0)

  for (let s = 0; s < sims; s++) {
    for (let i = 0; i < remainingGames.length; i++) {
      const g = remainingGames[i]
      const winnerId = rand() < gameProbs[i] ? g.homeTeamId : g.awayTeamId
      winTotals.set(winnerId, (winTotals.get(winnerId) ?? 0) + 1)
    }
  }

  const result = new Map<number, { projWins: number; projLosses: number }>()
  for (const t of teams) {
    const meanSimWins = (winTotals.get(t.teamId) ?? 0) / sims
    const projWins = t.wins + meanSimWins
    const totalGames = t.wins + t.losses + (remainingCount.get(t.teamId) ?? 0)
    const projLosses = totalGames - projWins
    result.set(t.teamId, {
      projWins: Math.round(projWins * 10) / 10,
      projLosses: Math.round(projLosses * 10) / 10,
    })
  }
  return result
}

// Postseason odds for one team out of the Monte Carlo, as percentages (0–100).
export interface PostseasonOdds {
  divPct: number      // % of sims winning the division
  playoffPct: number  // % of sims reaching the postseason (division title or wild card)
  byePct: number      // % of sims earning a first-round bye (top-2 division winners per league)
  projWins: number    // mean projected wins — matches simulateSeason exactly (same seed/stream)
  projLosses: number
}

// Monte Carlo postseason odds — a sibling of simulateSeason that retains per-sim
// outcomes so it can tally division titles, playoff berths (12-team format:
// 3 division winners + 3 wild cards per league), and byes (top-2 division
// winners per league). divisionByTeamId maps teamId -> division label (e.g.
// 'AL East'); the league is the label's first token. Ties (division, wild-card
// cut, bye seeding) are broken randomly per sim — standard for published odds.
//
// Game outcomes are drawn from the same seeded PRNG stream as simulateSeason
// (tiebreaks use a separate stream), so projWins/projLosses here are
// bit-identical to simulateSeason's and the rankings page Proj column.
export function simulatePostseasonOdds(
  teams: ProjectionTeam[],
  divisionByTeamId: Map<number, string>,
  remainingGames: RemainingGame[],
  sims: number = SEASON_SIM_COUNT,
  seed: number = 0x5eed,
): Map<number, PostseasonOdds> {
  const rand = mulberry32(seed)
  const tieRand = mulberry32((seed ^ 0x9e3779b9) >>> 0)

  const n = teams.length
  const idxById = new Map(teams.map((t, i) => [t.teamId, i]))
  const qualityById = new Map(teams.map(t => [t.teamId, t.quality]))

  const gameProbs = remainingGames.map(g =>
    gameWinProb(qualityById.get(g.homeTeamId) ?? 0, qualityById.get(g.awayTeamId) ?? 0),
  )

  const remainingCount = new Map<number, number>()
  for (const g of remainingGames) {
    remainingCount.set(g.homeTeamId, (remainingCount.get(g.homeTeamId) ?? 0) + 1)
    remainingCount.set(g.awayTeamId, (remainingCount.get(g.awayTeamId) ?? 0) + 1)
  }

  // Group team indices by division, divisions by league
  const divisionMembers = new Map<string, number[]>()
  for (const t of teams) {
    const div = divisionByTeamId.get(t.teamId)
    if (!div) continue
    if (!divisionMembers.has(div)) divisionMembers.set(div, [])
    divisionMembers.get(div)!.push(idxById.get(t.teamId)!)
  }
  const leagueDivisions = new Map<string, string[]>()
  for (const div of divisionMembers.keys()) {
    const league = div.split(' ')[0]
    if (!leagueDivisions.has(league)) leagueDivisions.set(league, [])
    leagueDivisions.get(league)!.push(div)
  }

  const simWinTotals = new Float64Array(n) // summed sim wins (excluding banked) across sims
  const divCount = new Float64Array(n)
  const playoffCount = new Float64Array(n)
  const byeCount = new Float64Array(n)
  const simWins = new Float64Array(n)
  const jitter = new Float64Array(n)

  for (let s = 0; s < sims; s++) {
    for (let i = 0; i < n; i++) simWins[i] = teams[i].wins
    for (let i = 0; i < remainingGames.length; i++) {
      const g = remainingGames[i]
      const wi = idxById.get(rand() < gameProbs[i] ? g.homeTeamId : g.awayTeamId)
      if (wi !== undefined) simWins[wi]++
    }
    // Fresh per-sim jitter so repeated ties split randomly across sims
    for (let i = 0; i < n; i++) jitter[i] = tieRand()

    for (const divs of leagueDivisions.values()) {
      const winners: number[] = []
      const inPlayoffs = new Set<number>()
      for (const div of divs) {
        const members = divisionMembers.get(div)!
        let best = members[0]
        for (const m of members) {
          if (simWins[m] > simWins[best] || (simWins[m] === simWins[best] && jitter[m] > jitter[best])) best = m
        }
        winners.push(best)
        divCount[best]++
        inPlayoffs.add(best)
      }
      winners.sort((a, b) => simWins[b] - simWins[a] || jitter[b] - jitter[a])
      for (let k = 0; k < Math.min(2, winners.length); k++) byeCount[winners[k]]++

      const rest: number[] = []
      for (const div of divs) {
        for (const m of divisionMembers.get(div)!) if (!inPlayoffs.has(m)) rest.push(m)
      }
      rest.sort((a, b) => simWins[b] - simWins[a] || jitter[b] - jitter[a])
      for (let k = 0; k < Math.min(3, rest.length); k++) inPlayoffs.add(rest[k])
      for (const m of inPlayoffs) playoffCount[m]++
    }

    for (let i = 0; i < n; i++) simWinTotals[i] += simWins[i] - teams[i].wins
  }

  const pct = (count: number) => Math.round((count / sims) * 1000) / 10
  const result = new Map<number, PostseasonOdds>()
  for (let i = 0; i < n; i++) {
    const t = teams[i]
    const meanSimWins = simWinTotals[i] / sims
    const projWins = t.wins + meanSimWins
    const totalGames = t.wins + t.losses + (remainingCount.get(t.teamId) ?? 0)
    const projLosses = totalGames - projWins
    result.set(t.teamId, {
      divPct: pct(divCount[i]),
      playoffPct: pct(playoffCount[i]),
      byePct: pct(byeCount[i]),
      projWins: Math.round(projWins * 10) / 10,
      projLosses: Math.round(projLosses * 10) / 10,
    })
  }
  return result
}

// Turn the (fractional, possibly short-of-162) projected win totals into clean
// integer records that each sum to a full `gamesPerTeam` season AND whose league
// wins sum to the exact league total (30 × 162 / 2 = 2,430). Largest-remainder
// apportionment: scale each team's win% out to a full season, floor it, then hand
// the leftover whole games to the teams with the largest fractional remainders.
// This naturally gives a winning team's leftover game to its win column and a
// losing team's to its loss column, while guaranteeing both totals reconcile.
export function finalizeProjectedRecords(
  proj: Map<number, { projWins: number; projLosses: number }>,
  gamesPerTeam = 162,
): Map<number, { wins: number; losses: number }> {
  const entries = [...proj.entries()]
  const targetLeagueWins = Math.round((entries.length * gamesPerTeam) / 2)

  const ideal = entries.map(([id, p]) => {
    const total = p.projWins + p.projLosses
    const winPct = total > 0 ? p.projWins / total : 0.5
    const idealWins = winPct * gamesPerTeam
    const floorWins = Math.floor(idealWins)
    return { id, floorWins, remainder: idealWins - floorWins }
  })

  const wins = new Map(ideal.map(t => [t.id, t.floorWins]))
  let leftover = targetLeagueWins - ideal.reduce((s, t) => s + t.floorWins, 0)
  const byRemainderDesc = [...ideal].sort((a, b) => b.remainder - a.remainder)

  // Hand each leftover win to the next-largest remainder; if we somehow floored
  // above target, pull wins from the smallest remainders instead.
  for (let i = 0; leftover > 0 && i < byRemainderDesc.length; i++, leftover--) {
    const id = byRemainderDesc[i].id
    wins.set(id, wins.get(id)! + 1)
  }
  for (let i = byRemainderDesc.length - 1; leftover < 0 && i >= 0; i--, leftover++) {
    const id = byRemainderDesc[i].id
    wins.set(id, wins.get(id)! - 1)
  }

  const result = new Map<number, { wins: number; losses: number }>()
  for (const [id, w] of wins) result.set(id, { wins: w, losses: gamesPerTeam - w })
  return result
}

// Calculate wOBA from counting stats
// wOBA = (wBB*BB + wHBP*HBP + w1B*1B + w2B*2B + w3B*3B + wHR*HR)
//        / (AB + non-IBB walks + SF + HBP)
export function calculateWoba(
  nonIbbWalks: number,
  hbp: number,
  singles: number,
  doubles: number,
  triples: number,
  homeRuns: number,
  atBats: number,
  nonIbbWalksForDenominator: number,
  sacFlies: number,
  hbpForDenominator: number,
): number {
  const { wBB, wHBP, w1B, w2B, w3B, wHR } = LINEAR_WEIGHTS
  const numerator =
    wBB * nonIbbWalks +
    wHBP * hbp +
    w1B * singles +
    w2B * doubles +
    w3B * triples +
    wHR * homeRuns
  const denominator = atBats + nonIbbWalksForDenominator + sacFlies + hbpForDenominator
  if (denominator === 0) return 0
  return numerator / denominator
}

// Runs above average from wOBA. Pure helper shared by team and per-player WAR.
// wRAA = ((wOBA - lgwOBA) / wOBAScale) * PA
export function calculateWraa(
  woba: number,
  plateAppearances: number,
  lgwOBA: number,
  wOBAScale: number,
): number {
  return ((woba - lgwOBA) / wOBAScale) * plateAppearances
}

// Calculate batting runs above replacement per game, park-adjusted.
// Uses FanGraphs fWAR methodology:
//   wRAA = ((wOBA - lgwOBA) / wOBAScale) * PA   [runs above average]
//   Add replacement-level runs to convert above-average → above-replacement
//   Park-adjust by dividing by park factor (hitter park inflates raw offense)
//   Convert to per-game WAR: / gamesPlayed / RUNS_PER_WIN
export function calculateBattingRunsPerGame(
  batting: TeamBattingStats,
  homeAbbreviation: string,
): number {
  const nonIbbWalks = batting.walks - batting.intentionalWalks
  const singles = batting.hits - batting.doubles - batting.triples - batting.homeRuns

  const woba = calculateWoba(
    nonIbbWalks,
    batting.hitByPitch,
    singles,
    batting.doubles,
    batting.triples,
    batting.homeRuns,
    batting.atBats,
    nonIbbWalks,
    batting.sacFlies,
    batting.hitByPitch,
  )

  const { lgwOBA, wOBAScale } = LINEAR_WEIGHTS
  const parkFactor = calculateParkFactor(homeAbbreviation)

  const wraa = calculateWraa(woba, batting.plateAppearances, lgwOBA, wOBAScale)
  const replacementRuns = (batting.plateAppearances / 600) * BATTING_REPLACEMENT_RUNS_PER_600_PA
  const parkAdjustedRAR = (wraa + replacementRuns) / parkFactor

  if (batting.gamesPlayed === 0) return 0
  return parkAdjustedRAR / batting.gamesPlayed / RUNS_PER_WIN
}

// Per-player offensive WAR — season total (not per-game).
// Matches FanGraphs convention so users read "oWAR: 2.3" as a full-season figure.
// Same core formula as the team function, but no /gamesPlayed division.
export function calculateOffensiveWarForPlayer(
  woba: number,
  plateAppearances: number,
  homeAbbreviation: string,
): number {
  const { lgwOBA, wOBAScale } = LINEAR_WEIGHTS
  const parkFactor = calculateParkFactor(homeAbbreviation)
  const wraa = calculateWraa(woba, plateAppearances, lgwOBA, wOBAScale)
  const replacementRuns = (plateAppearances / 600) * BATTING_REPLACEMENT_RUNS_PER_600_PA
  const parkAdjustedRAR = (wraa + replacementRuns) / parkFactor
  return parkAdjustedRAR / RUNS_PER_WIN
}

// Calculate team FIP for the season
// FIP = (13*HR + 3*(BB+HBP) - 2*K) / IP + FIP_CONSTANT
// FanGraphs fWAR pitching methodology
export function calculateTeamFip(pitching: TeamPitchingStats): number {
  const { inningsPitched: ip, homeRunsAllowed: hr, walksAllowed: bb,
          hitByPitchAllowed: hbp, strikeoutsRecorded: k } = pitching
  if (ip === 0) return REPLACEMENT_FIP
  return (13 * hr + 3 * (bb + hbp) - 2 * k) / ip + FIP_CONSTANT
}

// Calculate FIP-based pitching WAR per game, park-adjusted.
// FanGraphs fWAR pitching methodology:
//   WAR = ((REPLACEMENT_FIP - parkAdjFIP) / 9) * IP / RUNS_PER_WIN
//   Park-adjust: divide FIP by park factor (hitter's park inflates pitcher's FIP)
export function calculateFipWarPerGame(
  pitching: TeamPitchingStats,
  homeAbbreviation: string,
): number {
  const fip = calculateTeamFip(pitching)
  const parkFactor = calculateParkFactor(homeAbbreviation)
  const parkAdjustedFip = fip / parkFactor

  const warSeason = ((REPLACEMENT_FIP - parkAdjustedFip) / 9) * pitching.inningsPitched / RUNS_PER_WIN

  if (pitching.gamesPlayed === 0) return 0
  return warSeason / pitching.gamesPlayed
}

// Build a complete TeamMetrics object from batting + pitching stats
export function buildTeamMetrics(
  batting: TeamBattingStats,
  pitching: TeamPitchingStats,
  wins: number,
  losses: number,
  actualRunsAllowedPerGame: number,
): TeamMetrics {
  const g = batting.gamesPlayed
  const rs = batting.runsScoredPerGame * g
  const ra = actualRunsAllowedPerGame * g
  const rsExp = Math.pow(rs, PYTHAGOREAN_EXPONENT)
  const raExp = Math.pow(ra, PYTHAGOREAN_EXPONENT)
  const pythWins = g > 0 && (rsExp + raExp) > 0
    ? Math.round((rsExp / (rsExp + raExp)) * g * 10) / 10
    : 0

  // Headline metric: park-adjusted run margin per game + win% vs an average team
  const { adjRS, adjRA } = calculateAdjustedRunRates(
    batting.runsScoredPerGame,
    actualRunsAllowedPerGame,
    batting.abbreviation,
  )
  const adjRunMarginPerGame = Math.round(calculateAdjRunMargin(adjRS, adjRA) * 1000) / 1000
  const winPctVsAvg = Math.round(calculateWinPctVsAvg(adjRS, adjRA) * 1000) / 1000

  return {
    teamId: batting.teamId,
    teamName: batting.teamName,
    nickname: batting.nickname,
    abbreviation: batting.abbreviation,
    wins,
    losses,
    gamesPlayed: g,
    actualRdPerGame: Math.round((batting.runsScoredPerGame - actualRunsAllowedPerGame) * 100) / 100,
    pythWins,
    adjRunsScoredPerGame: Math.round(adjRS * 100) / 100,
    adjRunsAllowedPerGame: Math.round(adjRA * 100) / 100,
    adjRunMarginPerGame,
    winPctVsAvg,
  }
}
