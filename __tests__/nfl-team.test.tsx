import React from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import NflTeamIdentity from '../components/NflTeamIdentity'
import { nflTeamHref, nflTeamSchedule, parseNflTeamSchedule, type NflGame } from '../lib/nfl-api'

afterEach(cleanup)

const game = (id: string, homeId: string, awayId: string): NflGame => ({
  id, date: '2026-09-13T17:00:00Z', home: `Team ${homeId}`, away: `Team ${awayId}`, homeId, awayId,
  homeAbbreviation: homeId, awayAbbreviation: awayId, completed: false, homeScore: null, awayScore: null,
  state: 'pre', status: 'Scheduled', broadcast: '',
})

it('builds team page URLs from lowercase abbreviations', () => {
  expect(nflTeamHref('KC')).toBe('/nfl/teams/kc')
  expect(nflTeamHref('WSH')).toBe('/nfl/teams/wsh')
})

it('keeps one row per week, finds home and away games, and marks byes', () => {
  const weeks = [
    { week: 1, games: [game('a', 'KC', 'BAL'), game('b', 'SF', 'DAL')] },
    { week: 2, games: [game('c', 'DAL', 'BAL')] },
    { week: 3, games: [game('d', 'BAL', 'PIT')] },
  ]
  expect(nflTeamSchedule(weeks, 'BAL').map(row => [row.week, row.game?.id ?? null])).toEqual([[1, 'a'], [2, 'c'], [3, 'd']])
  expect(nflTeamSchedule(weeks, 'KC').map(row => [row.week, row.game?.id ?? null])).toEqual([[1, 'a'], [2, null], [3, null]])
})

it('parses the ESPN team schedule feed with object scores, week numbers, and a bye', () => {
  const competitor = (homeAway: string, id: string, abbreviation: string, score?: number) => ({
    homeAway, team: { id, abbreviation, displayName: `Team ${abbreviation}` },
    ...(score === undefined ? {} : { score: { value: score, displayValue: String(score) } }),
  })
  const event = (id: string, week: number, state: string, completed: boolean, home: ReturnType<typeof competitor>, away: ReturnType<typeof competitor>) => ({
    id, date: `2026-09-${10 + week}T17:00Z`, week: { number: week },
    competitions: [{ competitors: [home, away], status: { type: { state, completed, detail: completed ? 'Final' : '1/10 - TBD' } } }],
  })
  const feed = { events: [
    event('g1', 1, 'post', true, competitor('home', '26', 'SEA', 13), competitor('away', '17', 'NE', 10)),
    event('g3', 3, 'pre', false, competitor('home', '8', 'DET'), competitor('away', '26', 'SEA')),
  ] }
  const schedule = parseNflTeamSchedule(feed, '26')
  expect(schedule).toHaveLength(18)
  expect(schedule[0].game).toMatchObject({ id: 'g1', homeScore: '13', awayScore: '10', completed: true })
  expect(schedule[1].game).toBeNull()
  expect(schedule[2].game).toMatchObject({ id: 'g3', homeScore: null, awayScore: null, completed: false })
})

it('links a team identity to its team page only when asked', () => {
  const { rerender } = render(<NflTeamIdentity name="Kansas City Chiefs" abbreviation="KC" href={nflTeamHref('KC')} />)
  expect(screen.getByRole('link').getAttribute('href')).toBe('/nfl/teams/kc')
  rerender(<NflTeamIdentity name="Kansas City Chiefs" abbreviation="KC" />)
  expect(screen.queryByRole('link')).toBeNull()
})
