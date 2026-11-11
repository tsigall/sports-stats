import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { simulateSeason, type SimTeam } from '../lib/nfl-playoff-odds'

/**
 * Step 2 of the playoff-odds backtest (see scripts/nfl_backtest.py). It runs the site's
 * own simulator on past seasons and is skipped unless NFL_BACKTEST_DIR points at a folder
 * that holds season-inputs.json. Nothing here reads the network or the repository data.
 */
interface SeasonInput {
  model: string; season: number; asof: number; playoffTeams: number; teams: SimTeam[]
  games: { homeId: string; awayId: string; completed: boolean; homeScore: number | null; awayScore: number | null; expectedHomeMargin: number | null }[]
}
const dir = process.env.NFL_BACKTEST_DIR
const simulations = Number(process.env.NFL_BACKTEST_SIMULATIONS) || 5000

it.skipIf(!dir || !existsSync(join(dir, 'season-inputs.json')))('simulates past seasons for the backtest', () => {
  const inputs: SeasonInput[] = JSON.parse(readFileSync(join(dir!, 'season-inputs.json'), 'utf8'))
  const output = inputs.map(input => ({
    model: input.model, season: input.season, asof: input.asof,
    // The seed depends only on the season and week, so every model faces the same random draws.
    odds: simulateSeason(input.teams, input.games, simulations, input.season * 100 + input.asof, undefined, input.playoffTeams),
  }))
  writeFileSync(join(dir!, 'season-odds.json'), JSON.stringify(output))
  expect(output).toHaveLength(inputs.length)
}, 3_600_000)
