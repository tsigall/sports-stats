import { fetchNflStandings, fetchNflWeek, nflSeason } from '@/lib/nfl-api'
import { mergeNflEpa, nflEpaSnapshot } from '@/lib/nfl-epa'
import { predictHomeWin } from '@/lib/jev-nfl'
import { baselineHomeWinProbability, predictionInput, type NflGamePrediction } from '@/lib/nfl-predictions'
import { claimPrediction, predictionStoreConfigured, readNflPredictions, saveNflPrediction } from '@/lib/nfl-prediction-store'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET || request.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!process.env.TYPESAFE_API_KEY || !predictionStoreConfigured()) {
    return Response.json({ error: 'Jev or prediction store is not configured' }, { status: 503 })
  }
  try {
    const season = nflSeason()
    const [slate, standings] = await Promise.all([fetchNflWeek(season), fetchNflStandings(season)])
    if (slate.season !== season || slate.seasonType !== 2 || nflEpaSnapshot.season !== season) {
      return Response.json({ season, generated: 0, skipped: slate.games.length, reason: 'Regular-season data unavailable' })
    }
    const teams = new Map(mergeNflEpa(standings, season).map(team => [team.id, team]))
    const existing = await readNflPredictions(slate.games.map(game => game.id))
    const inputs = slate.games.flatMap(game => {
      if (existing.has(game.id)) return []
      const input = predictionInput(game, season, teams, nflEpaSnapshot)
      return input ? [input] : []
    })
    let generated = 0, failed = 0, skipped = slate.games.length - inputs.length
    // Bound concurrent Jev calls and Redis writes within a single scheduled invocation.
    for (let index = 0; index < inputs.length; index += 4) {
      await Promise.all(inputs.slice(index, index + 4).map(async input => {
        try {
          if (!await claimPrediction(input.gameId)) { skipped++; return }
          const result = await predictHomeWin(input)
          const generatedAt = new Date().toISOString()
          if (Date.parse(generatedAt) >= Date.parse(input.kickoff)) { skipped++; return }
          const prediction: NflGamePrediction = {
            gameId: input.gameId, homeTeamId: input.home.id, awayTeamId: input.away.id,
            homeWinProbability: result.homeWinProbability,
            baselineHomeWinProbability: baselineHomeWinProbability(input),
            modelVersion: result.modelVersion, generatedAt, input,
          }
          if (await saveNflPrediction(prediction)) generated++
          else skipped++
        } catch (error) {
          console.error('NFL prediction generation failed', input.gameId, error)
          failed++
        }
      }))
    }
    return Response.json({ season, week: slate.week, generated, skipped, failed }, { status: failed ? 503 : 200 })
  } catch (error) {
    console.error('NFL prediction refresh failed', error)
    return Response.json({ error: 'Prediction refresh failed' }, { status: 503 })
  }
}
