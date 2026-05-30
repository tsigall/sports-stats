import { describe, it, expect } from 'vitest'
import {
  calculateWoba,
  calculateWraa,
  calculateBattingRunsPerGame,
  calculateOffensiveWarForPlayer,
  calculateFipWarPerGame,
  calculateNetAdjRPerGame,
  calculateParkFactor,
  calculateTeamFip,
  buildTeamMetrics,
  effectiveParkFactor,
  calculateAdjustedRunRates,
  calculateAdjRunMargin,
  calculateWinPctVsAvg,
  calculateRecentRunMargin,
  blendRunMargin,
} from '../lib/metrics'
import { LINEAR_WEIGHTS } from '../lib/constants'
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

describe('calculateNetAdjRPerGame', () => {
  it('returns offWarPerGame plus pitWarPerGame', () => {
    expect(calculateNetAdjRPerGame(0.5, 0.3)).toBeCloseTo(0.8, 5)
  })

  it('can be negative for a team with well-below-average offense', () => {
    expect(calculateNetAdjRPerGame(-0.5, 0.3)).toBeCloseTo(-0.2, 5)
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
    expect(typeof result.offWarPerGame).toBe('number')
    expect(typeof result.pitWarPerGame).toBe('number')
    expect(typeof result.netAdjRPerGame).toBe('number')
    expect(result.netAdjRPerGame).toBeCloseTo(result.offWarPerGame + result.pitWarPerGame, 2)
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
    const oWar = calculateOffensiveWarForPlayer(0.400, 600, 'LAA') // LAA park factor = 1.00
    expect(oWar).toBeGreaterThan(5)
    expect(oWar).toBeLessThan(8)
  })

  it('shrinks oWAR in a hitter-friendly park (Coors) vs. a neutral one', () => {
    const neutral = calculateOffensiveWarForPlayer(0.400, 600, 'LAA')
    const coors = calculateOffensiveWarForPlayer(0.400, 600, 'COL')
    expect(coors).toBeLessThan(neutral)
  })

  it('returns negative oWAR for a sub-replacement hitter', () => {
    expect(calculateOffensiveWarForPlayer(0.270, 400, 'NYY')).toBeLessThan(0)
  })
})

describe('effectiveParkFactor', () => {
  it('returns 1.0 for a neutral park (LAA)', () => {
    expect(effectiveParkFactor('LAA')).toBeCloseTo(1.0, 5)
  })

  it('is the half-weighted average of home and neutral road for Coors', () => {
    // COL raw = 1.15 → (1 + 1.15) / 2 = 1.075
    expect(effectiveParkFactor('COL')).toBeCloseTo(1.075, 5)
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
    const { adjRS, adjRA } = calculateAdjustedRunRates(4.5, 4.0, 'LAA')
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
    homeTeamAbbreviation: 'LAA', // neutral park (PF 100) so scores aren't park-shifted
    awayTeamId: 0,
    awayTeamName: '',
    awayTeamAbbreviation: 'LAA',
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

  it('buildTeamMetrics netAdjRPerGame equals offWarPerGame plus pitWarPerGame', () => {
    const result = buildTeamMetrics(mockBatting, mockPitching, 28, 14, 3.84)
    expect(result.netAdjRPerGame).toBeCloseTo(result.offWarPerGame + result.pitWarPerGame, 5)
  })
})
