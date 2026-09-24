import { redisCommand } from './nfl-prediction-store'
import { parsePlayoffOddsSnapshot, type PlayoffOddsSnapshot } from './nfl-playoff-odds'

const latestKey = (season: number) => `nfl:playoff-odds:latest:v1:${season}`
const historyKey = (season: number) => `nfl:playoff-odds:history:v1:${season}`
const snapshotKey = (season: number, hash: string, model: string) => `nfl:playoff-odds:v1:${season}:${hash}:${model}`
const lockKey = (season: number) => `nfl:playoff-odds:lock:v1:${season}`

export async function readPlayoffOdds(season: number): Promise<PlayoffOddsSnapshot | null> {
  const key = await redisCommand<string | null>(['GET', latestKey(season)])
  if (!key || !key.startsWith(`nfl:playoff-odds:v1:${season}:`)) return null
  const raw = await redisCommand<string | null>(['GET', key])
  if (!raw) return null
  try {
    const snapshot = parsePlayoffOddsSnapshot(JSON.parse(raw))
    return snapshot?.season === season ? snapshot : null
  } catch { return null }
}

export async function readPlayoffOddsHistory(season: number, limit = 10): Promise<PlayoffOddsSnapshot[]> {
  const keys = await redisCommand<string[]>(['ZREVRANGE', historyKey(season), 0, limit - 1])
  if (!Array.isArray(keys) || !keys.length) return []
  const rows = await redisCommand<(string | null)[]>(['MGET', ...keys])
  if (!Array.isArray(rows) || rows.length !== keys.length) throw new Error('Invalid playoff odds history')
  return rows.flatMap(row => {
    if (!row) return []
    try {
      const parsed = parsePlayoffOddsSnapshot(JSON.parse(row))
      return parsed?.season === season ? [parsed] : []
    } catch { return [] }
  })
}

export async function claimPlayoffRefresh(season: number): Promise<boolean> {
  return await redisCommand<string | null>(['SET', lockKey(season), '1', 'NX', 'EX', 600]) === 'OK'
}

export async function releasePlayoffRefresh(season: number): Promise<void> {
  await redisCommand(['DEL', lockKey(season)])
}

/** Publish the pointer only after the immutable, complete snapshot has been written. */
export async function savePlayoffOdds(snapshot: PlayoffOddsSnapshot): Promise<void> {
  const key = snapshotKey(snapshot.season, snapshot.inputHash, snapshot.modelVersion)
  await redisCommand(['SET', key, JSON.stringify(snapshot), 'NX'])
  await redisCommand(['ZADD', historyKey(snapshot.season), 'NX', Date.parse(snapshot.generatedAt), key])
  await redisCommand(['SET', latestKey(snapshot.season), key])
}
