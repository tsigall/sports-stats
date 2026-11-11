import { fetchNflStandings, fetchNflWeek, nflSeason } from '@/lib/nfl-api'
import { nflRatings, nflRatingsSnapshot } from '@/lib/nfl-ratings'
import { NFL_PREDICTION_MODEL_VERSION, homeWinProbability, predictionInput, type NflGamePrediction } from '@/lib/nfl-predictions'
import { predictionStoreConfigured, readNflPredictions, saveNflPrediction } from '@/lib/nfl-prediction-store'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET || request.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!predictionStoreConfigured()) {
    return Response.json({ error: 'Prediction store is not configured' }, { status: 503 })
  }
  try {
    const season = nflSeason()
    const [slate, standings] = await Promise.all([fetchNflWeek(season), fetchNflStandings(season)])
    const ratings = nflRatings(season)
    if (slate.season !== season || slate.seasonType !== 2 || nflRatingsSnapshot.modelVersion !== NFL_PREDICTION_MODEL_VERSION || ratings.size !== 32) {
      return Response.json({ season, generated: 0, skipped: slate.games.length, reason: 'Regular-season data unavailable' })
    }
    const teams = new Map(standings.map(team => [team.id, team]))
    const existing = await readNflPredictions(slate.games.map(game => game.id))
    const inputs = slate.games.flatMap(game => {
      if (existing.has(game.id)) return []
      const input = predictionInput(game, season, teams, ratings, nflRatingsSnapshot)
      return input ? [input] : []
    })
    let generated = 0, skipped = slate.games.length - inputs.length
    for (const input of inputs) {
      const probability = homeWinProbability(input)
      if (probability === null) { skipped++; continue }
      const prediction: NflGamePrediction = {
        gameId: input.gameId, homeTeamId: input.home.id, awayTeamId: input.away.id,
        homeWinProbability: probability, modelVersion: NFL_PREDICTION_MODEL_VERSION,
        generatedAt: new Date().toISOString(), input,
      }
      // SET NX keeps the first pregame value; a second run for the same game is a no-op.
      if (await saveNflPrediction(prediction)) generated++
      else skipped++
    }
    return Response.json({ season, week: slate.week, generated, skipped, modelVersion: NFL_PREDICTION_MODEL_VERSION })
  } catch (error) {
    console.error('NFL prediction refresh failed', error)
    return Response.json({ error: 'Prediction refresh failed' }, { status: 503 })
  }
}
