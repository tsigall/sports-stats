import { expect, it } from 'vitest'
import type { NflTeam } from '../lib/nfl-api'
import { parsePlayoffOddsSnapshot, playoffGame, simulatePlayoffOdds, validatePlayoffSlate, type PlayoffGame, type PlayoffOddsSnapshot } from '../lib/nfl-playoff-odds'
import { NFL_PREDICTION_MODEL_VERSION } from '../lib/nfl-predictions'

const teams: NflTeam[] = Array.from({ length: 32 }, (_, i) => {
  const conference = i < 16 ? 'AFC' : 'NFC'
  return {
    id: String(i), name: `Team ${i}`, abbreviation: `T${i}`, conference,
    division: `${conference} ${['East', 'North', 'South', 'West'][Math.floor((i % 16) / 4)]}`,
    playoffSeed: null, wins: 0, losses: 0, ties: 0, games: 0,
    pointsFor: null, pointsAgainst: null, margin: null, scored: null, allowed: null,
  }
})

/** First 17 rounds of a 32-team round robin: exactly 272 games and 17 per team. */
function seasonGames(): PlayoffGame[] {
  const slots = Array.from({ length: 32 }, (_, i) => i)
  const games: PlayoffGame[] = []
  for (let week = 0; week < 17; week++) {
    for (let match = 0; match < 16; match++) {
      const home = slots[match], away = slots[31 - match]
      games.push({
        id: `${week}-${match}`, date: `2027-01-${String(week + 1).padStart(2, '0')}T12:00:00Z`,
        homeId: String(home), awayId: String(away), completed: false,
        homeScore: null, awayScore: null, homeWinProbability: 0.5, input: null,
      })
    }
    slots.splice(1, 0, slots.pop()!)
  }
  return games
}

it('requires a complete season and reconciles real results with the standings', () => {
  const games = seasonGames()
  validatePlayoffSlate(teams, games, new Date('2026-09-23'), false)
  expect(() => validatePlayoffSlate(teams, games.slice(1), new Date('2026-09-23'), false)).toThrow('incomplete')
  expect(() => validatePlayoffSlate(teams, [{ ...games[0], homeWinProbability: null }, ...games.slice(1)], new Date('2026-09-23'), false)).toThrow('probability')
  const decided = [{ ...games[0], completed: true, homeScore: 24, awayScore: 17, homeWinProbability: null }, ...games.slice(1)]
  expect(() => validatePlayoffSlate(teams, decided, new Date('2026-09-23'), false)).toThrow('disagree')
  const updated = teams.map(team => team.id === games[0].homeId ? { ...team, wins: 1 } : team.id === games[0].awayId ? { ...team, losses: 1 } : team)
  validatePlayoffSlate(updated, decided, new Date('2026-09-23'), false)
})

it('keeps completed outcomes fixed and produces reproducible, reconciled fields', () => {
  const games = seasonGames()
  games[0] = { ...games[0], completed: true, homeScore: 21, awayScore: 0, homeWinProbability: null }
  games[1] = { ...games[1], homeWinProbability: 1 }
  games[2] = { ...games[2], homeWinProbability: 0 }
  const first = simulatePlayoffOdds(teams, games, 250, 42)
  expect(simulatePlayoffOdds(teams, games, 250, 42)).toEqual(first)
  expect(first).toHaveLength(32)
  expect(first.reduce((sum, row) => sum + row.projectedWins, 0)).toBeCloseTo(272)
  expect(first.reduce((sum, row) => sum + row.projectedLosses, 0)).toBeCloseTo(272)
  expect(first.reduce((sum, row) => sum + row.playoffPct, 0)).toBeCloseTo(1400)
  expect(first.reduce((sum, row) => sum + row.divisionPct, 0)).toBeCloseTo(800)
  expect(first.reduce((sum, row) => sum + row.oneSeedPct, 0)).toBeCloseTo(200)
  expect(first.every(row => Math.abs(row.projectedWins + row.projectedLosses - 17) < 1e-8
    && [row.playoffPct, row.divisionPct, row.oneSeedPct].every(value => value >= 0 && value <= 100))).toBe(true)
  expect(first.find(row => row.teamId === games[0].homeId)!.projectedWins).toBeGreaterThanOrEqual(1)
})

it('uses the explicit net-EPA fallback when all available tiebreakers remain tied', () => {
  const allTies = seasonGames().map(game => ({ ...game, completed: true, homeScore: 14, awayScore: 14, homeWinProbability: null }))
  const rated = teams.map((team, i) => ({ ...team, net: i / 100 }))
  const odds = simulatePlayoffOdds(rated, allTies, 1, 7)
  expect(odds.find(row => row.teamId === '31')).toMatchObject({ playoffPct: 100, divisionPct: 100, oneSeedPct: 100 })
  expect(odds.filter(row => row.playoffPct === 100)).toHaveLength(14)
})

it('uses head-to-head before EPA for tied division leaders', () => {
  let gaveUpWin = false
  const decided = seasonGames().map(game => {
    const ids = [game.homeId, game.awayId]
    let winner: string
    if (ids.includes('2') && ids.includes('3')) winner = '2'
    else if (ids.includes('2')) {
      if (!gaveUpWin && !ids.some(id => ['0', '1'].includes(id))) {
        winner = ids.find(id => id !== '2')!
        gaveUpWin = true
      } else winner = '2'
    } else if (ids.includes('3')) winner = '3'
    else if (ids.includes('0') || ids.includes('1')) winner = ids.find(id => id !== '0' && id !== '1') ?? game.homeId
    else winner = game.homeId
    return { ...game, completed: true, homeScore: winner === game.homeId ? 21 : 7,
      awayScore: winner === game.awayId ? 21 : 7, homeWinProbability: null }
  })
  expect(gaveUpWin).toBe(true)
  const rated = teams.map(team => ({ ...team, net: team.id === '3' ? 1 : team.id === '2' ? -1 : 0 }))
  const odds = simulatePlayoffOdds(rated, decided, 1, 7)
  expect(odds.find(row => row.teamId === '2')).toMatchObject({ projectedWins: 16, divisionPct: 100 })
  expect(odds.find(row => row.teamId === '3')).toMatchObject({ projectedWins: 16, divisionPct: 0 })
})

it('rejects malformed stored odds rather than displaying them', () => {
  const games = seasonGames()
  const snapshot: PlayoffOddsSnapshot = {
    version: 1, season: 2026, generatedAt: '2026-09-23T00:00:00Z', inputHash: 'abc', modelVersion: NFL_PREDICTION_MODEL_VERSION,
    epaSnapshotVersion: 1, epaThroughWeek: 2, simulations: 25_000, seed: 42,
    teams: teams.map(({ id, abbreviation, conference, division, wins, losses, ties }) => ({ id, abbreviation, conference, division, wins, losses, ties })),
    games, odds: simulatePlayoffOdds(teams, games, 1, 42),
  }
  expect(parsePlayoffOddsSnapshot(snapshot)).toEqual(snapshot)
  expect(parsePlayoffOddsSnapshot({ ...snapshot, odds: [{ ...snapshot.odds[0], playoffPct: 120 }, ...snapshot.odds.slice(1)] })).toBeNull()
  expect(parsePlayoffOddsSnapshot({ ...snapshot, odds: snapshot.odds.slice(1) })).toBeNull()
  expect(parsePlayoffOddsSnapshot({ ...snapshot, modelVersion: 'jev-1.13.0' })).toBeNull()
})

it('normalizes the season schedule without inventing a completed result', () => {
  const raw = {
    id: '1', date: '2026-09-24T00:00:00Z', homeId: '1', awayId: '2', home: 'One', away: 'Two',
    homeAbbreviation: 'ONE', awayAbbreviation: 'TWO', state: 'pre', status: 'Scheduled',
    completed: false, homeScore: null, awayScore: null, broadcast: '',
  }
  expect(playoffGame(raw, 0.7, null)).toMatchObject({ completed: false, homeScore: null, homeWinProbability: 0.7 })
  expect(playoffGame({ ...raw, completed: true, state: 'post', homeScore: '27', awayScore: '20' }, 0.7, null))
    .toMatchObject({ completed: true, homeScore: 27, awayScore: 20, homeWinProbability: null })
})
