import { afterEach, expect, it, vi } from 'vitest'
import type { NflGame } from '../lib/nfl-api'
import { NFL_PREDICTION_MODEL_VERSION, baselineHomeWinProbability, evaluatePredictions, parseStoredPrediction, predictionInput, validProbability, type NflGamePrediction } from '../lib/nfl-predictions'
import { predictionStoreConfigured, readNflPredictions, saveNflPrediction } from '../lib/nfl-prediction-store'
import type { NflEpaTeam } from '../lib/nfl-epa'

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

const game: NflGame = {
  id: '401', date: '2026-09-25T23:00:00Z', home: 'Home', away: 'Away', homeId: '1', awayId: '2',
  homeAbbreviation: 'HOM', awayAbbreviation: 'AWY', completed: false, homeScore: null, awayScore: null,
  state: 'pre', status: 'Scheduled', broadcast: '',
}
const team = (id: string, net: number): NflEpaTeam => ({
  id, name: id, abbreviation: id, conference: 'AFC', division: null, playoffSeed: null,
  wins: 2, losses: 1, ties: 0, games: 3, pointsFor: 70, pointsAgainst: 60,
  scored: 70 / 3, allowed: 20, margin: 10 / 3,
  offense: net, defense: 0, net, offSuccess: 0.45, defSuccess: 0.4,
  offPlays: 150, defPlays: 150, epaGames: 3,
})
const input = predictionInput(game, 2026, new Map([['1', team('1', 0.2)], ['2', team('2', 0.1)]]),
  { version: 1, throughWeek: 3 }, new Date('2026-09-24T00:00:00Z'))!
const prediction: NflGamePrediction = {
  gameId: game.id, homeTeamId: game.homeId, awayTeamId: game.awayId,
  homeWinProbability: 0.7, modelVersion: NFL_PREDICTION_MODEL_VERSION, generatedAt: '2026-09-24T00:00:00Z', input,
}

it('computes the baseline from net EPA difference and home field, and never from missing EPA', () => {
  expect(baselineHomeWinProbability(input)).toBeCloseTo(1 / (1 + Math.exp(-(0.17 + 4 * 0.1))))
  expect(baselineHomeWinProbability({ ...input, away: { ...input.away, netEpaPerPlay: 0.2 } })).toBeCloseTo(1 / (1 + Math.exp(-0.17)))
  expect(baselineHomeWinProbability({ ...input, home: { ...input.home, netEpaPerPlay: null } })).toBeNull()
  for (const value of [-0.01, 1.01, NaN, Infinity, '0.6']) expect(validProbability(value)).toBe(false)
})

it('ignores stored predictions from any other model version', () => {
  expect(parseStoredPrediction(prediction)).toEqual(prediction)
  expect(parseStoredPrediction({ ...prediction, modelVersion: 'jev-1.13.0' })).toBeNull()
  expect(parseStoredPrediction({ ...prediction, homeWinProbability: 1.2 })).toBeNull()
})

it('does not create a prediction input after kickoff or with missing real season stats', () => {
  const teams = new Map([['1', team('1', 0.2)], ['2', team('2', 0.1)]])
  expect(input.home.pointDifferentialPerGame).toBeCloseTo(10 / 3)
  expect(predictionInput(game, 2026, teams, { version: 1, throughWeek: 3 }, new Date(game.date))).toBeNull()
  expect(predictionInput({ ...game, state: 'in' }, 2026, teams, { version: 1, throughWeek: 3 }, new Date('2026-09-24'))).toBeNull()
  expect(predictionInput({ ...game, status: 'Time TBD' }, 2026, teams, { version: 1, throughWeek: 3 }, new Date('2026-09-24'))).toBeNull()
  expect(predictionInput({ ...game, status: 'Time TBD' }, 2026, teams, { version: 1, throughWeek: 3 }, new Date('2026-09-24'), true)).not.toBeNull()
  expect(predictionInput(game, 2026, new Map([['1', team('1', 0.2)]]), { version: 1, throughWeek: 3 }, new Date('2026-09-24'))).toBeNull()
})

it('scores only immutable, valid pregame predictions against completed non-tie outcomes', () => {
  const completed: NflGame = { ...game, completed: true, state: 'post', homeScore: '27', awayScore: '20' }
  const map = new Map([[game.id, prediction]])
  const metrics = evaluatePredictions([completed], map)
  expect(metrics.games).toBe(1)
  expect(metrics.brierScore).toBeCloseTo(0.09)
  expect(metrics.logLoss).toBeCloseTo(-Math.log(0.7))
  expect(metrics.accuracy).toBe(1)
  expect(metrics.calibration[0]).toMatchObject({ games: 1, homeWinRate: 1 })
  expect(evaluatePredictions([completed], new Map([[game.id, { ...prediction, generatedAt: game.date }]])).games).toBe(0)
  expect(evaluatePredictions([{ ...completed, homeScore: '20' }], map).games).toBe(0)
})

it('loads stored records and uses atomic NX writes', async () => {
  vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://redis.example.test')
  vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'token')
  const commands: unknown[][] = []
  let saved = false
  vi.stubGlobal('fetch', vi.fn(async (_url: string, options: RequestInit) => {
    const command = JSON.parse(String(options.body)) as unknown[]
    commands.push(command)
    const result = command[0] === 'MGET' ? [JSON.stringify(prediction), null]
      : command[0] === 'SET' && command[1] === 'nfl:prediction:v2:401' && saved ? null : 'OK'
    if (command[0] === 'SET' && command[1] === 'nfl:prediction:v2:401') saved = true
    return { ok: true, json: async () => ({ result }) }
  }))
  expect((await readNflPredictions(['401', '402'])).get('401')).toEqual(prediction)
  expect(commands[0]).toEqual(['MGET', 'nfl:prediction:v2:401', 'nfl:prediction:v2:402'])
  expect(await saveNflPrediction(prediction)).toBe(true)
  expect(await saveNflPrediction({ ...prediction, homeWinProbability: 0.1 })).toBe(false)
  expect(commands[1]).toEqual(['SET', 'nfl:prediction:v2:401', JSON.stringify(prediction), 'NX'])
})

it('accepts the credential pair injected by the Vercel Upstash integration', async () => {
  vi.stubEnv('KV_REST_API_URL', 'https://redis.example.test')
  vi.stubEnv('KV_REST_API_TOKEN', 'vercel-token')
  expect(predictionStoreConfigured()).toBe(true)
  const fetch = vi.fn(async (_url: string, options: RequestInit) => {
    expect(options.headers).toMatchObject({ Authorization: 'Bearer vercel-token' })
    return { ok: true, json: async () => ({ result: [null] }) }
  })
  vi.stubGlobal('fetch', fetch)
  expect(await readNflPredictions(['401'])).toEqual(new Map())
  expect(fetch).toHaveBeenCalledOnce()
})
