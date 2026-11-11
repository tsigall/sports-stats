import { afterEach, expect, it, vi } from 'vitest'
import type { NflGame } from '../lib/nfl-api'
import { NFL_PREDICTION_MODEL_VERSION, evaluatePredictions, expectedHomeMargin, homeWinProbability, parseStoredPrediction, predictionInput, validProbability, type NflGamePrediction } from '../lib/nfl-predictions'
import { predictionStoreConfigured, readNflPredictions, saveNflPrediction } from '../lib/nfl-prediction-store'
import { nflRatings, normalCdf, type NflRatingsSnapshot } from '../lib/nfl-ratings'

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

const game: NflGame = {
  id: '401', date: '2026-09-25T23:00:00Z', home: 'Home', away: 'Away', homeId: '1', awayId: '2',
  homeAbbreviation: 'HOM', awayAbbreviation: 'AWY', completed: false, homeScore: null, awayScore: null,
  state: 'pre', status: 'Scheduled', broadcast: '',
}
const team = (id: string, abbreviation: string) => ({ id, abbreviation, wins: 2, losses: 1, ties: 0 })
const teams = new Map([['1', team('1', 'HOM')], ['2', team('2', 'AWY')]])
const ratings = new Map([['HOM', { rating: 3, sd: 2 }], ['AWY', { rating: -1, sd: 3 }]])
const snapshot = { homeFieldPoints: 1.5, marginSd: 13.5, generatedAt: '2026-09-23T00:00:00Z', week: 3 }
const input = predictionInput(game, 2026, teams, ratings, snapshot, new Date('2026-09-24T00:00:00Z'))!
const prediction: NflGamePrediction = {
  gameId: game.id, homeTeamId: game.homeId, awayTeamId: game.awayId,
  homeWinProbability: 0.7, modelVersion: NFL_PREDICTION_MODEL_VERSION, generatedAt: '2026-09-24T00:00:00Z', input,
}

it('turns rating difference, home field and rating uncertainty into a win probability', () => {
  expect(expectedHomeMargin(input)).toBeCloseTo(5.5)
  expect(homeWinProbability(input)).toBeCloseTo(normalCdf(5.5 / Math.sqrt(13.5 ** 2 + 2 ** 2 + 3 ** 2)))
  // Even teams: only home field separates them, and swapping the teams mirrors the probability.
  const even = { ...input, away: { ...input.away, rating: 3 } }
  expect(homeWinProbability(even)).toBeGreaterThan(0.5)
  const swapped = { ...input, home: input.away, away: input.home, homeFieldPoints: 0 }
  expect(homeWinProbability({ ...input, homeFieldPoints: 0 })! + homeWinProbability(swapped)!).toBeCloseTo(1)
  // More uncertain ratings pull the probability toward 50%.
  expect(homeWinProbability({ ...input, home: { ...input.home, ratingSd: 12 } })!).toBeLessThan(homeWinProbability(input)!)
  expect(homeWinProbability({ ...input, marginSd: 0, home: { ...input.home, ratingSd: 0 }, away: { ...input.away, ratingSd: 0 } })).toBeNull()
  for (const value of [-0.01, 1.01, NaN, Infinity, '0.6']) expect(validProbability(value)).toBe(false)
})

it('gives no home-field points at a neutral site', () => {
  const neutral = predictionInput({ ...game, neutralSite: true }, 2026, teams, ratings, snapshot, new Date('2026-09-24T00:00:00Z'))!
  expect(input.neutralSite).toBe(false)
  expect(neutral.neutralSite).toBe(true)
  expect(expectedHomeMargin(neutral)).toBeCloseTo(4)
  expect(homeWinProbability(neutral)!).toBeLessThan(homeWinProbability(input)!)
})

it('computes the normal CDF and reads ratings only for the matching season', () => {
  expect(normalCdf(0)).toBeCloseTo(0.5, 6)
  expect(normalCdf(1)).toBeCloseTo(0.8413447, 6)
  expect(normalCdf(-1.96)).toBeCloseTo(0.0249979, 6)
  const data = { season: 2026, teams: [{ team: 'LA', rating: 1, sd: 2 }, { team: 'WAS', rating: -1, sd: 2 }, { team: 'BUF', rating: NaN, sd: 2 }] } as NflRatingsSnapshot
  expect([...nflRatings(2026, data).keys()]).toEqual(['LAR', 'WSH'])
  expect(nflRatings(2025, data).size).toBe(0)
})

it('ignores stored predictions from any other model version', () => {
  expect(parseStoredPrediction(prediction)).toEqual(prediction)
  expect(parseStoredPrediction({ ...prediction, modelVersion: 'epa-baseline-v1' })).toBeNull()
  expect(parseStoredPrediction({ ...prediction, homeWinProbability: 1.2 })).toBeNull()
})

it('does not create a prediction input after kickoff or with a missing rating', () => {
  const before = new Date('2026-09-24')
  expect(predictionInput(game, 2026, teams, ratings, snapshot, new Date(game.date))).toBeNull()
  expect(predictionInput({ ...game, state: 'in' }, 2026, teams, ratings, snapshot, before)).toBeNull()
  expect(predictionInput({ ...game, status: 'Time TBD' }, 2026, teams, ratings, snapshot, before)).toBeNull()
  expect(predictionInput({ ...game, status: 'Time TBD' }, 2026, teams, ratings, snapshot, before, true)).not.toBeNull()
  expect(predictionInput(game, 2026, new Map([['1', team('1', 'HOM')]]), ratings, snapshot, before)).toBeNull()
  expect(predictionInput(game, 2026, teams, new Map([['HOM', { rating: 3, sd: 2 }]]), snapshot, before)).toBeNull()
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
