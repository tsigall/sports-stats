import { describe, expect, it } from 'vitest'
import type { NflGame } from '../lib/nfl-api'
import { nflEpaSnapshot } from '../lib/nfl-epa'
import { nflLuck, nflPostgameModel, nflPostgameProbabilities, postgameHomeWinProbability } from '../lib/nfl-postgame'

const summary = { home: 'LA', away: 'WAS', neutral: false, homeEpa: 0.2, awayEpa: -0.05 }
const game: NflGame = {
  id: '401', date: '2026-11-22T18:00:00Z', home: 'Los Angeles Rams', away: 'Washington Commanders', homeId: '14', awayId: '28',
  homeAbbreviation: 'LAR', awayAbbreviation: 'WSH', homeScore: '20', awayScore: '23', state: 'post', completed: true, status: 'Final', broadcast: '',
}

describe('postgame win expectancy', () => {
  it('is symmetric: the home and away chances add to one', () => {
    const home = postgameHomeWinProbability(summary)
    const away = postgameHomeWinProbability({ ...summary, homeEpa: summary.awayEpa, awayEpa: summary.homeEpa, neutral: true })
    expect(home).toBeGreaterThan(0.5)
    const neutral = postgameHomeWinProbability({ ...summary, neutral: true })
    expect(neutral + away).toBeCloseTo(1, 12)
    expect(postgameHomeWinProbability({ ...summary, homeEpa: 0, awayEpa: 0, neutral: true })).toBe(0.5)
  })

  it('gives home field only away from neutral sites', () => {
    const even = { ...summary, homeEpa: 0.1, awayEpa: 0.1 }
    expect(postgameHomeWinProbability(even)).toBeCloseTo(1 / (1 + Math.exp(-nflPostgameModel.coefficients.home)), 12)
    expect(postgameHomeWinProbability({ ...even, neutral: true })).toBe(0.5)
  })

  it('maps ESPN games to snapshot games by season, week and teams, and skips unmatched or unfinished games', () => {
    const data = { season: 2026, games: { '2026_12_WAS_LA': summary } }
    const result = nflPostgameProbabilities([game, { ...game, id: 'live', completed: false, state: 'in' }], 2026, 2, 12, data)
    expect([...result.keys()]).toEqual(['401'])
    expect(result.get('401')).toBeCloseTo(postgameHomeWinProbability(summary), 12)
    expect(nflPostgameProbabilities([game], 2026, 2, 11, data).size).toBe(0)
    expect(nflPostgameProbabilities([game], 2025, 2, 12, data).size).toBe(0)
    expect(nflPostgameProbabilities([game], 2026, 3, 12, data).size).toBe(0)
  })
})

describe('luck', () => {
  const games = {
    a: { ...summary, homeScore: 20, awayScore: 23 },
    b: { ...summary, home: 'WAS', away: 'LA', homeScore: 17, awayScore: 17 },
  }

  it('is wins minus earned wins, counts a tie as half, and sums to zero', () => {
    const luck = nflLuck(2026, { season: 2026, games })
    expect(luck.get('LAR')).toBeCloseTo(0.5 - postgameHomeWinProbability(games.a) - (1 - postgameHomeWinProbability(games.b)), 12)
    expect(luck.get('LAR')! + luck.get('WSH')!).toBeCloseTo(0, 12)
  })

  it('is unavailable for another season or when any score is missing', () => {
    expect(nflLuck(2025, { season: 2026, games }).size).toBe(0)
    expect(nflLuck(2026, { season: 2026, games: { ...games, c: summary } }).size).toBe(0)
  })

  it('covers all 32 teams in the saved snapshot, with wins that match its games', () => {
    const luck = nflLuck(nflEpaSnapshot.season)
    expect(luck.size).toBe(32)
    expect([...luck.values()].reduce((sum, value) => sum + value, 0)).toBeCloseTo(0, 9)
  })
})
