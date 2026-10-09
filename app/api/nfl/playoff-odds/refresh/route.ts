import { createHash } from 'node:crypto'
import { fetchNflRegularSeason, fetchNflStandings, nflSeason } from '@/lib/nfl-api'
import { mergeNflEpa, nflEpaSnapshot } from '@/lib/nfl-epa'
import { claimPlayoffRefresh, readPlayoffOdds, releasePlayoffRefresh, savePlayoffOdds } from '@/lib/nfl-playoff-odds-store'
import { predictionStoreConfigured } from '@/lib/nfl-prediction-store'
import { NFL_PREDICTION_MODEL_VERSION, baselineHomeWinProbability, predictionInput } from '@/lib/nfl-predictions'
import { PLAYOFF_ODDS_VERSION, PLAYOFF_SIMULATIONS, playoffGame, simulatePlayoffOdds, validatePlayoffSlate, type PlayoffGame, type PlayoffOddsSnapshot } from '@/lib/nfl-playoff-odds'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET || request.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!predictionStoreConfigured()) {
    return Response.json({ error: 'Prediction store is not configured' }, { status: 503 })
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
    const games: PlayoffGame[] = schedule.map(game => {
      const input = inputs.get(game.id) ?? null
      return playoffGame(game, input ? baselineHomeWinProbability(input) : null, input)
    })
    validatePlayoffSlate(teams, games, now)

    const modelVersion = NFL_PREDICTION_MODEL_VERSION
    const fingerprint = JSON.stringify({
      version: PLAYOFF_ODDS_VERSION, season, model: modelVersion,
      epaSnapshotVersion: nflEpaSnapshot.version, epaThroughWeek: nflEpaSnapshot.throughWeek,
      teams: teams.map(team => [team.id, team.wins, team.losses, team.ties, team.net, team.offense, team.defense,
        team.offSuccess, team.defSuccess, team.scored, team.allowed, team.margin, team.epaGames]),
      games: schedule.map(game => [game.id, game.date, game.homeId, game.awayId, game.completed, game.homeScore, game.awayScore]),
    })
    const inputHash = createHash('sha256').update(fingerprint).digest('hex')
    const previous = await readPlayoffOdds(season)
    if (previous?.inputHash === inputHash) {
      return Response.json({ season, status: 'unchanged', generatedAt: previous.generatedAt })
    }
    const seed = parseInt(createHash('sha256').update(`${inputHash}:${modelVersion}:${PLAYOFF_ODDS_VERSION}`).digest('hex').slice(0, 8), 16)
    const snapshot: PlayoffOddsSnapshot = {
      version: PLAYOFF_ODDS_VERSION, season, generatedAt: new Date().toISOString(), inputHash, modelVersion,
      epaSnapshotVersion: nflEpaSnapshot.version, epaThroughWeek: nflEpaSnapshot.throughWeek,
      simulations: PLAYOFF_SIMULATIONS, seed,
      teams: teams.map(({ id, abbreviation, conference, division, wins, losses, ties }) => ({ id, abbreviation, conference, division, wins, losses, ties })),
      games, odds: simulatePlayoffOdds(teams, games, PLAYOFF_SIMULATIONS, seed),
    }
    await savePlayoffOdds(snapshot)
    return Response.json({ season, status: 'generated', games: games.length, modeled: inputs.size, simulations: snapshot.simulations, modelVersion })
  } catch (error) {
    console.error('NFL playoff odds refresh failed', error)
    return Response.json({ error: 'Playoff odds refresh failed' }, { status: 503 })
  } finally {
    await releasePlayoffRefresh(season).catch(error => console.error('Could not release playoff odds lock', error))
  }
}
