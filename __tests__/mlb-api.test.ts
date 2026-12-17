import { afterEach, describe, it, expect, vi } from 'vitest'
import { fetchRecentResults, fetchGameById, fetchScheduleForDate, fetchTeamSchedule, parseTeamBattingStats, parseTeamPitchingStats, parseSchedule, parseInjuredRosterEntries, assignStatRanks } from '../lib/mlb-api'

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

describe('MLB game results', () => {
  function game(gamePk: number, detailedState: string, home?: number, away?: number, state = 'Final') {
    return {
      gamePk,
      gameDate: '2026-06-10T23:10:00Z',
      status: { abstractGameState: state, detailedState },
      teams: {
        home: { team: { id: 119 }, score: home },
        away: { team: { id: 135 }, score: away },
      },
    }
  }

  afterEach(() => { vi.unstubAllGlobals() })

  it('filters before taking the most recent results and retains shutouts and shortened games', async () => {
    const games = [
      game(1, 'Final', 1, 3),
      game(2, 'Final', 0, 4),
      game(3, 'Completed Early', 6, 1),
      game(4, 'Postponed', 2, 1),
      game(5, 'Cancelled', 0, 0),
      game(6, 'Final'),
      game(7, 'Final', 0, 0),
      game(8, 'In Progress', 1, 0, 'Live'),
    ]
    vi.stubGlobal('fetch', async () => Response.json({ dates: [{ games }] }))
    expect((await fetchRecentResults(119, 2)).map(g => g.gameId)).toEqual([3, 2])
    expect((await fetchScheduleForDate('2026-06-10')).map(g => g.gameId)).toEqual([1, 2, 3, 8])
  })

  it('excludes unplayed games from schedules but preserves their status on direct links', async () => {
    const games = [
      game(1, 'Postponed'),
      game(2, 'Cancelled', 1, 0),
      game(3, 'Scheduled', undefined, undefined, 'Preview'),
    ]
    vi.stubGlobal('fetch', async () => Response.json({ dates: [{ games }] }))
    expect((await fetchTeamSchedule(119)).map(g => g.gameId)).toEqual([3])
    expect(await fetchRecentResults(119)).toEqual([])
    expect(await fetchGameById(2)).toMatchObject({ gameId: 2, detailedState: 'Cancelled' })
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
    // No hydrated data on this response — optional fields stay undefined
    expect(result[0].homeProbablePitcher).toBeUndefined()
    expect(result[0].awayProbablePitcher).toBeUndefined()
    expect(result[0].currentInning).toBeUndefined()
    expect(result[0].inningState).toBeUndefined()
  })

  it('parses probable pitchers and linescore when the fetch hydrates them', () => {
    const mockApiResponse = {
      dates: [{
        games: [{
          gamePk: 746288,
          gameDate: '2026-06-10T23:10:00Z',
          status: { abstractGameState: 'Live', detailedState: 'In Progress' },
          linescore: { currentInning: 7, inningState: 'Top' },
          teams: {
            home: {
              team: { id: 119, name: 'Los Angeles Dodgers' },
              score: 2,
              probablePitcher: { id: 808967, fullName: 'Yoshinobu Yamamoto' },
            },
            away: {
              team: { id: 147, name: 'New York Yankees' },
              score: 3,
              probablePitcher: { id: 543037, fullName: 'Gerrit Cole' },
            }
          }
        }]
      }]
    }

    const result = parseSchedule(mockApiResponse)

    expect(result).toHaveLength(1)
    expect(result[0].homeProbablePitcher).toEqual({ id: 808967, name: 'Yoshinobu Yamamoto' })
    expect(result[0].awayProbablePitcher).toEqual({ id: 543037, name: 'Gerrit Cole' })
    expect(result[0].currentInning).toBe(7)
    expect(result[0].inningState).toBe('Top')
  })
})

describe('parseInjuredRosterEntries', () => {
  const mockRoster = {
    roster: [
      { person: { id: 1, fullName: 'Active Guy' }, position: { abbreviation: 'CF' }, status: { code: 'A', description: 'Active' } },
      { person: { id: 2, fullName: 'Blake Snell' }, position: { abbreviation: 'P' }, status: { code: 'D60', description: 'Injured 60-Day' } },
      { person: { id: 3, fullName: 'Teoscar Hernández' }, position: { abbreviation: 'LF' }, status: { code: 'D10', description: 'Injured 10-Day' } },
      { person: { id: 4, fullName: 'Minors Guy' }, position: { abbreviation: 'P' }, status: { code: 'RM', description: 'Reassigned to Minors' } },
      { person: { id: 5, fullName: 'Brock Stewart' }, position: { abbreviation: 'P' }, status: { code: 'D15', description: 'Injured 15-Day' } },
    ],
  }

  it('keeps only players with D-prefixed (injured list) status codes', () => {
    const result = parseInjuredRosterEntries(mockRoster)
    expect(result.map(p => p.playerId)).toEqual([2, 3, 5])
  })

  it('captures name, position, and status fields', () => {
    const result = parseInjuredRosterEntries(mockRoster)
    expect(result[0]).toEqual({
      playerId: 2,
      playerName: 'Blake Snell',
      position: 'P',
      statusCode: 'D60',
      statusDescription: 'Injured 60-Day',
    })
  })

  it('returns empty array for a missing or empty roster', () => {
    expect(parseInjuredRosterEntries({})).toEqual([])
    expect(parseInjuredRosterEntries({ roster: [] })).toEqual([])
  })

  it('skips malformed entries without a person id', () => {
    const malformed = { roster: [{ position: { abbreviation: 'P' }, status: { code: 'D10', description: 'Injured 10-Day' } }] }
    expect(parseInjuredRosterEntries(malformed)).toEqual([])
  })
})

describe('assignStatRanks', () => {
  interface Row { id: number; val?: number; rank?: number }
  const rank = (rows: Row[], lowerIsBetter = false) => {
    assignStatRanks(rows, r => r.val, (r, rk) => { r.rank = rk }, lowerIsBetter)
    return rows
  }

  it('ranks higher-is-better stats with best value as rank 1', () => {
    const rows = rank([
      { id: 1, val: 0.250 },
      { id: 2, val: 0.310 },
      { id: 3, val: 0.280 },
    ])
    expect(rows.find(r => r.id === 2)?.rank).toBe(1)
    expect(rows.find(r => r.id === 3)?.rank).toBe(2)
    expect(rows.find(r => r.id === 1)?.rank).toBe(3)
  })

  it('ranks lower-is-better stats with best value as rank 1', () => {
    const rows = rank([
      { id: 1, val: 4.50 },
      { id: 2, val: 2.10 },
      { id: 3, val: 3.00 },
    ], true)
    expect(rows.find(r => r.id === 2)?.rank).toBe(1)
    expect(rows.find(r => r.id === 3)?.rank).toBe(2)
    expect(rows.find(r => r.id === 1)?.rank).toBe(3)
  })

  it('gives tied values the same rank and skips the next rank (competition ranking)', () => {
    const rows = rank([
      { id: 1, val: 0.300 },
      { id: 2, val: 0.300 },
      { id: 3, val: 0.290 },
    ])
    expect(rows.find(r => r.id === 1)?.rank).toBe(1)
    expect(rows.find(r => r.id === 2)?.rank).toBe(1)
    expect(rows.find(r => r.id === 3)?.rank).toBe(3)
  })

  it('skips items with undefined or NaN values', () => {
    const rows = rank([
      { id: 1, val: 0.300 },
      { id: 2 },
      { id: 3, val: NaN },
      { id: 4, val: 0.250 },
    ])
    expect(rows.find(r => r.id === 1)?.rank).toBe(1)
    expect(rows.find(r => r.id === 4)?.rank).toBe(2)
    expect(rows.find(r => r.id === 2)?.rank).toBeUndefined()
    expect(rows.find(r => r.id === 3)?.rank).toBeUndefined()
  })
})
