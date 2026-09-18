import { expect, it } from 'vitest'
import { mergeNflEpa, nflEpaSnapshot } from '../lib/nfl-epa'
import type { NflTeam } from '../lib/nfl-api'
const team = (abbreviation: string) => ({ abbreviation, id: abbreviation, name: abbreviation, wins: 1, losses: 0, ties: 0, games: 1, margin: 10, scored: 20, allowed: 10, pointsFor: 20, pointsAgainst: 10, conference: 'NFC' }) as NflTeam
it('maps ESPN aliases and does not use last season stats for the current season', () => {
  const merged = mergeNflEpa([team('LAR'), team('WSH')], nflEpaSnapshot.season)
  expect(merged.every(t => t.net !== null && t.offPlays > 0)).toBe(true)
  expect(mergeNflEpa([team('LAR')], nflEpaSnapshot.season + 1)[0].net).toBeNull()
})
it('bundled snapshot balances offense and defense across the league', () => {
  const teams = nflEpaSnapshot.teams
  expect(teams).toHaveLength(32)
  expect(teams.reduce((sum, t) => sum + t.offPlays, 0)).toBe(teams.reduce((sum, t) => sum + t.defPlays, 0))
  const offense = teams.reduce((sum, t) => sum + (t.offense ?? 0) * t.offPlays, 0)
  const defense = teams.reduce((sum, t) => sum + (t.defense ?? 0) * t.defPlays, 0)
  expect(offense).toBeCloseTo(defense, 8)
})
