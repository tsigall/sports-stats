import type { TeamBattingStats, TeamPitchingStats, TeamMetrics } from './types'
import {
  LINEAR_WEIGHTS,
  PARK_FACTORS,
  FIP_CONSTANT,
  REPLACEMENT_FIP,
  RUNS_PER_WIN,
  BATTING_REPLACEMENT_RUNS_PER_600_PA,
} from './constants'

// Convert park factor integer (100 = neutral) to decimal multiplier
export function calculateParkFactor(abbreviation: string): number {
  const pf = PARK_FACTORS[abbreviation]
  if (!pf) return 1.0
  return pf / 100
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

  const warSeason = Math.max(
    0,
    ((REPLACEMENT_FIP - parkAdjustedFip) / 9) * pitching.inningsPitched / RUNS_PER_WIN
  )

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
  const rsExp = Math.pow(rs, 1.83)
  const raExp = Math.pow(ra, 1.83)
  const pythWins = g > 0 && (rsExp + raExp) > 0
    ? Math.round((rsExp / (rsExp + raExp)) * g * 10) / 10
    : 0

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
  }
}
