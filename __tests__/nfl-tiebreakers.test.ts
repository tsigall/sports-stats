import { describe, expect, it } from 'vitest'
import { computeNflPlayoffStandings, describeTiebreak, seedNflPlayoffs, type PlayoffStandings, type TiebreakResult, type TiebreakTeam } from '../lib/nfl-tiebreakers'
import season2023 from './fixtures/nfl-season-2023.json'
import season2026 from './fixtures/nfl-season-2026-week10.json'

/** A league of 32 clubs with ids like AE1 (AFC East, club 1) or NW4 (NFC West, club 4). */
const league: TiebreakTeam[] = ['AFC', 'NFC'].flatMap(conference => ['East', 'North', 'South', 'West'].flatMap(region =>
  [1, 2, 3, 4].map(n => {
    const id = `${conference[0]}${region[0]}${n}`
    return { id, abbreviation: id, conference, division: `${conference} ${region}` }
  })))

/** "AE1 27-20 AE2" means AE1 was at home and won 27-20. */
const results = (...lines: string[]): TiebreakResult[] => lines.map(line => {
  const [homeId, score, awayId] = line.split(' ')
  const [homeScore, awayScore] = score.split('-').map(Number)
  return { homeId, awayId, homeScore, awayScore }
})
const find = (standings: PlayoffStandings, teamId: string) => [...standings.AFC, ...standings.NFC].find(row => row.teamId === teamId)!
const rules = (standings: PlayoffStandings, teamId: string, kind: 'divisionTiebreak' | 'seedTiebreak') => find(standings, teamId)[kind]?.steps.map(step => step.rule)

describe('division tiebreakers', () => {
  it('breaks a two-club tie on head-to-head', () => {
    const standings = computeNflPlayoffStandings(league, results('AE1 20-10 AE2', 'AE2 20-10 NE1', 'NE2 20-10 AE1'))
    expect(find(standings, 'AE1').divisionRank).toBe(1)
    expect(find(standings, 'AE2').divisionRank).toBe(2)
    expect(find(standings, 'AE1').divisionTiebreak).toMatchObject({ procedure: 'division', winner: 'AE1', clubs: ['AE1', 'AE2'], settled: true })
    expect(rules(standings, 'AE1', 'divisionTiebreak')).toEqual(['head-to-head'])
  })

  it('moves to division record when head-to-head is split', () => {
    const standings = computeNflPlayoffStandings(league, results(
      'AE1 20-10 AE2', 'AE2 20-10 AE1', 'AE1 20-10 AE3', 'AE3 20-10 AE2',
      'NE1 20-10 AE1', 'AE2 20-10 NE1', 'NE2 20-10 AE3', 'NE3 20-10 AE3',
    ))
    expect(find(standings, 'AE1').divisionRank).toBe(1)
    expect(rules(standings, 'AE1', 'divisionTiebreak')).toEqual(['division-record'])
    expect(find(standings, 'AE1').divisionTiebreak!.steps[0].values).toEqual({ AE1: '2–1', AE2: '1–2' })
  })

  it('moves to common games when head-to-head and division record are equal', () => {
    const standings = computeNflPlayoffStandings(league, results(
      'AE1 20-10 AE2', 'AE2 20-10 AE1', 'AE1 20-10 AN1', 'AN1 20-10 AE2', 'NE1 20-10 AE1', 'AE2 20-10 NE2',
    ))
    expect(find(standings, 'AE1').divisionRank).toBe(1)
    expect(rules(standings, 'AE1', 'divisionTiebreak')).toEqual(['common-games'])
  })

  it('picks one club from a three-club tie, then restarts with the two clubs left', () => {
    // AE1, AE2 and AE3 are all 2-2. Among the three: AE1 2-1, AE2 1-1, AE3 1-2.
    const standings = computeNflPlayoffStandings(league, results(
      'AE1 20-10 AE2', 'AE1 20-10 AE3', 'AE3 20-10 AE1', 'AE2 20-10 AE3',
      'NE1 20-10 AE1', 'AE2 20-10 NE1', 'NE2 20-10 AE2', 'AE3 20-10 NE3',
    ))
    expect(['AE1', 'AE2', 'AE3'].map(id => find(standings, id).divisionRank)).toEqual([1, 2, 3])
    expect(find(standings, 'AE1').divisionTiebreak).toMatchObject({ clubs: ['AE1', 'AE2', 'AE3'], winner: 'AE1' })
    expect(rules(standings, 'AE1', 'divisionTiebreak')).toEqual(['head-to-head'])
    // Second place is a new two-club tie. AE2 beat AE3.
    expect(find(standings, 'AE2').divisionTiebreak).toMatchObject({ clubs: ['AE2', 'AE3'], winner: 'AE2' })
    expect(rules(standings, 'AE2', 'divisionTiebreak')).toEqual(['head-to-head'])
  })

  it('counts a tie game as half a win', () => {
    const standings = computeNflPlayoffStandings(league, results('AE1 20-20 AE2', 'AE1 20-10 NE1', 'NE2 20-10 AE2'))
    expect(find(standings, 'AE1')).toMatchObject({ divisionRank: 1, wins: 1, losses: 0, ties: 1, divisionTiebreak: null })
  })
})

describe('wild card tiebreakers', () => {
  it('seeds two division leaders on head-to-head', () => {
    const standings = computeNflPlayoffStandings(league, results('AE1 20-10 AN1', 'AN1 20-10 NE1', 'NE2 20-10 AE1'))
    expect(find(standings, 'AE1').seed).toBe(1)
    expect(find(standings, 'AN1').seed).toBe(2)
    expect(find(standings, 'AE1').seedTiebreak).toMatchObject({ procedure: 'wildcard', clubs: ['AE1', 'AN1'], settled: true })
    expect(rules(standings, 'AE1', 'seedTiebreak')).toEqual(['head-to-head'])
  })

  it('uses conference record when the two clubs did not play', () => {
    const standings = computeNflPlayoffStandings(league, results('AE1 20-10 AS2', 'NE1 20-10 AE1', 'AN1 20-10 NE2', 'AS3 20-10 AN1'))
    expect(find(standings, 'AE1').seed).toBeLessThan(find(standings, 'AN1').seed)
    expect(rules(standings, 'AE1', 'seedTiebreak')).toEqual(['conference-record'])
  })

  it('gives a three-club tie to the club that beat both of the others', () => {
    const standings = computeNflPlayoffStandings(league, results(
      'AE1 20-10 AN1', 'AE1 20-10 AS1', 'NE1 20-10 AE1',
      'AN1 20-10 NE2', 'AN1 20-10 NE3', 'AS1 20-10 NN1', 'AS1 20-10 NN2',
    ))
    expect(find(standings, 'AE1').seed).toBe(1)
    expect(find(standings, 'AE1').seedTiebreak!.clubs).toEqual(['AE1', 'AN1', 'AS1'])
    expect(rules(standings, 'AE1', 'seedTiebreak')).toEqual(['head-to-head-sweep'])
  })

  it('removes a club that lost to both of the others, then restarts with two clubs', () => {
    // AE1, AN1 and AS1 are all 2-2 and lead their divisions. AW3 is 1-0 and takes seed 1.
    const standings = computeNflPlayoffStandings(league, results(
      'AN1 20-10 AE1', 'AS1 20-10 AE1', 'AE1 20-10 NE2', 'AE1 20-10 NE3',
      'AN1 20-10 AW2', 'NE4 20-10 AN1', 'NN1 20-10 AN1',
      'AS1 20-10 NE1', 'AW3 20-10 AS1', 'NN2 20-10 AS1',
    ))
    expect(['AW3', 'AN1', 'AS1', 'AE1'].map(id => find(standings, id).seed)).toEqual([1, 2, 3, 4])
    const tiebreak = find(standings, 'AN1').seedTiebreak!
    expect(tiebreak.steps.map(step => step.rule)).toEqual(['head-to-head-sweep', 'conference-record'])
    expect(tiebreak.steps[0]).toMatchObject({ clubs: ['AE1', 'AN1', 'AS1'], kept: ['AN1', 'AS1'] })
    expect(tiebreak.steps[1]).toMatchObject({ clubs: ['AN1', 'AS1'], kept: ['AN1'], values: { AN1: '2–0', AS1: '1–1' } })
    // Third place is a new two-club tie: AS1 beat AE1.
    expect(rules(standings, 'AS1', 'seedTiebreak')).toEqual(['head-to-head'])
  })

  it('reaches the points rank in the conference when the earlier steps are equal', () => {
    const standings = computeNflPlayoffStandings(league, results('AE1 30-10 NE1', 'NE2 20-10 AE1', 'AN1 20-10 NE3', 'NE4 20-10 AN1'))
    expect(find(standings, 'AE1').seed).toBe(1)
    expect(rules(standings, 'AE1', 'seedTiebreak')).toEqual(['conference-points-rank'])
  })

  it('reaches net points when the points ranks are equal', () => {
    const standings = computeNflPlayoffStandings(league, results('AE1 30-10 NE1', 'NE2 20-10 AE1', 'AN1 25-10 NE3', 'NE4 17-10 AN1'))
    expect(find(standings, 'AE1').seed).toBe(1)
    expect(rules(standings, 'AE1', 'seedTiebreak')).toEqual(['net-points'])
    expect(find(standings, 'AE1').seedTiebreak!.steps[0].values).toEqual({ AE1: '+10', AN1: '+8' })
  })
})

describe('real seasons', () => {
  const run = (fixture: typeof season2023) => computeNflPlayoffStandings(fixture.teams,
    fixture.results.map(row => ({ homeId: String(row[0]), awayId: String(row[1]), homeScore: Number(row[2]), awayScore: Number(row[3]) })))

  it.each([['final 2023', season2023], ['2026 through week 10', season2026]])('matches every published seed for %s', (_name, fixture) => {
    const standings = run(fixture)
    for (const conference of ['AFC', 'NFC'] as const) {
      expect(standings[conference].map(row => row.teamId))
        .toEqual(fixture.teams.filter(team => team.conference === conference).sort((a, b) => a.espnSeed - b.espnSeed).map(team => team.id))
    }
  })

  it('explains the decisive 2023 tiebreakers', () => {
    const standings = run(season2023)
    const byAbbreviation = new Map(season2023.teams.map(team => [team.abbreviation, team.id]))
    const name = (id: string) => season2023.teams.find(team => team.id === id)!.abbreviation
    const row = (abbreviation: string) => find(standings, byAbbreviation.get(abbreviation)!)
    expect(describeTiebreak(row('BUF').divisionTiebreak!, name)).toBe('BUF wins tiebreaker over MIA — head-to-head (2–0 vs 0–2)')
    expect(describeTiebreak(row('SF').seedTiebreak!, name)).toBe('SF wins 3-team tiebreaker over DAL, DET — conference record (10–2; DAL 9–3, DET 8–4)')
    // Two clubs of one division in a wild card tie: only the higher-ranked club stays.
    expect(describeTiebreak(row('CIN').seedTiebreak!, name)).toBe('CIN wins 3-team tiebreaker over IND, JAX — IND out on division order, then head-to-head over JAX (1–0 vs 0–1)')
    expect(describeTiebreak(row('GB').seedTiebreak!, name)).toBe('GB wins 3-team tiebreaker over NO, SEA — NO out on conference record (6–6), then strength of victory over SEA (.458 vs .392)')
    expect(row('GB').seed).toBe(7)
  })
})

describe('inputs', () => {
  it('gives the same seeds for any input order', () => {
    const games = season2023.results.map(row => ({ homeId: String(row[0]), awayId: String(row[1]), homeScore: Number(row[2]), awayScore: Number(row[3]) }))
    const expected = computeNflPlayoffStandings(season2023.teams, games)
    expect(computeNflPlayoffStandings([...season2023.teams].reverse(), [...games].reverse())).toEqual(expected)
  })

  it('marks a tie as not settled when the available steps are equal', () => {
    const standings = computeNflPlayoffStandings(league, [])
    expect(standings.AFC.map(row => row.seed)).toEqual(Array.from({ length: 16 }, (_, i) => i + 1))
    expect(standings.AFC.slice(0, 4).map(row => row.teamId)).toEqual(['AE1', 'AN1', 'AS1', 'AW1'])
    const tiebreak = find(standings, 'AE1').seedTiebreak!
    expect(tiebreak.settled).toBe(false)
    expect(describeTiebreak(tiebreak, id => id)).toBe('AE1 listed first in 4-team tiebreaker with AN1, AS1, AW1 — not settled by available data (net touchdowns, then coin toss)')
  })

  it('gives page seeds only when results and standings records agree', () => {
    const games = season2023.results.map(row => ({ homeId: String(row[0]), awayId: String(row[1]), homeScore: Number(row[2]), awayScore: Number(row[3]) }))
    const computed = computeNflPlayoffStandings(season2023.teams, games)
    const records = new Map([...computed.AFC, ...computed.NFC].map(row => [row.teamId, row]))
    const feed = season2023.teams.map(team => ({ ...team, wins: records.get(team.id)!.wins, losses: records.get(team.id)!.losses, ties: records.get(team.id)!.ties })) as never[]
    expect(seedNflPlayoffs(feed, games)).toEqual(computed)
    // The results are one game behind the standings feed.
    expect(seedNflPlayoffs(feed, games.slice(1))).toBeNull()
    expect(seedNflPlayoffs(feed, [...games, { homeId: 'x', awayId: 'y', homeScore: 1, awayScore: 0 }])).toBeNull()
  })

  it('rejects results that cannot be scored', () => {
    expect(() => computeNflPlayoffStandings(league, results('AE1 20-10 XX1'))).toThrow('Invalid NFL result')
    expect(() => computeNflPlayoffStandings(league, results('AE1 20-10 AE1'))).toThrow('Invalid NFL result')
    expect(() => computeNflPlayoffStandings(league, [{ homeId: 'AE1', awayId: 'AE2', homeScore: NaN, awayScore: 3 }])).toThrow('Invalid NFL result')
    expect(() => computeNflPlayoffStandings(league.slice(1), [])).toThrow('AFC divisions are incomplete')
  })
})
