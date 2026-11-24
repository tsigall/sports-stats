import { expect, it } from 'vitest'
import { nflEpaSnapshot } from '../lib/nfl-epa'
import { formatScouting, nflScoutingReport, nflScoutingSnapshot, type NflScoutingSide } from '../lib/nfl-scouting'

const side = (overrides: Partial<NflScoutingSide>): NflScoutingSide => ({
  epa: null, passEpa: null, rushEpa: null, success: null, explosive: null, passSuccess: null, rushSuccess: null, anya: null, sackRate: null, intRate: null,
  rushYards: null, thirdDown: null, pointsPerDrive: null, redZoneTd: null, turnoverRate: null, playsPerGame: null, dropbackRate: null, adot: null, noHuddle: null, opponents: null, ...overrides,
})
const data = { season: 2026, lastGameDate: '2026-11-22', average: { success: 0.45 }, teams: [
  { team: 'LA', sos: 0.02, offense: side({ success: 0.5, sackRate: 0.04, noHuddle: 0.1 }), defense: side({ success: 0.5, sackRate: 0.04, noHuddle: 0.1 }) },
  { team: 'KC', sos: -0.02, offense: side({ success: 0.4, sackRate: 0.09, noHuddle: 0.3 }), defense: side({ success: 0.4, sackRate: 0.09, noHuddle: 0.3 }) },
  { team: 'SF', sos: null, offense: side({}), defense: side({}) },
] }
const row = (key: string) => nflScoutingReport('LAR', 2026, data)!.sections.flatMap(section => section.rows).find(r => r.key === key)!

it('ranks the best team first on each side and grades it', () => {
  expect(row('success')).toMatchObject({ offense: { text: '50.0', rank: 1, heat: 1 }, defense: { text: '50.0', rank: 2, heat: -1 }, average: '45.0' })
  expect(row('sackRate')).toMatchObject({ offense: { rank: 1 }, defense: { rank: 2 } }) // few sacks: good offense, poor defense
})
it('ranks style stats high to low without a grade, and the hardest schedule first', () => {
  expect(row('noHuddle')).toMatchObject({ offense: { rank: 2, heat: null }, defense: { rank: 2, heat: null } })
  expect(nflScoutingReport('LAR', 2026, data)!.sos).toEqual({ text: '+0.020', rank: 1, heat: null })
})
it('shows missing values as — and has no report for another season', () => {
  expect(row('passEpa').offense).toEqual({ text: '—', rank: null, heat: null })
  expect(formatScouting(undefined, 'percent')).toBe('—')
  expect(formatScouting(-0.0001, 'epa')).toBe('0.000')
  expect(nflScoutingReport('LAR', 2027, data)).toBeNull()
})
it('bundled snapshot agrees with the EPA snapshot', () => {
  expect(nflScoutingSnapshot.teams).toHaveLength(32)
  for (const team of nflScoutingSnapshot.teams) {
    const epa = nflEpaSnapshot.teams.find(t => t.team === team.team)!
    expect(team.offense.epa).toBe(epa.adjOffense)
    expect(team.defense.epa).toBe(epa.adjDefense)
    if (epa.offSuccess !== null) expect(team.offense.success).toBeCloseTo(epa.offSuccess, 10)
    if (epa.defSuccess !== null) expect(team.defense.success).toBeCloseTo(epa.defSuccess, 10)
  }
})
