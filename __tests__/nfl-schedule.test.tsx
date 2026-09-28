import React from 'react'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import NflSchedule from '../components/NflSchedule'
import type { NflGame } from '../lib/nfl-api'
import type { NflGamePrediction } from '../lib/nfl-predictions'

afterEach(cleanup)
const base: NflGame = {
  id: 'upcoming', date: '2026-09-21T23:00:00Z', home: 'Buffalo Bills', away: 'Miami Dolphins',
  homeId: '2', awayId: '15', homeAbbreviation: 'BUF', awayAbbreviation: 'MIA',
  homeScore: null, awayScore: null, state: 'pre', completed: false, status: 'Scheduled', broadcast: 'ESPN',
}

it('puts live games and unplayed matchups before completed games, with chronological upcoming games', () => {
  render(<NflSchedule games={[
    { ...base, id: 'final', date: '2026-09-20T17:00:00Z', completed: true, state: 'post', status: 'Final', homeScore: '27', awayScore: '24' },
    { ...base, id: 'later', date: '2026-09-22T23:00:00Z' },
    base,
    { ...base, id: 'live', state: 'in', status: 'Q3 5:21', homeScore: '14', awayScore: '7' },
  ]} />)
  const rows = screen.getAllByRole('listitem')
  expect(rows.map(row => within(row).getByRole('link', { name: /game details/ }).getAttribute('href')?.split('/').at(-1))).toEqual(['live', 'upcoming', 'later', 'final'])
  expect(rows[0]).toHaveTextContent('Live · Q3 5:21')
  expect(rows[0]).toHaveTextContent('14')
  expect(rows[3]).toHaveTextContent('Final')
  expect(rows[3]).toHaveTextContent('27')
  expect(rows[1].querySelector('.nfl-schedule-score')).toBeNull()
})

it('shows all league ranks including 32 beside the correct team, with missing ranks unavailable', () => {
  const { rerender } = render(<NflSchedule games={[base]} ranks={new Map([['15', 22], ['2', 32]])} />)
  expect(screen.getByText('Current EPA rank')).toBeInTheDocument()
  expect(screen.getByLabelText('EPA rank 22').closest('.nfl-schedule-team')).toHaveTextContent('Miami Dolphins')
  expect(screen.getByLabelText('EPA rank 32').closest('.nfl-schedule-team')).toHaveTextContent('Buffalo Bills')
  rerender(<NflSchedule games={[base]} ranks={new Map([['15', null]])} />)
  expect(screen.getAllByLabelText('EPA rank unavailable')).toHaveLength(2)
  expect(screen.queryByText('0')).not.toBeInTheDocument()
})

it('renders an unranked scoreboard when ranks are omitted for historical seasons or failed rank fetches', () => {
  render(<NflSchedule games={[base]} />)
  expect(screen.getByRole('link', { name: /Miami Dolphins at Buffalo Bills/ })).toBeInTheDocument()
  expect(screen.queryByText('Current EPA rank')).not.toBeInTheDocument()
  expect(screen.queryByLabelText(/EPA rank/)).not.toBeInTheDocument()
})

it('preserves postponed and cancelled statuses without presenting those games as finals', () => {
  render(<NflSchedule games={[
    { ...base, id: 'postponed', status: 'Postponed' },
    { ...base, id: 'cancelled', state: 'post', status: 'Canceled' },
  ]} />)
  expect(screen.getByText('Postponed')).toBeInTheDocument()
  expect(screen.getByText('Canceled')).toBeInTheDocument()
  expect(screen.queryByText('Final')).not.toBeInTheDocument()
  expect(document.querySelector('.nfl-schedule-score')).toBeNull()
})

it('includes ranks and live or final scores in the accessible matchup link name', () => {
  const { rerender } = render(<NflSchedule games={[{ ...base, state: 'in', awayScore: '0', homeScore: '14' }]} ranks={new Map([['15', 22], ['2', 32]])} />)
  expect(screen.getByRole('link', { name: /game details/ })).toHaveAccessibleName('Miami Dolphins, EPA rank 22, score 0 at Buffalo Bills, EPA rank 32, score 14 game details')
  rerender(<NflSchedule games={[{ ...base, completed: true, state: 'post', status: 'Final', awayScore: '7', homeScore: null }]} ranks={new Map([['15', 22]])} />)
  expect(screen.getByRole('link', { name: /game details/ })).toHaveAccessibleName('Miami Dolphins, EPA rank 22, score 7 at Buffalo Bills, EPA rank unavailable, score unavailable game details')
  rerender(<NflSchedule games={[base]} ranks={new Map([['15', 22], ['2', 32]])} />)
  expect(screen.getByRole('link', { name: /game details/ })).toHaveAccessibleName('Miami Dolphins, EPA rank 22 at Buffalo Bills, EPA rank 32 game details')
})

it('links each team to its team page and keeps the ESPN game link separate', () => {
  render(<NflSchedule games={[base]} />)
  expect(screen.getAllByRole('link').map(link => link.getAttribute('href'))).toEqual([
    'https://www.espn.com/nfl/game/_/gameId/upcoming', '/nfl/teams/mia', '/nfl/teams/buf',
  ])
})

it('shows stored pregame probabilities for upcoming and finished games and marks missing ones unavailable', () => {
  const prediction = {
    gameId: 'upcoming', homeTeamId: '2', awayTeamId: '15', homeWinProbability: 0.63,
  } as NflGamePrediction
  render(<NflSchedule games={[base, { ...base, id: 'missing' }, { ...base, id: 'final', state: 'post', completed: true }]}
    predictions={new Map([['upcoming', prediction], ['final', prediction]])} />)
  expect(screen.getByText('Win %')).toBeInTheDocument()
  expect(screen.getByLabelText('BUF win probability 63%')).toHaveTextContent('BUF 63%')
  expect(screen.getByLabelText('Win probability unavailable')).toHaveTextContent('—')
  expect(screen.getByLabelText('Pregame BUF win probability 63%')).toHaveTextContent('BUF 63%')
})
