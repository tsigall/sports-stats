import { describe, expect, it, vi } from 'vitest'
import {
  NBA_HOME_ADVANTAGE, NBA_MAX_ITERATIONS, computeNbaRatings, gameMinutes, gamePossessions, gameTempo,
  nbaGameLog, normalCdf, projectNbaGame, teamPossessions,
  type NbaGame, type NbaTeamBox,
} from '../lib/nba-ratings'

/** Box whose possession estimate is exactly `poss` (no OREB, TOV or FTA). */
function box(id: string, pts: number, poss = 100): NbaTeamBox {
  return { id, pts, fgm: 40, fga: poss, fg3m: 12, fg3a: 35, ftm: 0, fta: 0, oreb: 0, dreb: 35, tov: 0 }
}
let seq = 0
function game(homeId: string, awayId: string, homePts: number, awayPts: number, opts: { poss?: number; neutral?: boolean; periods?: number } = {}): NbaGame {
  seq++
  const poss = opts.poss ?? 100
  return {
    id: String(1000 + seq), date: `2026-11-${String((seq % 28) + 1).padStart(2, '0')}T00:00Z`,
    neutral: opts.neutral ?? false, periods: opts.periods ?? 4,
    home: box(homeId, homePts, poss), away: box(awayId, awayPts, poss),
  }
}
/** Every ordered pair once: each pair meets twice, once at each venue. */
function doubleRoundRobin(ids: string[], make: (home: string, away: string) => NbaGame): NbaGame[] {
  return ids.flatMap(h => ids.filter(a => a !== h).map(a => make(h, a)))
}
const L = 115

const sample: NbaGame = {
  id: '401909976', date: '2026-11-13T00:00Z', neutral: false, periods: 4,
  home: { id: '20', pts: 123, fgm: 44, fga: 88, fg3m: 12, fg3a: 30, ftm: 23, fta: 23, oreb: 9, dreb: 32, tov: 11 },
  away: { id: '28', pts: 112, fgm: 40, fga: 84, fg3m: 14, fg3a: 37, ftm: 18, fta: 24, oreb: 6, dreb: 30, tov: 12 },
}

describe('per-game measures', () => {
  it('computes possessions, tempo and efficiency by hand', () => {
    expect(teamPossessions(sample.home)).toBeCloseTo(88 - 9 + 11 + 0.44 * 23, 10) // 100.12
    expect(teamPossessions(sample.away)).toBeCloseTo(84 - 6 + 12 + 0.44 * 24, 10) // 100.56
    expect(gamePossessions(sample)).toBeCloseTo(100.34, 10)
    expect(gameTempo(sample)).toBeCloseTo(100.34, 10)
    const [row] = nbaGameLog([sample], '20')
    expect(row).toMatchObject({ home: true, win: true, points: 123, opponentPoints: 112, overtimes: 0, opponentId: '28' })
    expect(row.offense).toBeCloseTo(100 * 123 / 100.34, 10)
    expect(row.defense).toBeCloseTo(100 * 112 / 100.34, 10)
  })

  it('normalises overtime tempo to 48 minutes', () => {
    const ot = { ...sample, periods: 5 }
    expect(gameMinutes(ot)).toBe(53)
    expect(gameTempo(ot)).toBeCloseTo(100.34 * 48 / 53, 10)
    expect(nbaGameLog([ot], '28')[0]).toMatchObject({ home: false, win: false, overtimes: 1 })
  })

  it('returns the game log in date order', () => {
    const late = { ...sample, id: 'b', date: '2026-11-20T00:00Z' }
    const early = { ...sample, id: 'a', date: '2026-11-01T00:00Z' }
    expect(nbaGameLog([late, early], '20').map(r => r.gameId)).toEqual(['a', 'b'])
  })

  it('computes four factors for offense and defense', () => {
    const team = computeNbaRatings([sample]).teams.get('20')!
    expect(team.offense.efg).toBeCloseTo((44 + 6) / 88, 12)
    expect(team.offense.tov).toBeCloseTo(11 / 100.12, 12)
    expect(team.offense.orb).toBeCloseTo(9 / (9 + 30), 12)
    expect(team.offense.ftRate).toBeCloseTo(23 / 88, 12)
    expect(team.offense.threeRate).toBeCloseTo(30 / 88, 12)
    expect(team.defense.efg).toBeCloseTo((40 + 7) / 84, 12)
    expect(team.defense.tov).toBeCloseTo(12 / 100.56, 12)
    expect(team.defense.orb).toBeCloseTo(6 / (6 + 32), 12)
    expect(team.defense.ftRate).toBeCloseTo(24 / 84, 12)
    expect(team.defense.threeRate).toBeCloseTo(37 / 84, 12)
    expect(team.rawO).toBeCloseTo(100 * 123 / 100.34, 10)
  })
})

describe('opponent adjustment', () => {
  it('rates identical teams as exactly average even though home teams always win', () => {
    const games = doubleRoundRobin(['a', 'b', 'c', 'd'], (h, a) => game(h, a, L * (1 + NBA_HOME_ADVANTAGE), L * (1 - NBA_HOME_ADVANTAGE)))
    const r = computeNbaRatings(games)
    expect(r.leagueOffense).toBeCloseTo(L, 10)
    expect(r.converged).toBe(true)
    for (const t of r.teams.values()) {
      expect(t.adjO).toBeCloseTo(L, 8)
      expect(t.adjD).toBeCloseTo(L, 8)
      expect(t.adjEM).toBeCloseTo(0, 8)
      expect(t.wins).toBe(3)
    }
  })

  it('recovers known multiplicative ratings with home advantage', () => {
    const truth: Record<string, { o: number; d: number; t: number }> = {
      a: { o: 122, d: 108, t: 98 }, b: { o: 118, d: 112, t: 102 }, c: { o: 115, d: 115, t: 100 },
      d: { o: 112, d: 116, t: 96 }, e: { o: 110, d: 121, t: 104 }, f: { o: 113, d: 118, t: 101 },
    }
    const LT = 100
    const ids = Object.keys(truth)
    const games = doubleRoundRobin(ids, (h, a) => {
      const tempo = truth[h].t * truth[a].t / LT
      const homeEff = truth[h].o * truth[a].d / L * (1 + NBA_HOME_ADVANTAGE)
      const awayEff = truth[a].o * truth[h].d / L * (1 - NBA_HOME_ADVANTAGE)
      return game(h, a, homeEff * tempo / 100, awayEff * tempo / 100, { poss: tempo })
    })
    const r = computeNbaRatings(games)
    expect(r.converged).toBe(true)
    expect(r.iterations).toBeLessThan(NBA_MAX_ITERATIONS)
    // Ratings are identified up to a common scale; ratios and predictions are not.
    const ra = r.teams.get('a')!
    for (const id of ids) {
      const t = r.teams.get(id)!
      expect(t.adjO! / ra.adjO!).toBeCloseTo(truth[id].o / truth.a.o, 9)
      expect(t.adjD! / ra.adjD!).toBeCloseTo(truth[id].d / truth.a.d, 9)
      expect(t.adjT! / ra.adjT!).toBeCloseTo(truth[id].t / truth.a.t, 9)
    }
    for (const g of games) {
      // Without the regression to the league average, noise-free games are reproduced exactly.
      const p = projectNbaGame(r, g.home.id, g.away.id, false, 0)!
      expect(p.homeScore).toBeCloseTo(g.home.pts, 8)
      expect(p.awayScore).toBeCloseTo(g.away.pts, 8)
    }
    const byEM = (em: (id: string) => number) => [...ids].sort((x, y) => em(y) - em(x))
    expect(byEM(id => r.teams.get(id)!.adjEM!)).toEqual(byEM(id => truth[id].o - truth[id].d))
    const meanEM = ids.reduce((s, id) => s + r.teams.get(id)!.adjEM!, 0) / ids.length
    expect(meanEM).toBeCloseTo(0, 10)
  })

  it('discounts home scoring but not neutral-site scoring', () => {
    const games = doubleRoundRobin(['a', 'b', 'c', 'd'], (h, a) => game(h, a, L * (1 + NBA_HOME_ADVANTAGE), L * (1 - NBA_HOME_ADVANTAGE)))
    const neutralised = games.map(g => (g.home.id === 'a' && g.away.id === 'b' ? { ...g, neutral: true } : g))
    const a = computeNbaRatings(neutralised).teams.get('a')!
    const b = computeNbaRatings(neutralised).teams.get('b')!
    expect(a.adjEM!).toBeGreaterThan(0.1)
    expect(b.adjEM!).toBeLessThan(-0.1)
  })

  it('ranks a margin earned against strong teams above the same margin against weak teams', () => {
    const games = [
      ...doubleRoundRobin(['s1', 's2', 'w1', 'w2'], (h, a) => {
        const strong = (id: string) => id.startsWith('s')
        const diff = strong(h) === strong(a) ? 0 : strong(h) ? 20 : -20
        return game(h, a, 110 + diff / 2, 110 - diff / 2)
      }),
      ...['w1', 'w2'].flatMap(o => [game('x', o, 115, 105), game(o, 'x', 105, 115)]),
      ...['s1', 's2'].flatMap(o => [game('y', o, 115, 105), game(o, 'y', 105, 115)]),
    ]
    const r = computeNbaRatings(games)
    const x = r.teams.get('x')!
    const y = r.teams.get('y')!
    expect(x.rawO! - x.rawD!).toBeCloseTo(y.rawO! - y.rawD!, 10)
    expect(y.adjEM!).toBeGreaterThan(x.adjEM! + 10)
    expect(y.sos!).toBeGreaterThan(x.sos!)
    // SOS = mean opponent AdjEM, one entry per game.
    const em = (id: string) => r.teams.get(id)!.adjEM!
    expect(y.sos).toBeCloseTo((2 * em('s1') + 2 * em('s2')) / 4, 10)
    expect(y.oppO).toBeCloseTo((r.teams.get('s1')!.adjO! + r.teams.get('s2')!.adjO!) / 2, 10)
  })

  it('does not depend on game order', () => {
    const games = doubleRoundRobin(['a', 'b', 'c', 'd', 'e'], (h, a) => game(h, a, 100 + h.charCodeAt(0) % 7 * 3, 98 + a.charCodeAt(0) % 5 * 4, { poss: 95 + h.charCodeAt(0) % 4 }))
    const shuffled = [...games].reverse()
    shuffled.push(...shuffled.splice(3, 4))
    expect(computeNbaRatings(shuffled)).toEqual(computeNbaRatings(games))
  })

  it('returns null ratings for a team without games and leaves others intact', () => {
    const games = doubleRoundRobin(['a', 'b', 'c'], (h, a) => game(h, a, 110, 105))
    const r = computeNbaRatings(games, ['a', 'b', 'c', 'idle'])
    const idle = r.teams.get('idle')!
    expect(idle).toMatchObject({ games: 0, wins: 0, adjEM: null, adjO: null, adjT: null, luck: null, sos: null })
    expect(idle.offense.efg).toBeNull()
    expect(r.teams.get('a')!.adjEM).toBeCloseTo(0, 8)
    expect(projectNbaGame(r, 'idle', 'a')).toBeNull()
    expect(projectNbaGame(r, 'a', 'nobody')).toBeNull()
  })

  it('stays finite on tiny, disconnected and degenerate schedules', () => {
    const cases: NbaGame[][] = [
      [],
      [game('a', 'b', 100, 90)],
      [game('a', 'b', 100, 90), game('c', 'd', 120, 80, { neutral: true })],
      [game('a', 'b', 0, 90), game('b', 'c', 100, 0)],
      [{ ...game('a', 'b', 0, 0), home: { ...box('a', 0), fga: 0 }, away: { ...box('b', 0), fga: 0 } }],
    ]
    for (const games of cases) {
      const r = computeNbaRatings(games)
      for (const t of r.teams.values()) {
        for (const v of [t.adjEM, t.adjO, t.adjD, t.adjT, t.luck, t.sos, t.oppO, t.oppD]) {
          if (v !== null) expect(Number.isFinite(v)).toBe(true)
        }
      }
    }
    expect(computeNbaRatings([]).leagueOffense).toBeNull()
  })
})

describe('luck', () => {
  it('is positive for a team that wins close games and loses blowouts', () => {
    const games = [game('a', 'b', 101, 100), game('b', 'a', 100, 101), game('a', 'b', 101, 100), game('b', 'a', 130, 100)]
    const r = computeNbaRatings(games)
    expect(r.teams.get('a')).toMatchObject({ wins: 3, losses: 1, pointsFor: 403, pointsAgainst: 430 })
    expect(r.teams.get('a')!.luck!).toBeGreaterThan(0.3)
    expect(r.teams.get('b')!.luck!).toBeLessThan(-0.3)
  })
})

describe('projection', () => {
  const games = doubleRoundRobin(['a', 'b', 'c', 'd'], (h, a) => game(h, a, 108 + (h < a ? 6 : 0), 104 + (a < 'c' ? 5 : 0), { poss: 97 + h.charCodeAt(0) % 3 }))
  const r = computeNbaRatings(games)

  it('mirrors on a neutral court', () => {
    const ab = projectNbaGame(r, 'a', 'd', true)!
    const ba = projectNbaGame(r, 'd', 'a', true)!
    expect(ab.homeScore).toBeCloseTo(ba.awayScore, 12)
    expect(ab.awayScore).toBeCloseTo(ba.homeScore, 12)
    expect(ab.tempo).toBeCloseTo(ba.tempo, 12)
    expect(ab.homeWinProb + ba.homeWinProb).toBeCloseTo(1, 12)
  })

  it('regresses ratings toward the league average, more with fewer games', () => {
    const raw = projectNbaGame(r, 'a', 'd', true, 0)!
    const regressed = projectNbaGame(r, 'a', 'd', true)!
    const rawEdge = Math.abs(raw.homeWinProb - 0.5)
    expect(rawEdge).toBeGreaterThan(0)
    expect(Math.abs(regressed.homeWinProb - 0.5)).toBeLessThan(rawEdge)
    expect(Math.sign(regressed.homeScore - regressed.awayScore)).toBe(Math.sign(raw.homeScore - raw.awayScore))
    expect(Math.abs(projectNbaGame(r, 'a', 'd', true, 50)!.homeWinProb - 0.5)).toBeLessThan(Math.abs(regressed.homeWinProb - 0.5))
  })

  it('favours the home team between equal teams', () => {
    const eq = computeNbaRatings(doubleRoundRobin(['a', 'b', 'c'], (h, a) => game(h, a, 110, 110)))
    const p = projectNbaGame(eq, 'a', 'b')!
    expect(p.homeWinProb).toBeGreaterThan(0.5)
    expect(p.homeScore - p.awayScore).toBeGreaterThan(1.5)
    expect(projectNbaGame(eq, 'a', 'b', true)!.homeWinProb).toBeCloseTo(0.5, 8)
  })

  it('uses an accurate normal CDF', () => {
    expect(normalCdf(0)).toBe(0.5)
    expect(normalCdf(1)).toBeCloseTo(0.8413447461, 6)
    expect(normalCdf(-1.96)).toBeCloseTo(0.0249978952, 6)
  })
})

describe('snapshot season guard', () => {
  it('projects only while the snapshot belongs to the current season', async () => {
    const { nbaProjection, nbaSnapshot, nbaSnapshotIsCurrent, nbaTeams } = await import('../lib/nba-data')
    const [a, b] = nbaTeams
    const inSeason = new Date(Date.UTC(nbaSnapshot.season, 0, 15))
    const nextSeason = new Date(Date.UTC(nbaSnapshot.season, 10, 15))
    expect(nbaSnapshotIsCurrent(inSeason)).toBe(true)
    expect(nbaSnapshotIsCurrent(nextSeason)).toBe(false)
    vi.useFakeTimers({ now: nextSeason })
    expect(nbaProjection(a.id, b.id)).toBeNull()
    vi.useRealTimers()
  })
})
