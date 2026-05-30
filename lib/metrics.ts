import type { TeamBattingStats, TeamPitchingStats, TeamMetrics, ScheduleGame } from './types'
import {
  LINEAR_WEIGHTS,
  PARK_FACTORS,
  FIP_CONSTANT,
  REPLACEMENT_FIP,
  RUNS_PER_WIN,
  BATTING_REPLACEMENT_RUNS_PER_600_PA,
  PYTHAGOREAN_EXPONENT,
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

// Net adjusted runs per game: the headline metric (analogous to KenPom's AdjEM)
// Both offWAR and pitWAR are "above replacement" — higher is better for both.
// Net = their sum: a great offense AND great pitching both contribute positively.
export function calculateNetAdjRPerGame(
  offWarPerGame: number,
  pitWarPerGame: number,
): number {
  return offWarPerGame + pitWarPerGame
}

// Build a complete TeamMetrics object from batting + pitching stats
export function buildTeamMetrics(
  batting: TeamBattingStats,
  pitching: TeamPitchingStats,
  wins: number,
  losses: number,
  actualRunsAllowedPerGame: number,
): TeamMetrics {
  const offWarPerGame = Math.round(calculateBattingRunsPerGame(batting, batting.abbreviation) * 162 * 10) / 10
  const pitWarPerGame = Math.round(calculateFipWarPerGame(pitching, batting.abbreviation) * 162 * 10) / 10
  const netAdjRPerGame = Math.round((offWarPerGame + pitWarPerGame) * 10) / 10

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
    offWarPerGame,
    pitWarPerGame,
    netAdjRPerGame,
    actualRdPerGame: Math.round((batting.runsScoredPerGame - actualRunsAllowedPerGame) * 100) / 100,
    pythWins,
    adjRunsScoredPerGame: Math.round(adjRS * 100) / 100,
    adjRunsAllowedPerGame: Math.round(adjRA * 100) / 100,
    adjRunMarginPerGame,
    winPctVsAvg,
  }
}
