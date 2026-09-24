import { nflSeason } from '@/lib/nfl-api'
import { predictionStoreConfigured } from '@/lib/nfl-prediction-store'
import { readPlayoffOddsHistory } from '@/lib/nfl-playoff-odds-store'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  if (!predictionStoreConfigured()) return Response.json({ error: 'Prediction store is not configured' }, { status: 503 })
  const requested = Number(new URL(request.url).searchParams.get('season'))
  const currentSeason = nflSeason()
  const season = Number.isInteger(requested) && requested >= 2026 && requested <= currentSeason ? requested : currentSeason
  try {
    const snapshots = await readPlayoffOddsHistory(season)
    return Response.json({ season, snapshots: snapshots.map((snapshot, index) => {
      const prior = snapshots[index + 1]
      const old = new Map(prior?.odds.map(row => [row.teamId, row.playoffPct]) ?? [])
      const movement = prior ? snapshot.odds.map(row => ({ teamId: row.teamId, delta: row.playoffPct - (old.get(row.teamId) ?? row.playoffPct) })) : []
      return {
        generatedAt: snapshot.generatedAt, inputHash: snapshot.inputHash, modelVersion: snapshot.modelVersion,
        epaThroughWeek: snapshot.epaThroughWeek, simulations: snapshot.simulations,
        largestPlayoffPctMovement: movement.length ? Math.max(...movement.map(row => Math.abs(row.delta))) : null,
        meanAbsolutePlayoffPctMovement: movement.length ? movement.reduce((sum, row) => sum + Math.abs(row.delta), 0) / movement.length : null,
      }
    }) }, { headers: { 'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=300' } })
  } catch (error) {
    console.error('NFL playoff odds history failed', error)
    return Response.json({ error: 'Playoff odds history unavailable' }, { status: 503 })
  }
}
