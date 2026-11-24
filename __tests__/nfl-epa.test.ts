import { expect, it } from 'vitest'
import { mergeNflEpa, nflEnteringRank, nflEpaSnapshot } from '../lib/nfl-epa'
import type { NflTeam } from '../lib/nfl-api'
const team = (abbreviation: string): NflTeam => ({ abbreviation, id: abbreviation, name: abbreviation, wins: 1, losses: 0, ties: 0, games: 1, division: null, playoffSeed: null, margin: 10, scored: 20, allowed: 10, pointsFor: 20, pointsAgainst: 10, conference: 'NFC' })
it('maps ESPN aliases and does not use last season stats for the current season', () => {
  const merged = mergeNflEpa([team('LAR'), team('WSH')], nflEpaSnapshot.season)
  expect(merged.every(t => t.net !== null && t.offPlays > 0)).toBe(true)
  expect(mergeNflEpa([team('LAR')], nflEpaSnapshot.season + 1)[0].net).toBeNull()
})
it('does not overwrite current season game counts or records with EPA coverage', () => {
  const current = { ...team('BUF'), wins: 3, games: 3 }
  const [merged] = mergeNflEpa([current], nflEpaSnapshot.season)
  expect(merged.games).toBe(3)
  expect(merged.wins).toBe(3)
  expect(merged.epaGames).toBe(nflEpaSnapshot.teams.find(t => t.team === 'BUF')?.games)
  expect(mergeNflEpa([current], nflEpaSnapshot.season + 1)[0]).toMatchObject({ games: 3, wins: 3, epaGames: 0 })
})
it('bundled snapshot balances offense and defense across the league', () => {
  const teams = nflEpaSnapshot.teams
  expect(teams).toHaveLength(32)
  expect(teams.reduce((sum, t) => sum + t.offPlays, 0)).toBe(teams.reduce((sum, t) => sum + t.defPlays, 0))
  const offense = teams.reduce((sum, t) => sum + (t.offense ?? 0) * t.offPlays, 0)
  const defense = teams.reduce((sum, t) => sum + (t.defense ?? 0) * t.defPlays, 0)
  expect(offense).toBeCloseTo(defense, 8)
})
it('bundled snapshot centers opponent-adjusted EPA on the league average', () => {
  const teams = nflEpaSnapshot.teams
  const plays = teams.reduce((sum, t) => sum + t.offPlays, 0)
  const raw = teams.reduce((sum, t) => sum + (t.offense ?? 0) * t.offPlays, 0) / plays
  expect(teams.every(t => Math.abs(t.adjNet - (t.adjOffense - t.adjDefense)) < 1e-12)).toBe(true)
  expect(teams.reduce((sum, t) => sum + t.adjOffense * t.offPlays, 0) / plays).toBeCloseTo(raw, 9)
  expect(teams.reduce((sum, t) => sum + t.adjDefense * t.defPlays, 0) / plays).toBeCloseTo(raw, 9)
})
it('merges adjusted values and leaves them unavailable for another season', () => {
  const [current] = mergeNflEpa([team('BUF')], nflEpaSnapshot.season)
  expect(current.adjNet).toBe(nflEpaSnapshot.teams.find(t => t.team === 'BUF')?.adjNet)
  expect(mergeNflEpa([team('BUF')], nflEpaSnapshot.season + 1)[0]).toMatchObject({ adjOffense: null, adjDefense: null, adjNet: null })
})
it('gives the rank entering a week, matching the current rank for the next week', () => {
  const { season, throughWeek, teams } = nflEpaSnapshot
  const current = [...teams].sort((a, b) => b.adjNet - a.adjNet).map(t => t.team)
  // Early-season snapshots have no entering ranks yet.
  const available = String(throughWeek + 1) in nflEpaSnapshot.enteringRanks
  expect(nflEnteringRank('LAR', season, throughWeek + 1)).toBe(available ? current.indexOf('LA') + 1 : null)
  expect(nflEnteringRank('WSH', season, throughWeek + 1)).toBe(available ? current.indexOf('WAS') + 1 : null)
  expect(nflEnteringRank('BUF', season, 1)).toBeNull()
  expect(nflEnteringRank('BUF', season, throughWeek + 2)).toBeNull()
  expect(nflEnteringRank('BUF', season + 1, throughWeek + 1)).toBeNull()
})
