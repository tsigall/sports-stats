import React from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import NflTeamIdentity from '../components/NflTeamIdentity'
import { nflTeamHref, nflTeamSchedule, type NflGame } from '../lib/nfl-api'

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

it('links a team identity to its team page only when asked', () => {
  const { rerender } = render(<NflTeamIdentity name="Kansas City Chiefs" abbreviation="KC" href={nflTeamHref('KC')} />)
  expect(screen.getByRole('link').getAttribute('href')).toBe('/nfl/teams/kc')
  rerender(<NflTeamIdentity name="Kansas City Chiefs" abbreviation="KC" />)
  expect(screen.queryByRole('link')).toBeNull()
})
