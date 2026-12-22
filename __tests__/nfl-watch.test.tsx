import React from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import NflBestGames from '../components/NflBestGames'
import NflSchedule from '../components/NflSchedule'
import NflScheduleSort from '../components/NflScheduleSort'
import type { NflGame } from '../lib/nfl-api'
import { bestNflGames, fetchNflWatchWeek, nflGameQuality, orderNflGamesByQuality } from '../lib/nfl-watch'

beforeEach(() => {
  const saved = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => { saved.set(key, value) } })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const game = (id: string, awayId: string, homeId: string, more: Partial<NflGame> = {}): NflGame => ({
  id, date: '2026-12-27T18:00:00Z', home: `Home ${homeId}`, away: `Away ${awayId}`, homeId, awayId,
  homeAbbreviation: `H${homeId}`, awayAbbreviation: `A${awayId}`, homeScore: null, awayScore: null,
  state: 'pre', completed: false, status: 'Scheduled', broadcast: '', ...more,
})
const nets = new Map<string, number | null>([['1', 0.2], ['2', 0.15], ['3', 0.05], ['4', -0.2], ['5', null]])
const games = [
  game('mismatch', '1', '4'), game('unrated', '5', '1'), game('decent', '3', '2'), game('best', '1', '2', { date: '2026-12-28T01:20:00Z' }),
  game('done', '1', '2', { completed: true, state: 'post', status: 'Final' }),
  game('off', '1', '2', { status: 'Postponed' }),
]

it('scores strong, even matchups highest and leaves unrated games without a score', () => {
  expect(nflGameQuality(game('a', '1', '2'), nets)).toBeCloseTo(0.15)
  expect(nflGameQuality(game('a', '1', '4'), nets)).toBeCloseTo(-0.2)
  expect(nflGameQuality(game('a', '1', '5'), nets)).toBeNull()
})

it('orders watchable games by quality before finished and postponed ones', () => {
  const ids = orderNflGamesByQuality(games, nets).map(g => g.id)
  expect(ids.slice(0, 4)).toEqual(['best', 'decent', 'mismatch', 'unrated'])
  expect(ids.slice(4).sort()).toEqual(['done', 'off'])
  expect(bestNflGames(games, nets).map(g => g.id)).toEqual(['best', 'decent', 'mismatch'])
})

it('shows ranked best games with kickoff, and nothing when none are left', () => {
  const { container, rerender } = render(<NflBestGames games={[games[3]]} ranks={new Map([['1', 1], ['2', 2]])} />)
  expect(screen.getByRole('link')).toHaveAccessibleName(/^Away 1, EPA rank 1, at Home 2, EPA rank 2, Sun,? 8:20\sPM$/)
  rerender(<NflBestGames games={[]} ranks={new Map()} />)
  expect(container).toBeEmptyDOMElement()
})

it('switches the schedule to quality order and remembers the choice', () => {
  const view = <NflScheduleSort nav={null} byTime={<NflSchedule games={games} />} byQuality={<NflSchedule games={games} qualityNets={nets} />} />
  const first = () => screen.getAllByRole('link', { name: /game details/ })[0].getAttribute('href')
  render(view)
  expect(first()).toMatch(/decent$/)
  expect(screen.getAllByRole('heading').length).toBeGreaterThan(0)
  fireEvent.click(screen.getByRole('button', { name: 'Quality' }))
  expect(first()).toMatch(/best$/)
  expect(screen.queryByRole('heading')).not.toBeInTheDocument()
  cleanup()
  render(view)
  expect(screen.getByRole('button', { name: 'Quality' })).toHaveAttribute('aria-pressed', 'true')
})

it('moves to the next week once every game in the current week is over', async () => {
  const event = (id: string, state: string) => ({
    id, date: '2026-12-27T18:00Z', competitions: [{
      status: { type: { state, completed: state === 'post', detail: 'x' } },
      competitors: ['home', 'away'].map((homeAway, i) => ({ homeAway, score: '0', team: { id: String(i), displayName: 'T', abbreviation: 'T' } })),
    }],
  })
  const fetchMock = vi.fn(async (url: string) => Response.json(
    !url.includes('week=') ? { season: { year: 2026, type: 2 }, week: { number: 15 } }
      : { events: [url.includes('week=15') ? event('old', 'post') : event('new', 'pre')] }))
  vi.stubGlobal('fetch', fetchMock)
  const slate = await fetchNflWatchWeek(2026)
  expect(slate.week).toBe(16)
  expect(slate.games.map(g => g.id)).toEqual(['new'])
})
