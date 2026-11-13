import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  fetchNbaScoreboard, fetchNbaStandings, fetchNbaTeamSchedule, formatNbaRecord, isNbaDay, nbaConferenceOrder,
  nbaSeason, nbaToday, orderNbaGames, parseNbaScoreboard, parseNbaStandings, shiftNbaDay,
} from '../lib/nba-api'

const num = (name: string, value: number, displayValue = String(value)) => ({ name, type: name.toLowerCase(), value, displayValue })
const rec = (type: string, displayValue: string) => ({ name: type, type, value: null, displayValue })
const entry = (id: string, wins: number | undefined, seed: number | undefined, extra: unknown[] = []) => ({
  team: { id, abbreviation: `T${id}`, displayName: `Team ${id}` },
  stats: [
    ...(wins === undefined ? [] : [num('wins', wins)]), num('losses', 3), num('winPercent', 0.75, '.750'), num('gamesBehind', 0),
    ...(seed === undefined ? [] : [num('playoffSeed', seed)]), num('pointsFor', 1200), num('pointsAgainst', 1100),
    { name: 'streak', type: 'streak', value: -8, displayValue: 'L8' },
    rec('home', '1-6'), rec('road', '0-5'), rec('lasttengames', '1-9'), ...extra,
  ],
})
const conf = (abbreviation: 'East' | 'West', entries: unknown[]) => ({ name: `${abbreviation}ern Conference`, abbreviation, standings: { entries } })
const full = (seedFor: (i: number) => number | undefined = i => i + 1) => ({
  children: (['East', 'West'] as const).map((c, k) => conf(c, Array.from({ length: 15 }, (_, i) => entry(String(k * 15 + i + 1), 9, seedFor(i))))),
})

const team = (id: string, abbreviation: string, homeAway: string, score?: unknown) => ({
  homeAway, team: { id, abbreviation, displayName: abbreviation }, ...(score === undefined ? {} : { score }),
})
const event = (over: { id?: string; date?: string; type?: object; comp?: object; competitors?: unknown[] } = {}) => ({
  id: over.id ?? '1', date: over.date ?? '2026-11-13T00:00Z', season: { type: 2 },
  competitions: [{
    neutralSite: false, notes: [], broadcasts: [{ names: ['ESPN', 'NBCS'] }],
    competitors: over.competitors ?? [team('1', 'AAA', 'home', '110'), team('2', 'BBB', 'away', '100')],
    status: { type: { state: 'post', completed: true, detail: 'Final', shortDetail: 'Final', ...over.type } },
    ...over.comp,
  }],
})

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

describe('NBA standings', () => {
  it('parses both conferences with record strings and streak', () => {
    const rows = parseNbaStandings(full())
    expect(rows).toHaveLength(30)
    expect(rows[0]).toEqual({
      teamId: '1', conference: 'East', wins: 9, losses: 3, winPct: 0.75, gamesBehind: 0, seed: 1, streak: 'L8',
      home: '1-6', road: '0-5', lastTen: '1-9', pointsFor: 1200, pointsAgainst: 1100,
    })
    expect(rows[15]).toMatchObject({ teamId: '16', conference: 'West' })
  })
  it('drops an entry missing wins and keeps missing data as null', () => {
    const data = { children: [conf('East', [entry('1', undefined, 1), { team: { id: '2' }, stats: [num('wins', 2), num('losses', 0)] }])] }
    const rows = parseNbaStandings(data)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ teamId: '2', seed: null, winPct: null, home: null, streak: null, pointsFor: null })
    expect(parseNbaStandings(null)).toEqual([])
  })
  it('rejects invalid seeds and returns null order for bad or duplicate seeds', () => {
    for (const seed of [0, 16, 1.5, -1]) expect(parseNbaStandings({ children: [conf('East', [entry('1', 1, seed)])] })[0].seed).toBeNull()
    expect(nbaConferenceOrder(parseNbaStandings(full(() => undefined)), 'East')).toBeNull()
    expect(nbaConferenceOrder(parseNbaStandings(full(i => (i === 1 ? 1 : i + 1))), 'West')).toBeNull()
    expect(nbaConferenceOrder(parseNbaStandings(full()).slice(1), 'East')).toBeNull()
  })
  it('sorts by seed when entries arrive unsorted, without mutating the input', () => {
    const standings = parseNbaStandings(full(i => 15 - i))
    const copy = [...standings]
    const order = nbaConferenceOrder(standings, 'East')!
    expect(order.map(t => t.seed)).toEqual(Array.from({ length: 15 }, (_, i) => i + 1))
    expect(standings).toEqual(copy)
  })
  it('throws on 29 teams and requests the right URL with a one-minute cache', async () => {
    const data = full()
    data.children[1].standings.entries.pop()
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => data })
    vi.stubGlobal('fetch', fetcher)
    await expect(fetchNbaStandings(2027)).rejects.toThrow('incomplete')
    fetcher.mockResolvedValue({ ok: true, json: async () => full() })
    expect(await fetchNbaStandings(2027)).toHaveLength(30)
    expect(fetcher).toHaveBeenLastCalledWith(
      'https://site.api.espn.com/apis/v2/sports/basketball/nba/standings?season=2027&seasontype=2&level=2',
      expect.objectContaining({ next: { revalidate: 60 } }),
    )
  })
})

describe('NBA scoreboard', () => {
  it('parses a final, a final/OT, a scheduled game and a live 0-0 game', () => {
    const games = parseNbaScoreboard({ events: [
      event({ id: '1' }),
      event({ id: '2', date: '2026-11-13T01:00Z', type: { detail: 'Final/OT', shortDetail: 'Final/OT' } }),
      event({ id: '3', date: '2026-11-13T23:00Z', type: { state: 'pre', completed: false, detail: 'Fri, November 13th at 7:00 PM EST' }, competitors: [team('1', 'AAA', 'home', '0'), team('2', 'BBB', 'away', '0')] }),
      event({ id: '4', date: '2026-11-13T02:00Z', type: { state: 'in', completed: false, detail: '4:12 - 3rd Quarter', shortDetail: '4:12 - 3rd' }, competitors: [team('1', 'AAA', 'home', '0'), team('2', 'BBB', 'away', '0')] }),
    ] })
    const by = Object.fromEntries(games.map(g => [g.id, g]))
    expect(by['1']).toMatchObject({ homeId: '1', awayId: '2', completed: true, homeScore: 110, awayScore: 100, status: 'Final', broadcast: 'ESPN / NBCS', seasonType: 2 })
    expect(by['2']).toMatchObject({ completed: true, status: 'Final/OT' })
    expect(by['3']).toMatchObject({ completed: false, state: 'pre', homeScore: null, awayScore: null })
    expect(by['4']).toMatchObject({ state: 'in', completed: false, homeScore: 0, awayScore: 0, status: '4:12 - 3rd' })
    expect(games.map(g => g.id)).toEqual(['1', '2', '4', '3'])
  })
  it('reads both score shapes', () => {
    const [g] = parseNbaScoreboard({ events: [event({ competitors: [team('1', 'A', 'home', { value: 99, displayValue: '99' }), team('2', 'B', 'away', { value: 88, displayValue: '88' })] })] })
    expect(g).toMatchObject({ homeScore: 99, awayScore: 88 })
    const [noScore] = parseNbaScoreboard({ events: [event({ competitors: [team('1', 'A', 'home'), team('2', 'B', 'away')] })] })
    expect(noScore).toMatchObject({ homeScore: null, awayScore: null })
  })
  it('skips TBD teams and malformed events', () => {
    const tbd = event({ id: '9', competitors: [team('-1', 'TBD', 'home'), team('2', 'BBB', 'away')] })
    expect(parseNbaScoreboard({ events: [tbd, { id: '5' }, event({ id: '', date: 'x' }), event({ id: '6', date: 'nope' })] })).toEqual([])
  })
  it('never counts postponed or cancelled games as completed', () => {
    const [g] = parseNbaScoreboard({ events: [event({ type: { name: 'STATUS_POSTPONED', detail: 'Postponed', completed: true } })] })
    expect(g.completed).toBe(false)
  })
  it('captures the Cup note and the neutral flag', () => {
    const [g] = parseNbaScoreboard({ events: [event({ comp: { neutralSite: true, notes: [{ headline: 'NBA Cup - Group Play' }] } })] })
    expect(g).toMatchObject({ note: 'NBA Cup - Group Play', neutral: true })
    expect(parseNbaScoreboard({ events: [event()] })[0]).toMatchObject({ note: null, neutral: false, cupFinal: false })
    expect(parseNbaScoreboard({ events: [event({ comp: { type: { abbreviation: 'CC' } } })] })[0].cupFinal).toBe(true)
  })
  it('fetches one day with a 30 second cache and throws without events', async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ events: [event()] }) })
    vi.stubGlobal('fetch', fetcher)
    expect(await fetchNbaScoreboard('2026-11-12')).toHaveLength(1)
    expect(fetcher).toHaveBeenCalledWith(
      'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=20261112',
      expect.objectContaining({ next: { revalidate: 30 } }),
    )
    fetcher.mockResolvedValue({ ok: true, json: async () => ({}) })
    await expect(fetchNbaScoreboard('2026-11-12')).rejects.toThrow()
  })
  it('fetches a team schedule with a 5 minute cache and throws when empty', async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ events: [event()] }) })
    vi.stubGlobal('fetch', fetcher)
    expect(await fetchNbaTeamSchedule(2027, '20')).toHaveLength(1)
    expect(fetcher).toHaveBeenCalledWith(
      'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/20/schedule?season=2027&seasontype=2',
      expect.objectContaining({ next: { revalidate: 300 } }),
    )
    fetcher.mockResolvedValue({ ok: true, json: async () => ({ events: [] }) })
    await expect(fetchNbaTeamSchedule(2027, '20')).rejects.toThrow()
  })
})

describe('NBA dates and ordering', () => {
  it('maps dates to the ESPN end-year season', () => {
    expect(nbaSeason(new Date('2026-10-01T16:00Z'))).toBe(2027)
    expect(nbaSeason(new Date('2026-12-31T16:00Z'))).toBe(2027)
    expect(nbaSeason(new Date('2027-01-01T16:00Z'))).toBe(2027)
    expect(nbaSeason(new Date('2027-06-30T16:00Z'))).toBe(2027)
    expect(nbaSeason(new Date('2027-09-30T16:00Z'))).toBe(2027)
  })
  it('keeps the previous slate day until 5 AM Eastern, also across DST changes', () => {
    expect(nbaToday(new Date('2026-11-13T08:00Z'))).toBe('2026-11-12') // 03:00 EST
    expect(nbaToday(new Date('2026-11-13T11:00Z'))).toBe('2026-11-13') // 06:00 EST
    expect(nbaToday(new Date('2026-11-01T08:30Z'))).toBe('2026-10-31') // 03:30 EST, after the fall-back change
    expect(nbaToday(new Date('2026-11-01T10:30Z'))).toBe('2026-11-01') // 05:30 EST
    expect(nbaToday(new Date('2027-03-14T08:30Z'))).toBe('2027-03-13') // 03:30 EST before spring forward
    expect(nbaToday(new Date('2027-03-14T09:30Z'))).toBe('2027-03-14') // 05:30 EDT
  })
  it('validates strict calendar days', () => {
    expect(isNbaDay('2026-11-13')).toBe(true)
    expect(isNbaDay('2028-02-29')).toBe(true)
    for (const bad of ['2026-02-30', '20261113', '2026-2-3', '', null, 20261113]) expect(isNbaDay(bad)).toBe(false)
  })
  it('shifts days across month, year and DST boundaries', () => {
    expect(shiftNbaDay('2026-11-30', 1)).toBe('2026-12-01')
    expect(shiftNbaDay('2026-12-31', 1)).toBe('2027-01-01')
    expect(shiftNbaDay('2027-01-01', -1)).toBe('2026-12-31')
    expect(shiftNbaDay('2027-03-01', -1)).toBe('2027-02-28')
    expect(shiftNbaDay('2026-11-01', 1)).toBe('2026-11-02')
    expect(shiftNbaDay('2027-03-14', 1)).toBe('2027-03-15')
  })
  it('orders live, then upcoming, then finals without mutating', () => {
    const g = (id: string, date: string, state: string, completed = false) => ({ id, date, state, completed }) as never
    const input = [g('f', '2026-11-13T00:00Z', 'post', true), g('u2', '2026-11-13T03:00Z', 'pre'), g('l', '2026-11-13T05:00Z', 'in'), g('u1', '2026-11-13T01:00Z', 'pre')]
    const copy = [...input]
    expect(orderNbaGames(input).map(x => x.id)).toEqual(['l', 'u1', 'u2', 'f'])
    expect(input).toEqual(copy)
  })
  it('formats records with an en dash', () => {
    expect(formatNbaRecord({ wins: 9, losses: 3 })).toBe('9–3')
  })
})
