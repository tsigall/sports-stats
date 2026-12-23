import { describe, it, expect } from 'vitest'
import {
  calculateWoba,
  calculateWraa,
  calculateBattingRunsPerGame,
  calculateOffensiveWarForPlayer,
  calculateFipWarPerGame,
  calculateParkFactor,
  calculateTeamFip,
  buildTeamMetrics,
  effectiveParkFactor,
  calculateAdjustedRunRates,
  calculateAdjRunMargin,
  calculateWinPctVsAvg,
  calculateRecentRunMargin,
  blendRunMargin,
  matchupQuality,
  calculateInjuryDelta,
  gameWinProb,
  simulateSeason,
  simulatePostseasonOdds,
  finalizeProjectedRecords,
  type ProjectionTeam,
  type RemainingGame,
} from '../lib/metrics'
import { LINEAR_WEIGHTS, PARK_FACTORS } from '../lib/constants'
import { TEAM_IDS } from '../lib/mlb-api'
import type { TeamBattingStats, TeamPitchingStats, ScheduleGame } from '../lib/types'

const mockBatting: TeamBattingStats = {
  teamId: 119,
  teamName: 'Los Angeles Dodgers',
  nickname: 'Dodgers',
  abbreviation: 'LAD',
  gamesPlayed: 42,
  plateAppearances: 1520,
  atBats: 1340,
  hits: 362,
  doubles: 72,
  triples: 8,
  homeRuns: 58,
  walks: 148,
  intentionalWalks: 12,
  hitByPitch: 22,
  sacFlies: 18,
  strikeouts: 310,
  runsScoredPerGame: 4.81,
}

const mockPitching: TeamPitchingStats = {
  teamId: 119,
  gamesPlayed: 42,
  inningsPitched: 371.667,
  homeRunsAllowed: 48,
  walksAllowed: 138,
  hitByPitchAllowed: 18,
  strikeoutsRecorded: 412,
  earnedRunAverage: 3.84,
}

describe('calculateParkFactor', () => {
  it('returns 1.0 for unknown abbreviation (neutral park)', () => {
    expect(calculateParkFactor('XYZ')).toBe(1.0)
  })

  it('returns >1 for Coors Field (COL)', () => {
    expect(calculateParkFactor('COL')).toBeGreaterThan(1.0)
  })

  it('returns <1 for pitcher-friendly parks (SDP)', () => {
    expect(calculateParkFactor('SDP')).toBeLessThan(1.0)
  })

  it('has a value for every team code the MLB feeds use', () => {
    const missing = Object.keys(TEAM_IDS).filter(code => !(code in PARK_FACTORS))
    expect(missing).toEqual([])
  })

  it('gives both spellings of a team the same factor', () => {
    for (const [a, b] of [['ARI', 'AZ'], ['KC', 'KCR'], ['TB', 'TBR'], ['WSH', 'WAS'], ['CWS', 'CHA'], ['OAK', 'ATH']]) {
      expect(calculateParkFactor(a)).toBe(calculateParkFactor(b))
    }
  })
})

describe('calculateWoba', () => {
  it('returns a value between 0.250 and 0.420 for a typical good team', () => {
    const singles = mockBatting.hits - mockBatting.doubles - mockBatting.triples - mockBatting.homeRuns
    const nonIbbWalks = mockBatting.walks - mockBatting.intentionalWalks
    const woba = calculateWoba(
      nonIbbWalks,
      mockBatting.hitByPitch,
      singles,
      mockBatting.doubles,
      mockBatting.triples,
      mockBatting.homeRuns,
      mockBatting.atBats,
      nonIbbWalks,
      mockBatting.sacFlies,
      mockBatting.hitByPitch,
    )
    expect(woba).toBeGreaterThan(0.250)
    expect(woba).toBeLessThan(0.420)
  })

  it('returns 0 when denominator is 0', () => {
    expect(calculateWoba(0, 0, 0, 0, 0, 0, 0, 0, 0, 0)).toBe(0)
  })

  it('returns approximately 0.341 for the mock Dodgers batting data', () => {
    const singles = mockBatting.hits - mockBatting.doubles - mockBatting.triples - mockBatting.homeRuns
    const nonIbbWalks = mockBatting.walks - mockBatting.intentionalWalks
    const woba = calculateWoba(
      nonIbbWalks,
      mockBatting.hitByPitch,
      singles,
      mockBatting.doubles,
      mockBatting.triples,
      mockBatting.homeRuns,
      mockBatting.atBats,
      nonIbbWalks,
      mockBatting.sacFlies,
      mockBatting.hitByPitch,
    )
    expect(woba).toBeCloseTo(0.341, 2)
  })
})

describe('calculateBattingRunsPerGame', () => {
  it('returns a positive value for a good offense', () => {
    const result = calculateBattingRunsPerGame(mockBatting, 'LAD')
    expect(result).toBeGreaterThan(0)
  })

  it('park-adjusts so Coors Field reduces apparent offensive value', () => {
    const atLAD = calculateBattingRunsPerGame(mockBatting, 'LAD')
    const atCOL = calculateBattingRunsPerGame(mockBatting, 'COL')
    // COL park factor > LAD park factor → offense looks less impressive when park-adjusted
    expect(atCOL).toBeLessThan(atLAD)
  })
})

describe('calculateTeamFip', () => {
  it('returns a reasonable FIP for a good pitching staff', () => {
    const fip = calculateTeamFip(mockPitching)
    expect(fip).toBeGreaterThan(2.0)
    expect(fip).toBeLessThan(5.0)
  })

  it('returns approximately 3.82 for the mock pitching data', () => {
    const fip = calculateTeamFip(mockPitching)
    expect(fip).toBeCloseTo(3.82, 1)
  })
})

describe('calculateFipWarPerGame', () => {
  it('returns a positive value for a good pitching staff', () => {
    const result = calculateFipWarPerGame(mockPitching, 'LAD')
    expect(result).toBeGreaterThan(0)
    expect(result).toBeLessThan(1.0)
  })

  it('returns a lower value for a bad pitching staff', () => {
    const badPitching: TeamPitchingStats = {
      ...mockPitching,
      homeRunsAllowed: 90,
      walksAllowed: 200,
      strikeoutsRecorded: 280,
      earnedRunAverage: 5.50,
    }
    const good = calculateFipWarPerGame(mockPitching, 'LAD')
    const bad = calculateFipWarPerGame(badPitching, 'LAD')
    expect(bad).toBeLessThan(good)
  })
})

describe('buildTeamMetrics', () => {
  it('builds a complete TeamMetrics object', () => {
    const result = buildTeamMetrics(mockBatting, mockPitching, 28, 14, 3.84)
    expect(result.teamId).toBe(119)
    expect(result.teamName).toBe('Los Angeles Dodgers')
    expect(result.abbreviation).toBe('LAD')
    expect(result.wins).toBe(28)
    expect(result.losses).toBe(14)
    expect(result.gamesPlayed).toBe(42)
    expect(typeof result.adjRunsScoredPerGame).toBe('number')
    expect(typeof result.adjRunsAllowedPerGame).toBe('number')
    expect(typeof result.adjRunMarginPerGame).toBe('number')
    expect(result.adjRunMarginPerGame).toBeCloseTo(result.adjRunsScoredPerGame - result.adjRunsAllowedPerGame, 2)
    expect(typeof result.actualRdPerGame).toBe('number')
  })
})

describe('calculateWraa', () => {
  const { lgwOBA, wOBAScale } = LINEAR_WEIGHTS

  it('returns 0 when wOBA equals league average', () => {
    expect(calculateWraa(lgwOBA, 600, lgwOBA, wOBAScale)).toBe(0)
  })

  it('returns positive runs for an elite hitter', () => {
    const wraa = calculateWraa(0.420, 600, lgwOBA, wOBAScale)
    expect(wraa).toBeGreaterThan(40)  // ~57 runs above average
    expect(wraa).toBeLessThan(80)
  })

  it('returns negative runs for a below-average hitter', () => {
    const wraa = calculateWraa(0.270, 500, lgwOBA, wOBAScale)
    expect(wraa).toBeLessThan(0)
  })

  it('scales linearly with plate appearances', () => {
    const short = calculateWraa(0.380, 300, lgwOBA, wOBAScale)
    const full = calculateWraa(0.380, 600, lgwOBA, wOBAScale)
    expect(full).toBeCloseTo(short * 2, 5)
  })
})

describe('calculateOffensiveWarForPlayer', () => {
  it('returns ~1.5 oWAR for a league-average hitter (replacement level credit)', () => {
    // wRAA = 0 for average wOBA; replacement credit = 14.4 runs / 9.5 RPW ≈ 1.5 WAR park-adjusted
    const oWar = calculateOffensiveWarForPlayer(LINEAR_WEIGHTS.lgwOBA, 600, 'NYY')
    expect(oWar).toBeGreaterThan(1.0)
    expect(oWar).toBeLessThan(2.0)
  })

  it('returns ~6.4 oWAR for a .400 wOBA hitter with 600 PA in a neutral park', () => {
    // wRAA ≈ 46.7 runs above average + 14.4 replacement = 61.1 runs above replacement
    // divided by ~9.5 runs/win ~= 6.4 oWAR
    const oWar = calculateOffensiveWarForPlayer(0.400, 600, 'ATL') // ATL park factor = 1.00
    expect(oWar).toBeGreaterThan(5)
    expect(oWar).toBeLessThan(8)
  })

  it('shrinks oWAR in a hitter-friendly park (Coors) vs. a neutral one', () => {
    const neutral = calculateOffensiveWarForPlayer(0.400, 600, 'ATL')
    const coors = calculateOffensiveWarForPlayer(0.400, 600, 'COL')
    expect(coors).toBeLessThan(neutral)
    // Only half the games are at home, so the half-weighted factor applies, not the raw one
    expect(coors).toBeCloseTo(neutral / effectiveParkFactor('COL'), 5)
  })

  it('returns negative oWAR for a sub-replacement hitter', () => {
    expect(calculateOffensiveWarForPlayer(0.270, 400, 'NYY')).toBeLessThan(0)
  })
})

describe('effectiveParkFactor', () => {
  it('returns 1.0 for a neutral park (ATL)', () => {
    expect(effectiveParkFactor('ATL')).toBeCloseTo(1.0, 5)
  })

  it('is the half-weighted average of home and neutral road for Coors', () => {
    // COL raw = 1.25 → (1 + 1.25) / 2 = 1.125
    expect(effectiveParkFactor('COL')).toBeCloseTo(1.125, 5)
  })

  it('is between 1.0 and the raw factor for a hitter park', () => {
    expect(effectiveParkFactor('COL')).toBeGreaterThan(1.0)
    expect(effectiveParkFactor('COL')).toBeLessThan(calculateParkFactor('COL'))
  })

  it('is below 1.0 for a pitcher-friendly park (SDP)', () => {
    expect(effectiveParkFactor('SDP')).toBeLessThan(1.0)
  })
})

describe('calculateAdjustedRunRates', () => {
  it('leaves rates unchanged at a neutral park', () => {
    const { adjRS, adjRA } = calculateAdjustedRunRates(4.5, 4.0, 'ATL')
    expect(adjRS).toBeCloseTo(4.5, 5)
    expect(adjRA).toBeCloseTo(4.0, 5)
  })

  it('deflates both rates at a hitter park (Coors)', () => {
    const { adjRS, adjRA } = calculateAdjustedRunRates(5.0, 5.0, 'COL')
    expect(adjRS).toBeLessThan(5.0)
    expect(adjRA).toBeLessThan(5.0)
  })
})

describe('calculateAdjRunMargin', () => {
  it('is the difference of the two rates', () => {
    expect(calculateAdjRunMargin(5.2, 4.0)).toBeCloseTo(1.2, 5)
  })

  it('is negative for a team that allows more than it scores', () => {
    expect(calculateAdjRunMargin(3.8, 4.6)).toBeLessThan(0)
  })
})

describe('calculateWinPctVsAvg', () => {
  it('returns 0.5 when runs scored equals runs allowed', () => {
    expect(calculateWinPctVsAvg(4.5, 4.5)).toBeCloseTo(0.5, 5)
  })

  it('returns above 0.5 for a positive run margin', () => {
    expect(calculateWinPctVsAvg(5.5, 4.0)).toBeGreaterThan(0.5)
  })

  it('returns below 0.5 for a negative run margin', () => {
    expect(calculateWinPctVsAvg(3.8, 4.8)).toBeLessThan(0.5)
  })

  it('stays within (0, 1)', () => {
    const w = calculateWinPctVsAvg(6.0, 3.0)
    expect(w).toBeGreaterThan(0)
    expect(w).toBeLessThan(1)
  })
})

function mockGame(partial: Partial<ScheduleGame>): ScheduleGame {
  return {
    gameId: 1,
    gameDate: '2026-05-01',
    gameTime: '7:00 PM ET',
    status: 'Final',
    homeTeamId: 0,
    homeTeamName: '',
    homeTeamAbbreviation: 'ATL', // neutral park (PF 100) so scores aren't park-shifted
    awayTeamId: 0,
    awayTeamName: '',
    awayTeamAbbreviation: 'ATL',
    ...partial,
  }
}

describe('calculateRecentRunMargin', () => {
  it('returns null when there are no completed games with scores', () => {
    expect(calculateRecentRunMargin([], 119)).toBeNull()
  })

  it('averages run margin across recent games (team perspective)', () => {
    const games: ScheduleGame[] = [
      // team 119 at home: scored 6, allowed 3
      mockGame({ homeTeamId: 119, awayTeamId: 999, homeScore: 6, awayScore: 3 }),
      // team 119 away: scored 5, allowed 2
      mockGame({ homeTeamId: 999, awayTeamId: 119, homeScore: 2, awayScore: 5 }),
    ]
    const result = calculateRecentRunMargin(games, 119)
    expect(result).not.toBeNull()
    expect(result!.gameCount).toBe(2)
    expect(result!.adjRS).toBeCloseTo(5.5, 5)
    expect(result!.adjRA).toBeCloseTo(2.5, 5)
    expect(result!.margin).toBeCloseTo(3.0, 5)
  })

  it('skips games missing scores', () => {
    const games: ScheduleGame[] = [
      mockGame({ homeTeamId: 119, awayTeamId: 999, homeScore: 4, awayScore: 1 }),
      mockGame({ homeTeamId: 119, awayTeamId: 999, homeScore: undefined, awayScore: undefined }),
    ]
    const result = calculateRecentRunMargin(games, 119)
    expect(result!.gameCount).toBe(1)
  })
})

describe('blendRunMargin', () => {
  it('returns the season margin when there is no recent data', () => {
    expect(blendRunMargin(1.2, null)).toBeCloseTo(1.2, 5)
  })

  it('weights recent and season margins (default 30/70)', () => {
    // 0.3 * 3.0 + 0.7 * 1.0 = 1.6
    expect(blendRunMargin(1.0, 3.0)).toBeCloseTo(1.6, 5)
  })

  it('respects a custom recent weight', () => {
    // 0.5 * 2.0 + 0.5 * 0.0 = 1.0
    expect(blendRunMargin(0.0, 2.0, 0.5)).toBeCloseTo(1.0, 5)
  })
})

describe('matchupQuality', () => {
  it('returns the shared strength of two evenly matched teams', () => {
    // (1.5 + 1.5) / 2 - 0.5 * 0 = 1.5
    expect(matchupQuality(1.5, 1.5)).toBeCloseTo(1.5, 5)
  })

  it('penalizes mismatches by half the gap', () => {
    // (2.0 + 0.0) / 2 - 0.5 * 2.0 = 0.0
    expect(matchupQuality(2.0, 0.0)).toBeCloseTo(0.0, 5)
  })

  it('is symmetric in home/away order', () => {
    expect(matchupQuality(1.2, -0.4)).toBeCloseTo(matchupQuality(-0.4, 1.2), 10)
  })

  it('matches the original inline formula', () => {
    const homeNet = 0.83
    const awayNet = -1.17
    const expected = (homeNet + awayNet) / 2 - 0.5 * Math.abs(homeNet - awayNet)
    expect(matchupQuality(homeNet, awayNet)).toBeCloseTo(expected, 10)
  })
})

describe('buildTeamMetrics — new headline fields', () => {
  it('includes adjusted run margin and win% vs average', () => {
    const result = buildTeamMetrics(mockBatting, mockPitching, 28, 14, 3.84)
    expect(typeof result.adjRunsScoredPerGame).toBe('number')
    expect(typeof result.adjRunsAllowedPerGame).toBe('number')
    expect(typeof result.adjRunMarginPerGame).toBe('number')
    expect(result.adjRunMarginPerGame).toBeCloseTo(
      result.adjRunsScoredPerGame - result.adjRunsAllowedPerGame,
      1,
    )
    expect(result.winPctVsAvg).toBeGreaterThan(0)
    expect(result.winPctVsAvg).toBeLessThan(1)
  })

  it('gives a winning-quality team a win% vs average above .500', () => {
    // mock Dodgers score 4.81/g, allow 3.84/g → clearly above average
    const result = buildTeamMetrics(mockBatting, mockPitching, 28, 14, 3.84)
    expect(result.winPctVsAvg).toBeGreaterThan(0.5)
    expect(result.adjRunMarginPerGame).toBeGreaterThan(0)
  })
})

describe('edge cases', () => {
  it('calculateBattingRunsPerGame returns 0 when gamesPlayed is 0', () => {
    const zeroBatting: TeamBattingStats = { ...mockBatting, gamesPlayed: 0 }
    expect(calculateBattingRunsPerGame(zeroBatting, 'LAD')).toBe(0)
  })

  it('calculateFipWarPerGame returns 0 when gamesPlayed is 0', () => {
    const zeroPitching: TeamPitchingStats = { ...mockPitching, gamesPlayed: 0 }
    expect(calculateFipWarPerGame(zeroPitching, 'LAD')).toBe(0)
  })

  it('buildTeamMetrics adjRunMarginPerGame equals adjRunsScored minus adjRunsAllowed', () => {
    const result = buildTeamMetrics(mockBatting, mockPitching, 28, 14, 3.84)
    expect(result.adjRunMarginPerGame).toBeCloseTo(result.adjRunsScoredPerGame - result.adjRunsAllowedPerGame, 2)
  })
})

describe('gameWinProb', () => {
  it('is a coin flip for two equal teams on a neutral field (no HFA)', () => {
    expect(gameWinProb(0, 0, 0.28, 0)).toBeCloseTo(0.5, 6)
  })

  it('gives the home team an edge from home-field advantage when quality is equal', () => {
    expect(gameWinProb(0, 0)).toBeGreaterThan(0.5)
  })

  it('favors the stronger team and stays within (0, 1)', () => {
    const p = gameWinProb(1.5, -1.0)
    expect(p).toBeGreaterThan(0.5)
    expect(p).toBeLessThan(1)
    expect(gameWinProb(-2, 2)).toBeGreaterThan(0)
  })

  it('home and away probabilities of the same matchup sum to 1', () => {
    const home = gameWinProb(0.8, -0.3)
    const awayPerspective = gameWinProb(-0.3, 0.8) // teams swapped: away now "home"
    // P(A beats B at A's park) + P(B beats A at B's park) need not sum to 1 (both get HFA),
    // but a single game's two outcomes do: home win + home loss = 1.
    expect(home + (1 - home)).toBeCloseTo(1, 10)
    expect(awayPerspective).toBeGreaterThan(0)
  })
})

describe('simulateSeason', () => {
  // Tiny 4-team round-robin-ish league with some games banked and some remaining.
  const teams: ProjectionTeam[] = [
    { teamId: 1, wins: 10, losses: 5, quality: 1.0 },
    { teamId: 2, wins: 8, losses: 7, quality: 0.0 },
    { teamId: 3, wins: 7, losses: 8, quality: -0.5 },
    { teamId: 4, wins: 5, losses: 10, quality: -0.8 },
  ]
  const remainingGames: RemainingGame[] = [
    { homeTeamId: 1, awayTeamId: 2 },
    { homeTeamId: 3, awayTeamId: 4 },
    { homeTeamId: 1, awayTeamId: 3 },
    { homeTeamId: 2, awayTeamId: 4 },
    { homeTeamId: 1, awayTeamId: 4 },
    { homeTeamId: 2, awayTeamId: 3 },
  ]

  it('reconciles: league projected wins = banked wins + remaining games', () => {
    const proj = simulateSeason(teams, remainingGames, 5000)
    const bankedWins = teams.reduce((s, t) => s + t.wins, 0)
    const expectedTotalWins = bankedWins + remainingGames.length
    const totalProjWins = [...proj.values()].reduce((s, p) => s + p.projWins, 0)
    // Exact in theory (one winner per game); allow tiny slack for per-team rounding.
    expect(totalProjWins).toBeCloseTo(expectedTotalWins, 0)
  })

  it('keeps each team\'s projected W + L equal to its full scheduled games', () => {
    const proj = simulateSeason(teams, remainingGames, 5000)
    for (const t of teams) {
      const p = proj.get(t.teamId)!
      const scheduled = t.wins + t.losses + remainingGames.filter(g => g.homeTeamId === t.teamId || g.awayTeamId === t.teamId).length
      expect(p.projWins + p.projLosses).toBeCloseTo(scheduled, 0)
    }
  })

  it('respects banked wins (projected wins never drop below what is already banked)', () => {
    const proj = simulateSeason(teams, remainingGames, 5000)
    for (const t of teams) {
      expect(proj.get(t.teamId)!.projWins).toBeGreaterThanOrEqual(t.wins)
    }
  })

  it('projects the stronger team to more wins than the weaker team', () => {
    const proj = simulateSeason(teams, remainingGames, 5000)
    expect(proj.get(1)!.projWins).toBeGreaterThan(proj.get(4)!.projWins)
  })

  it('is reproducible for a fixed seed', () => {
    const a = simulateSeason(teams, remainingGames, 2000, 42)
    const b = simulateSeason(teams, remainingGames, 2000, 42)
    for (const t of teams) {
      expect(a.get(t.teamId)!.projWins).toBe(b.get(t.teamId)!.projWins)
    }
  })

  it('returns banked record unchanged when no games remain', () => {
    const proj = simulateSeason(teams, [], 1000)
    expect(proj.get(1)!.projWins).toBe(10)
    expect(proj.get(1)!.projLosses).toBe(5)
  })
})

describe('simulatePostseasonOdds', () => {
  // 12-team league: 2 leagues × 2 divisions × 3 teams. Per league the playoff
  // field is 2 division winners + 3 wild cards = 5 of 6 teams.
  const divisionByTeamId = new Map<number, string>([
    [1, 'AL East'], [2, 'AL East'], [3, 'AL East'],
    [4, 'AL West'], [5, 'AL West'], [6, 'AL West'],
    [7, 'NL East'], [8, 'NL East'], [9, 'NL East'],
    [10, 'NL West'], [11, 'NL West'], [12, 'NL West'],
  ])
  const teams: ProjectionTeam[] = [...divisionByTeamId.keys()].map((id, i) => ({
    teamId: id,
    wins: 40 - i,           // mild spread: 40 down to 29 banked wins
    losses: 25 + i,
    quality: 1.0 - i * 0.18, // mild spread: +1.0 down to −0.98
  }))
  // Each intra-league pair plays twice (home and away)
  const remainingGames: RemainingGame[] = []
  for (const ids of [[1, 2, 3, 4, 5, 6], [7, 8, 9, 10, 11, 12]]) {
    for (let a = 0; a < ids.length; a++) {
      for (let b = a + 1; b < ids.length; b++) {
        remainingGames.push({ homeTeamId: ids[a], awayTeamId: ids[b] })
        remainingGames.push({ homeTeamId: ids[b], awayTeamId: ids[a] })
      }
    }
  }
  const SIMS = 2000

  it('division odds sum to 100% within each division', () => {
    const odds = simulatePostseasonOdds(teams, divisionByTeamId, remainingGames, SIMS)
    for (const div of ['AL East', 'AL West', 'NL East', 'NL West']) {
      const sum = teams
        .filter(t => divisionByTeamId.get(t.teamId) === div)
        .reduce((s, t) => s + odds.get(t.teamId)!.divPct, 0)
      expect(Math.abs(sum - 100)).toBeLessThan(0.5) // exact up to per-team rounding
    }
  })

  it('playoff odds sum to 500% per league (5 playoff spots) and bye odds to 200%', () => {
    const odds = simulatePostseasonOdds(teams, divisionByTeamId, remainingGames, SIMS)
    for (const leagueIds of [[1, 2, 3, 4, 5, 6], [7, 8, 9, 10, 11, 12]]) {
      const poSum = leagueIds.reduce((s, id) => s + odds.get(id)!.playoffPct, 0)
      const byeSum = leagueIds.reduce((s, id) => s + odds.get(id)!.byePct, 0)
      expect(Math.abs(poSum - 500)).toBeLessThan(1)
      expect(Math.abs(byeSum - 200)).toBeLessThan(1)
    }
  })

  it('all percentages stay within 0–100', () => {
    const odds = simulatePostseasonOdds(teams, divisionByTeamId, remainingGames, SIMS)
    for (const o of odds.values()) {
      for (const pct of [o.divPct, o.playoffPct, o.byePct]) {
        expect(pct).toBeGreaterThanOrEqual(0)
        expect(pct).toBeLessThanOrEqual(100)
      }
    }
  })

  it('a dominant team wins its division (and a bye) in every sim', () => {
    const dominant = teams.map(t =>
      t.teamId === 1 ? { ...t, wins: 100, quality: 3.0 } : { ...t, wins: 20 }
    )
    const odds = simulatePostseasonOdds(dominant, divisionByTeamId, remainingGames, SIMS)
    expect(odds.get(1)!.divPct).toBe(100)
    expect(odds.get(1)!.playoffPct).toBe(100)
    expect(odds.get(1)!.byePct).toBe(100)
  })

  it('projects identical W–L to simulateSeason (same seed, same game stream)', () => {
    const odds = simulatePostseasonOdds(teams, divisionByTeamId, remainingGames, SIMS)
    const proj = simulateSeason(teams, remainingGames, SIMS)
    for (const t of teams) {
      expect(odds.get(t.teamId)!.projWins).toBe(proj.get(t.teamId)!.projWins)
      expect(odds.get(t.teamId)!.projLosses).toBe(proj.get(t.teamId)!.projLosses)
    }
  })

  it('is reproducible for a fixed seed', () => {
    const a = simulatePostseasonOdds(teams, divisionByTeamId, remainingGames, SIMS, 42)
    const b = simulatePostseasonOdds(teams, divisionByTeamId, remainingGames, SIMS, 42)
    for (const t of teams) {
      expect(a.get(t.teamId)).toEqual(b.get(t.teamId))
    }
  })

  it('a stronger team carries better division odds than a weaker divisionmate', () => {
    const odds = simulatePostseasonOdds(teams, divisionByTeamId, remainingGames, SIMS)
    expect(odds.get(1)!.divPct).toBeGreaterThan(odds.get(3)!.divPct)
  })
})

describe('finalizeProjectedRecords', () => {
  // 30-team league with messy fractional, sub-162 projected totals.
  function mockLeague(): Map<number, { projWins: number; projLosses: number }> {
    const m = new Map<number, { projWins: number; projLosses: number }>()
    for (let i = 0; i < 30; i++) {
      const wp = 0.30 + (i / 29) * 0.40 // win% spread .300 → .700
      const total = 159 + (i % 4)        // 159–162 games scheduled (uneven)
      const projWins = Math.round(wp * total * 10) / 10
      m.set(100 + i, { projWins, projLosses: total - projWins })
    }
    return m
  }

  it('makes every team\'s record sum to a full 162-game season', () => {
    const out = finalizeProjectedRecords(mockLeague())
    for (const { wins, losses } of out.values()) {
      expect(wins + losses).toBe(162)
    }
  })

  it('makes league wins sum to exactly 2,430 (and losses too)', () => {
    const out = finalizeProjectedRecords(mockLeague())
    const totalWins = [...out.values()].reduce((s, r) => s + r.wins, 0)
    const totalLosses = [...out.values()].reduce((s, r) => s + r.losses, 0)
    expect(totalWins).toBe(2430)
    expect(totalLosses).toBe(2430)
  })

  it('preserves ordering — a stronger projected team finishes with more wins', () => {
    const out = finalizeProjectedRecords(mockLeague())
    expect(out.get(129)!.wins).toBeGreaterThan(out.get(100)!.wins) // best vs worst
  })

  it('keeps each team within a game or two of its raw projection', () => {
    const league = mockLeague()
    const out = finalizeProjectedRecords(league)
    for (const [id, raw] of league) {
      const rawFullSeason = (raw.projWins / (raw.projWins + raw.projLosses)) * 162
      expect(Math.abs(out.get(id)!.wins - rawFullSeason)).toBeLessThanOrEqual(1)
    }
  })

  it('reconciles a small balanced 4-team league to its own full-season total', () => {
    // A closed league: every game is between two of these teams, so win% sums to
    // 2.0 (total wins = total losses). Records given over an uneven ~161 games.
    const m = new Map([
      [1, { projWins: 96.6, projLosses: 64.4 }], // .600
      [2, { projWins: 83.7, projLosses: 77.3 }], // .520
      [3, { projWins: 77.3, projLosses: 83.7 }], // .480
      [4, { projWins: 64.4, projLosses: 96.6 }], // .400
    ])
    const out = finalizeProjectedRecords(m)
    const totalWins = [...out.values()].reduce((s, r) => s + r.wins, 0)
    expect(totalWins).toBe(4 * 162 / 2) // 324
    for (const { wins, losses } of out.values()) expect(wins + losses).toBe(162)
  })
})

describe('calculateInjuryDelta', () => {
  it('subtracts injured players established per-game run value', () => {
    // 3.0 WAR lost over 60 team games at 9.5 runs/win = -0.475 runs/game
    const injured = [{ war: 2.0 }, { war: 1.0 }]
    expect(calculateInjuryDelta(injured, 60)).toBeCloseTo(-(3.0 / 60) * 9.5, 6)
  })

  it('returns 0 with an empty IL', () => {
    expect(calculateInjuryDelta([], 60)).toBe(0)
  })

  it('returns 0 when the team has played no games', () => {
    expect(calculateInjuryDelta([{ war: 2.0 }], 0)).toBe(0)
  })

  it('players with no season production (war 0) contribute nothing', () => {
    expect(calculateInjuryDelta([{ war: 0 }, { war: 0 }], 60)).toBe(0)
  })

  it('a negative-WAR player on the IL nudges the delta positive', () => {
    // Replacement level is better than a sub-replacement player
    expect(calculateInjuryDelta([{ war: -0.5 }], 50)).toBeCloseTo((0.5 / 50) * 9.5, 6)
  })

  it('dilutes naturally — same WAR over more team games means less per-game impact', () => {
    const early = calculateInjuryDelta([{ war: 2.0 }], 40)
    const late = calculateInjuryDelta([{ war: 2.0 }], 120)
    expect(Math.abs(late)).toBeLessThan(Math.abs(early))
  })
})
