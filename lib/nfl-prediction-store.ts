import { parseStoredPrediction, type NflGamePrediction } from './nfl-predictions'

const key = (gameId: string) => `nfl:prediction:v1:${gameId}`
const lockKey = (gameId: string) => `nfl:prediction:lock:v1:${gameId}`

export function predictionStoreConfigured(): boolean {
  return Boolean(redisCredentials())
}

function redisCredentials(): { url: string; token: string } | null {
  if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
    return { url: process.env.UPSTASH_REDIS_REST_URL, token: process.env.UPSTASH_REDIS_REST_TOKEN }
  }
  if (process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN) {
    return { url: process.env.KV_REST_API_URL, token: process.env.KV_REST_API_TOKEN }
  }
  return null
}

export async function redisCommand<T>(args: (string | number)[]): Promise<T> {
  const credentials = redisCredentials()
  if (!credentials) throw new Error('Prediction store is not configured')
  const { url, token } = credentials
  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
  })
  if (!response.ok) throw new Error(`Prediction store returned ${response.status}`)
  const body: { result?: T; error?: string } = await response.json()
  if (body.error || !('result' in body)) throw new Error(`Prediction store command failed: ${body.error ?? 'invalid response'}`)
  return body.result as T
}

export async function readNflPredictions(gameIds: readonly string[]): Promise<Map<string, NflGamePrediction>> {
  const predictions = new Map<string, NflGamePrediction>()
  if (!gameIds.length) return predictions
  const rows = await redisCommand<(string | null)[]>(['MGET', ...gameIds.map(key)])
  if (!Array.isArray(rows) || rows.length !== gameIds.length) throw new Error('Prediction store returned an invalid MGET result')
  rows.forEach((row, index) => {
    if (typeof row !== 'string') return
    try {
      const prediction = parseStoredPrediction(JSON.parse(row))
      if (prediction?.gameId === gameIds[index]) predictions.set(gameIds[index], prediction)
    } catch { /* An invalid stored record is unavailable, never a fabricated probability. */ }
  })
  return predictions
}

/** The short-lived lock prevents overlapping cron requests from making duplicate model calls. */
export async function claimPrediction(gameId: string): Promise<boolean> {
  return await redisCommand<string | null>(['SET', lockKey(gameId), '1', 'NX', 'EX', 300]) === 'OK'
}

/** SET NX keeps the first pregame input and probability immutable. */
export async function saveNflPrediction(prediction: NflGamePrediction): Promise<boolean> {
  return await redisCommand<string | null>(['SET', key(prediction.gameId), JSON.stringify(prediction), 'NX']) === 'OK'
}
