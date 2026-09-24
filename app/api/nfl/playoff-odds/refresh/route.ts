import { createHash } from 'node:crypto'
import { fetchNflRegularSeason, fetchNflStandings, nflSeason } from '@/lib/nfl-api'
import { mergeNflEpa, nflEpaSnapshot } from '@/lib/nfl-epa'
import { predictHomeWin } from '@/lib/jev-nfl'
import { claimPlayoffRefresh, readPlayoffOdds, releasePlayoffRefresh, savePlayoffOdds } from '@/lib/nfl-playoff-odds-store'
import { predictionStoreConfigured, readNflPredictions } from '@/lib/nfl-prediction-store'
import { predictionInput, type PredictionInput } from '@/lib/nfl-predictions'
import { PLAYOFF_ODDS_VERSION, PLAYOFF_SIMULATIONS, playoffGame, simulatePlayoffOdds, validatePlayoffSlate, type PlayoffGame, type PlayoffOddsSnapshot } from '@/lib/nfl-playoff-odds'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

async function predictWithRetry(input: PredictionInput) {
  for (let attempt = 0; ; attempt++) {
    try { return await predictHomeWin(input) }
    catch (error) {
      if (attempt >= 2 || !/returned (429|5\d\d)|fetch failed|timeout/i.test(String(error))) throw error
      await new Promise(resolve => setTimeout(resolve, 500 * 2 ** attempt))
    }
  }
}

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET || request.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!process.env.TYPESAFE_API_KEY || !predictionStoreConfigured()) {
    return Response.json({ error: 'Jev or prediction store is not configured' }, { status: 503 })
  }
  const season = nflSeason()
  if (nflEpaSnapshot.season !== season) return Response.json({ error: 'Current-season EPA data is unavailable' }, { status: 503 })
  if (!await claimPlayoffRefresh(season)) return Response.json({ season, status: 'Refresh already running' }, { status: 409 })
  try {
    const now = new Date()
    const [standings, schedule] = await Promise.all([fetchNflStandings(season), fetchNflRegularSeason(season)])
    const teams = mergeNflEpa(standings, season)
    const byId = new Map(teams.map(team => [team.id, team]))
    const inputs = new Map(schedule.flatMap(game => {
      if (game.completed) return []
      const input = predictionInput(game, season, byId, nflEpaSnapshot, now, true)
      return input ? [[game.id, input] as const] : []
    }))
    const preflight = schedule.map(game => playoffGame(game, game.completed ? null : 0.5, inputs.get(game.id) ?? null))
    validatePlayoffSlate(teams, preflight, now)

    const fingerprint = JSON.stringify({
      version: PLAYOFF_ODDS_VERSION, season, model: process.env.TYPESAFE_MODEL || 'jev-latest',
      epaSnapshotVersion: nflEpaSnapshot.version, epaThroughWeek: nflEpaSnapshot.throughWeek,
      teams: teams.map(team => [team.id, team.wins, team.losses, team.ties, team.net, team.offense, team.defense,
        team.offSuccess, team.defSuccess, team.scored, team.allowed, team.margin, team.epaGames]),
      games: schedule.map(game => [game.id, game.date, game.homeId, game.awayId, game.completed, game.homeScore, game.awayScore]),
    })
    const inputHash = createHash('sha256').update(fingerprint).digest('hex')
    const previous = await readPlayoffOdds(season)
    const upcoming = schedule.filter(game => !game.completed)
    const probe = upcoming.length ? await predictWithRetry(inputs.get(upcoming[0].id)!) : null
    if (previous?.inputHash === inputHash && previous.modelVersion === (probe?.modelVersion ?? 'season-complete')) {
      return Response.json({ season, status: 'unchanged', generatedAt: previous.generatedAt })
    }

    const canonical = await readNflPredictions(upcoming.map(game => game.id))
    const probabilities = new Map<string, number>()
    const modelVersion = probe?.modelVersion ?? 'season-complete'
    for (let index = 0; index < upcoming.length; index += 8) {
      await Promise.all(upcoming.slice(index, index + 8).map(async game => {
        const input = inputs.get(game.id)!
        const stored = canonical.get(game.id)
        if (stored?.modelVersion === modelVersion && JSON.stringify(stored.input) === JSON.stringify(input)) {
          probabilities.set(game.id, stored.homeWinProbability)
          return
        }
        const result = game.id === upcoming[0].id ? probe! : await predictWithRetry(input)
        if (result.modelVersion !== modelVersion) throw new Error('Jev model changed during playoff odds refresh')
        probabilities.set(game.id, result.homeWinProbability)
      }))
    }
    const games: PlayoffGame[] = schedule.map(game => playoffGame(game, probabilities.get(game.id) ?? null, inputs.get(game.id) ?? null))
    validatePlayoffSlate(teams, games, now)
    const seed = parseInt(createHash('sha256').update(`${inputHash}:${modelVersion}:${PLAYOFF_ODDS_VERSION}`).digest('hex').slice(0, 8), 16)
    const snapshot: PlayoffOddsSnapshot = {
      version: PLAYOFF_ODDS_VERSION, season, generatedAt: new Date().toISOString(), inputHash, modelVersion,
      epaSnapshotVersion: nflEpaSnapshot.version, epaThroughWeek: nflEpaSnapshot.throughWeek,
      simulations: PLAYOFF_SIMULATIONS, seed,
      teams: teams.map(({ id, abbreviation, conference, division, wins, losses, ties }) => ({ id, abbreviation, conference, division, wins, losses, ties })),
      games, odds: simulatePlayoffOdds(teams, games, PLAYOFF_SIMULATIONS, seed),
    }
    await savePlayoffOdds(snapshot)
    return Response.json({ season, status: 'generated', games: games.length, modeled: upcoming.length, simulations: snapshot.simulations, modelVersion })
  } catch (error) {
    console.error('NFL playoff odds refresh failed', error)
    return Response.json({ error: 'Playoff odds refresh failed' }, { status: 503 })
  } finally {
    await releasePlayoffRefresh(season).catch(error => console.error('Could not release playoff odds lock', error))
  }
}
