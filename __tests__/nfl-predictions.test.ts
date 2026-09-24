import { afterEach, expect, it, vi } from 'vitest'
import type { NflGame } from '../lib/nfl-api'
import { baselineHomeWinProbability, evaluatePredictions, parseJevNoul, predictionInput, validProbability, type NflGamePrediction } from '../lib/nfl-predictions'
import { claimPrediction, predictionStoreConfigured, readNflPredictions, saveNflPrediction } from '../lib/nfl-prediction-store'
import type { NflEpaTeam } from '../lib/nfl-epa'
import { predictHomeWin } from '../lib/jev-nfl'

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
  homeWinProbability: 0.7, baselineHomeWinProbability: baselineHomeWinProbability(input),
  modelVersion: 'jev-1.13.0', generatedAt: '2026-09-24T00:00:00Z', input,
}

it('accepts only a typed, finite Jev Noul in the probability range', () => {
  expect(parseJevNoul({ model: 'jev-1.13.0', answers: { home_win: { type: 'noul', noul: 0 } } })).toEqual({ homeWinProbability: 0, modelVersion: 'jev-1.13.0' })
  expect(parseJevNoul({ model: 'jev-1.13.0', answers: { home_win: { type: 'noul', noul: 1 } } })?.homeWinProbability).toBe(1)
  for (const value of [-0.01, 1.01, NaN, Infinity, '0.6']) {
    expect(validProbability(value)).toBe(false)
    expect(parseJevNoul({ model: 'jev-1.13.0', answers: { home_win: { type: 'noul', noul: value } } })).toBeNull()
  }
  expect(parseJevNoul({ model: 'jev-1.13.0', answers: { home_win: { type: 'choice', confidence: 0.8 } } })).toBeNull()
})

it('uses the live Jev model alias and preserves the concrete response version', async () => {
  vi.stubEnv('TYPESAFE_API_KEY', 'test-key')
  const requests: unknown[] = []
  vi.stubGlobal('fetch', vi.fn(async (_url: string, options: RequestInit) => {
    requests.push(JSON.parse(String(options.body)))
    return { ok: true, json: async () => ({ model: 'jev-1.13.0', answers: { home_win: { type: 'noul', noul: 0.68 } } }) }
  }))
  expect(await predictHomeWin(input)).toEqual({ homeWinProbability: 0.68, modelVersion: 'jev-1.13.0' })
  expect(requests[0]).toMatchObject({ model: 'jev-latest', questions: { home_win: { type: 'noul' } } })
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
  const jev = evaluatePredictions([completed], map, 'jev')
  expect(jev.games).toBe(1)
  expect(jev.brierScore).toBeCloseTo(0.09)
  expect(jev.logLoss).toBeCloseTo(-Math.log(0.7))
  expect(jev.accuracy).toBe(1)
  expect(jev.calibration[0]).toMatchObject({ games: 1, homeWinRate: 1 })
  expect(evaluatePredictions([completed], map, 'baseline').brierScore).toBeCloseTo((1 - prediction.baselineHomeWinProbability!) ** 2)
  expect(evaluatePredictions([completed], new Map([[game.id, { ...prediction, generatedAt: game.date }]]), 'jev').games).toBe(0)
  expect(evaluatePredictions([{ ...completed, homeScore: '20' }], map, 'jev').games).toBe(0)
})

it('loads stored records and uses atomic NX writes and a short generation lock', async () => {
  vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://redis.example.test')
  vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'token')
  const commands: unknown[][] = []
  let saved = false
  vi.stubGlobal('fetch', vi.fn(async (_url: string, options: RequestInit) => {
    const command = JSON.parse(String(options.body)) as unknown[]
    commands.push(command)
    const result = command[0] === 'MGET' ? [JSON.stringify(prediction), null]
      : command[0] === 'SET' && command[1] === 'nfl:prediction:v1:401' && saved ? null : 'OK'
    if (command[0] === 'SET' && command[1] === 'nfl:prediction:v1:401') saved = true
    return { ok: true, json: async () => ({ result }) }
  }))
  expect((await readNflPredictions(['401', '402'])).get('401')).toEqual(prediction)
  expect(await claimPrediction('401')).toBe(true)
  expect(await saveNflPrediction(prediction)).toBe(true)
  expect(await saveNflPrediction({ ...prediction, homeWinProbability: 0.1 })).toBe(false)
  expect(commands[1]).toEqual(['SET', 'nfl:prediction:lock:v1:401', '1', 'NX', 'EX', 300])
  expect(commands[2]).toEqual(['SET', 'nfl:prediction:v1:401', JSON.stringify(prediction), 'NX'])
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
