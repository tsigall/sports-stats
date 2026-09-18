import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchNflStandings, fetchNflWeek, nflSeason, parseNflScoreboard, parseNflStandings } from '../lib/nfl-api'

const entry = (stats: Record<string, number>) => ({ team: { id: '1', displayName: 'Test Team', abbreviation: 'TST' }, stats: Object.entries(stats).map(([name, value]) => ({ name, value })) })
const standings = (stats: Record<string, number>) => ({ children: [{ abbreviation: 'AFC', standings: { entries: [entry(stats)] } }] })
const game = (state: string) => ({ id: '123', date: '2026-09-15T00:15Z', competitions: [{ competitors: [
  { homeAway: 'away', team: { displayName: 'Away' }, score: '0' },
  { homeAway: 'home', team: { displayName: 'Home' }, score: '7' },
], status: { type: { state, detail: 'Game status' } } }] })

afterEach(() => vi.unstubAllGlobals())
describe('NFL data boundary', () => {
  it('counts ties in per-game metrics', () => {
    const [team] = parseNflStandings(standings({ wins: 1, losses: 1, ties: 1, pointsFor: 60, pointsAgainst: 45 }))
    expect(team).toMatchObject({ games: 3, scored: 20, allowed: 15, margin: 5, conference: 'AFC' })
  })
  it('does not rank teams without completed games', () => {
    expect(parseNflStandings(standings({ wins: 0, losses: 0, ties: 0, pointsFor: 0, pointsAgainst: 0 }))[0].margin).toBeNull()
  })
  it('preserves missing scoring data as null, including one-sided missing data', () => {
    expect(parseNflStandings(standings({ wins: 1, losses: 0, ties: 0, pointsFor: 20 }))[0]).toMatchObject({ margin: null, allowed: null, scored: 20 })
  })
  it('skips malformed records and accepts empty data', () => {
    expect(parseNflStandings(standings({ pointsFor: 20 }))).toEqual([])
    expect(parseNflStandings(null)).toEqual([])
    expect(parseNflScoreboard({ events: [{ id: '1' }] })).toEqual([])
  })
  it('suppresses placeholder pregame scores but preserves live zeros', () => {
    expect(parseNflScoreboard({ events: [game('pre')] })[0]).toMatchObject({ home: 'Home', away: 'Away', homeScore: null, awayScore: null })
    expect(parseNflScoreboard({ events: [game('in')] })[0]).toMatchObject({ homeScore: '7', awayScore: '0' })
    expect(parseNflScoreboard({ events: [game('post')] })[0].homeScore).toBe('7')
  })
  it('uses the previous season through July, including January playoffs', () => {
    expect(nflSeason(new Date('2027-01-15T12:00Z'))).toBe(2026)
    expect(nflSeason(new Date('2027-07-31T12:00Z'))).toBe(2026)
    expect(nflSeason(new Date('2027-08-01T12:00Z'))).toBe(2027)
  })
  it('fetches the full week after resolving the current day feed', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ season: { year: 2026, type: 2 }, week: { number: 3 }, events: [] }) }).mockResolvedValueOnce({ ok: true, json: async () => ({ events: [game('pre')] }) })
    vi.stubGlobal('fetch', fetcher)
    expect(await fetchNflWeek(2026)).toMatchObject({ season: 2026, week: 3, games: [{ id: '123' }] })
    expect(fetcher.mock.calls[1][0]).toContain('dates=2026&seasontype=2&week=3')
  })
  it('rejects incomplete standings and HTTP failures', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => standings({ wins: 0, losses: 0, ties: 0 }) }))
    await expect(fetchNflStandings(2026)).rejects.toThrow('incomplete')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 503 }))
    await expect(fetchNflWeek(2026, 1)).rejects.toThrow('503')
  })
})
