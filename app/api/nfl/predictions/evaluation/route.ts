import { fetchNflWeek, nflSeason } from '@/lib/nfl-api'
import { evaluatePredictions } from '@/lib/nfl-predictions'
import { predictionStoreConfigured, readNflPredictions } from '@/lib/nfl-prediction-store'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(request: Request) {
  if (!predictionStoreConfigured()) return Response.json({ error: 'Prediction store is not configured' }, { status: 503 })
  const requested = Number(new URL(request.url).searchParams.get('season'))
  const currentSeason = nflSeason()
  const season = Number.isInteger(requested) && requested >= 2026 && requested <= currentSeason ? requested : currentSeason
  try {
    const slates = await Promise.all(Array.from({ length: 18 }, (_, index) => fetchNflWeek(season, index + 1)))
    const completed = slates.flatMap(slate => slate.games.filter(game => game.completed))
    const predictions = await readNflPredictions(completed.map(game => game.id))
    // Compare on identical games with both model and baseline probabilities.
    const paired = new Map([...predictions].filter(([, prediction]) => prediction.baselineHomeWinProbability !== null))
    return Response.json({
      season, completedGames: completed.length,
      paired: { jev: evaluatePredictions(completed, paired, 'jev'), baseline: evaluatePredictions(completed, paired, 'baseline') },
      allJev: evaluatePredictions(completed, predictions, 'jev'),
    }, { headers: { 'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=300' } })
  } catch (error) {
    console.error('NFL prediction evaluation failed', error)
    return Response.json({ error: 'Prediction evaluation unavailable' }, { status: 503 })
  }
}
