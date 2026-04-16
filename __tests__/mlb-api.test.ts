import { describe, it, expect } from 'vitest'
import { parseTeamBattingStats, parseTeamPitchingStats, parseSchedule } from '../lib/mlb-api'

describe('parseTeamBattingStats', () => {
  it('extracts batting counting stats from MLB API response', () => {
    const mockApiResponse = {
      stats: [{
        splits: [{
          stat: {
            gamesPlayed: 42,
            runs: 202,
            plateAppearances: 1520,
            atBats: 1340,
            hits: 362,
            doubles: 72,
            triples: 8,
            homeRuns: 58,
            baseOnBalls: 148,
            intentionalWalks: 12,
            hitByPitch: 22,
            sacFlies: 18,
            strikeOuts: 310,
          }
        }]
      }],
      id: 119,
      name: 'Los Angeles Dodgers',
      abbreviation: 'LAD',
    }

    const result = parseTeamBattingStats(mockApiResponse)

    if (!result) throw new Error('Expected non-null result')
    expect(result.teamId).toBe(119)
    expect(result.teamName).toBe('Los Angeles Dodgers')
    expect(result.abbreviation).toBe('LAD')
    expect(result.gamesPlayed).toBe(42)
    expect(result.plateAppearances).toBe(1520)
    expect(result.homeRuns).toBe(58)
    expect(result.walks).toBe(148)
    expect(result.intentionalWalks).toBe(12)
    expect(result.hitByPitch).toBe(22)
    expect(result.sacFlies).toBe(18)
    expect(result.doubles).toBe(72)
    expect(result.triples).toBe(8)
    expect(result.runsScoredPerGame).toBeCloseTo(202 / 42, 2)
  })

  it('returns null when stats array is empty', () => {
    const mockEmpty = { stats: [], id: 119, name: 'Test', abbreviation: 'TST' }
    expect(parseTeamBattingStats(mockEmpty)).toBeNull()
  })
})

describe('parseTeamPitchingStats', () => {
  it('extracts pitching counting stats from MLB API response', () => {
    const mockApiResponse = {
      stats: [{
        splits: [{
          stat: {
            gamesPlayed: 42,
            runs: 161,
            inningsPitched: '371.2',
            homeRuns: 48,
            baseOnBalls: 138,
            hitByPitch: 18,
            strikeOuts: 412,
          }
        }]
      }],
      id: 119,
    }

    const result = parseTeamPitchingStats(mockApiResponse)

    if (!result) throw new Error('Expected non-null result')
    expect(result.teamId).toBe(119)
    expect(result.gamesPlayed).toBe(42)
    expect(result.inningsPitched).toBeCloseTo(371.667, 2)
    expect(result.homeRunsAllowed).toBe(48)
    expect(result.walksAllowed).toBe(138)
    expect(result.hitByPitchAllowed).toBe(18)
    expect(result.strikeoutsRecorded).toBe(412)
    expect(result.earnedRunAverage).toBeCloseTo(161 / 42, 2)
  })

  it('returns null when stats array is empty', () => {
    const mockEmpty = { stats: [], id: 119 }
    expect(parseTeamPitchingStats(mockEmpty)).toBeNull()
  })
})

describe('parseSchedule', () => {
  it('extracts game info from MLB schedule API response', () => {
    const mockApiResponse = {
      dates: [{
        games: [{
          gamePk: 746287,
          gameDate: '2025-04-15T23:10:00Z',
          status: { abstractGameState: 'Preview', detailedState: 'Scheduled' },
          teams: {
            home: {
              team: { id: 119, name: 'Los Angeles Dodgers', abbreviation: 'LAD' },
              score: undefined,
            },
            away: {
              team: { id: 135, name: 'San Diego Padres', abbreviation: 'SD' },
              score: undefined,
            }
          }
        }]
      }]
    }

    const result = parseSchedule(mockApiResponse)

    expect(result).toHaveLength(1)
    expect(result[0].gameId).toBe(746287)
    expect(result[0].homeTeamId).toBe(119)
    expect(result[0].homeTeamAbbreviation).toBe('LAD')
    expect(result[0].awayTeamId).toBe(135)
    expect(result[0].status).toBe('Preview')
  })
})
