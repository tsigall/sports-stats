import { expect, it } from 'vitest'
import type { NflGame, NflTeamWeek } from '../lib/nfl-api'
import type { PredictionInput } from '../lib/nfl-predictions'
import { gameOutcome, gameTier, projectedRecord, projectedTotal, projectGame, teamScheduleRows, type TeamScheduleRow } from '../lib/nfl-team-schedule'

const game = (id: string, homeId: string, awayId: string, score?: [string, string], extra: Partial<NflGame> = {}): NflGame => ({
  id, date: '2026-09-13T17:00:00Z', home: homeId, away: awayId, homeId, awayId, homeAbbreviation: homeId, awayAbbreviation: awayId,
  completed: !!score, homeScore: score?.[0] ?? null, awayScore: score?.[1] ?? null, state: score ? 'post' : 'pre', status: '', broadcast: '', ...extra,
})
const input = (home: number, away: number, neutralSite = false): PredictionInput => ({
  version: 2, season: 2026, gameId: 'g', kickoff: '', neutralSite, homeFieldPoints: 1, marginSd: 13.5, ratingsGeneratedAt: '', ratingsWeek: 1,
  home: { id: 'H', abbreviation: 'H', wins: 0, losses: 0, ties: 0, rating: home, ratingSd: 2 },
  away: { id: 'A', abbreviation: 'A', wins: 0, losses: 0, ties: 0, rating: away, ratingSd: 2 },
})

it('projects a regressed total from scoring, and nothing before games are played', () => {
  const average = { games: 10, pointsFor: 220, pointsAgainst: 220 }
  const shootout = { games: 10, pointsFor: 300, pointsAgainst: 300 }
  const league = [average, { games: 10, pointsFor: 220, pointsAgainst: 220 }]
  expect(projectedTotal(average, average, league)).toBeCloseTo(44)
  expect(projectedTotal(shootout, average, league)).toBeCloseTo(44 + 160 / 26)
  expect(projectedTotal(average, average, [{ games: 0, pointsFor: 0, pointsAgainst: 0 }])).toBeNull()
})

it('keeps the projected score on the same side as the win chance, winner first and never tied', () => {
  const home = projectGame(input(6, 0), 'H', 44)!, away = projectGame(input(6, 0), 'A', 44)!
  expect(home).toMatchObject({ win: true, score: [26, 19] })
  expect(away).toMatchObject({ win: false, score: [26, 19] })
  expect(home.probability + away.probability).toBeCloseTo(1)
  expect(projectGame(input(0.1, 0, true), 'H', 44)!.score).toEqual([23, 22])
  expect(projectGame(input(6, 0), 'H', null)).toMatchObject({ win: true, score: null })
})

it('replaces projections with results and runs the record through ties', () => {
  const schedule: NflTeamWeek[] = [
    { week: 1, game: game('a', 'H', 'A', ['20', '17']) },
    { week: 2, game: game('b', 'X', 'H', ['24', '24']) },
    { week: 3, game: null },
    { week: 4, game: game('c', 'X', 'H', undefined, { neutralSite: true }) },
  ]
  const rows = teamScheduleRows(schedule, 'H', new Set(['H', 'A']), () => ({ probability: 0.6, win: true, score: [24, 20] }))
  expect(rows[0]).toMatchObject({ site: 'Home', division: true, result: { outcome: 'W', high: 20, low: 17 }, projection: null, record: { wins: 1, losses: 0, ties: 0 } })
  expect(rows[1]).toMatchObject({ site: 'Away', division: false, result: { outcome: 'T' }, record: { wins: 1, losses: 0, ties: 1 } })
  expect(rows[2]).toEqual({ week: 3, game: null })
  expect(rows[3]).toMatchObject({ site: 'Neutral', result: null, record: null, projection: { probability: 0.6 } })
  const games = rows.filter((row): row is TeamScheduleRow => row.game !== null)
  expect(projectedRecord(games)).toEqual({ wins: 2, losses: 0, ties: 1 })
  // A game with no result and no projection is never counted as a loss.
  expect(projectedRecord(games.map(row => ({ ...row, projection: null })))).toBeNull()
  expect(projectedRecord([])).toBeNull()
})

it('does not treat a missing score as a result', () => {
  expect(gameOutcome(game('a', 'H', 'A', ['20', '17']), 'A')).toEqual({ outcome: 'L', high: 20, low: 17 })
  expect(gameOutcome({ ...game('a', 'H', 'A', ['20', '17']), awayScore: null }, 'H')).toBeNull()
  expect(gameOutcome(game('a', 'H', 'A'), 'H')).toBeNull()
})

it('makes the same opponent a higher tier on the road', () => {
  expect([gameTier(8, 'Home'), gameTier(8, 'Neutral'), gameTier(8, 'Away')]).toEqual(['B', 'A', 'A'])
  expect([gameTier(19, 'Home'), gameTier(19, 'Away'), gameTier(20, 'Away'), gameTier(null, 'Home')]).toEqual([null, 'B', null, null])
})
