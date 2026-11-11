import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchNflStandings, fetchNflWeek, nflSeason, orderNflGames, parseNflScoreboard, parseNflStandings } from '../lib/nfl-api'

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
  it('inherits division names from nested standings while preserving conference-wide seeds', () => {
    const data = { children: [{ abbreviation: 'AFC', children: [
      { name: 'AFC East', abbreviation: 'EAST', standings: { entries: [entry({ wins: 2, losses: 0, ties: 0, playoffSeed: 1 })] } },
      { name: 'AFC West', abbreviation: 'WEST', standings: { entries: [{ ...entry({ wins: 1, losses: 0, ties: 0, playoffSeed: 5 }), team: { id: '2', displayName: 'Raiders', abbreviation: 'LV' } }] } },
    ] }] }
    expect(parseNflStandings(data)).toMatchObject([
      { conference: 'AFC', division: 'AFC East', playoffSeed: 1 },
      { conference: 'AFC', division: 'AFC West', playoffSeed: 5 },
    ])
    expect(parseNflStandings(standings({ wins: 1, losses: 0, ties: 0 }))[0].division).toBeNull()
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
  it('reads the neutral-site flag only when the feed sets it', () => {
    const event = game('pre')
    expect(parseNflScoreboard({ events: [event] })[0].neutralSite).toBeUndefined()
    expect(parseNflScoreboard({ events: [{ ...event, competitions: [{ ...event.competitions[0], neutralSite: true }] }] })[0].neutralSite).toBe(true)
  })
  it('preserves provider seeds and rejects missing or invalid seeds without losing records', () => {
    const record = { wins: 1, losses: 0, ties: 0 }
    expect(parseNflStandings(standings({ ...record, playoffSeed: 4 }))[0].playoffSeed).toBe(4)
    for (const seed of [0, -1, 17, 1.5, NaN]) {
      expect(parseNflStandings(standings({ ...record, playoffSeed: seed }))[0]).toMatchObject({ wins: 1, playoffSeed: null })
    }
    expect(parseNflStandings(standings(record))[0].playoffSeed).toBeNull()
  })
  it('requests current standings with a one-minute cache', async () => {
    const entries = Array.from({ length: 32 }, (_, i) => ({ ...entry({ wins: 1, losses: 0, ties: 0 }), team: { id: String(i), displayName: `Team ${i}` } }))
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ standings: { entries } }) })
    vi.stubGlobal('fetch', fetcher)
    expect(await fetchNflStandings(2026)).toHaveLength(32)
    expect(fetcher).toHaveBeenCalledWith(expect.stringContaining('season=2026&seasontype=2&level=3'), expect.objectContaining({ next: { revalidate: 60 } }))
  })
  it('suppresses placeholder pregame scores but preserves live zeros', () => {
    expect(parseNflScoreboard({ events: [game('pre')] })[0]).toMatchObject({ home: 'Home', away: 'Away', homeScore: null, awayScore: null })
    expect(parseNflScoreboard({ events: [game('in')] })[0]).toMatchObject({ homeScore: '7', awayScore: '0' })
    expect(parseNflScoreboard({ events: [game('post')] })[0].homeScore).toBe('7')
  })
  it('retains stable team identities for joining the league-wide rankings', () => {
    const event = game('pre')
    Object.assign(event.competitions[0].competitors[0].team, { id: '2', abbreviation: 'BUF' })
    Object.assign(event.competitions[0].competitors[1].team, { id: '8', abbreviation: 'DET' })
    expect(parseNflScoreboard({ events: [event] })[0]).toMatchObject({ awayId: '2', homeId: '8', awayAbbreviation: 'BUF', homeAbbreviation: 'DET' })
  })
  it('orders live and unplayed games before finals while keeping chronological order within groups', () => {
    const make = (id: string, state: string, date: string, completed = false, detail = 'Game status') => {
      const event = game(state)
      Object.assign(event, { id, date })
      Object.assign(event.competitions[0].status.type, { completed, detail })
      return event
    }
    const games = parseNflScoreboard({ events: [
      make('final', 'post', '2026-09-17T20:00Z', true, 'Final'),
      make('later', 'pre', '2026-09-21T23:00Z'),
      make('earlier', 'pre', '2026-09-21T20:00Z'),
      make('live', 'in', '2026-09-21T19:00Z'),
      make('postponed', 'post', '2026-09-20T20:00Z', true, 'Postponed'),
      make('canceled', 'post', '2026-09-20T21:00Z', true, 'Canceled'),
    ] })
    const original = [...games]
    expect(orderNflGames(games).map(g => g.id)).toEqual(['live', 'postponed', 'canceled', 'earlier', 'later', 'final'])
    expect(games).toEqual(original)
    expect(games.find(g => g.id === 'canceled')?.completed).toBe(false)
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
