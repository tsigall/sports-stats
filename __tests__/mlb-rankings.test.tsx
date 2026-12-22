import React from 'react'
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import SortableTable from '../components/SortableTable'
import TonightsBanner from '../components/TonightsBanner'
import type { TeamMetrics } from '../lib/types'

afterEach(cleanup)
const base = { nickname: '', gamesPlayed: 10, actualRdPerGame: 0, winPctVsAvg: 0.5 }
const teams: TeamMetrics[] = [
  { ...base, teamId: 1, teamName: 'Alpha', abbreviation: 'ALP', wins: 6, losses: 4, pythWins: 7, adjRunsScoredPerGame: 5, adjRunsAllowedPerGame: 4.3, adjRunMarginPerGame: 0.7 },
  { ...base, teamId: 2, teamName: 'Beta', abbreviation: 'BET', wins: 6, losses: 4, pythWins: 4.5, adjRunsScoredPerGame: 4, adjRunsAllowedPerGame: 4.2, adjRunMarginPerGame: -0.2 },
  { ...base, teamId: 3, teamName: 'Gamma', abbreviation: 'GAM', wins: 3, losses: 7, pythWins: 3, adjRunsScoredPerGame: 3, adjRunsAllowedPerGame: 4.5, adjRunMarginPerGame: -1.5 },
]
const show = () => render(<SortableTable title="MLB" teams={teams} leagues={{ 1: 'AL', 2: 'NL', 3: 'AL' }}
  recentMargins={{ 1: 1.9, 2: -0.1, 3: null }} projections={{ 1: { wins: 95, losses: 67 }, 2: { wins: 80, losses: 82 } }} />)
const names = () => screen.getAllByRole('row').slice(1).map(r => within(r).getByRole('link').getAttribute('href'))
const row = (name: RegExp) => screen.getByRole('rowheader', { name }).closest('tr')!

it('orders by AdjRM/G and keeps league ranks under the filter', () => {
  show()
  expect(names()).toEqual(['/teams/ALP', '/teams/BET', '/teams/GAM'])
  fireEvent.click(screen.getByRole('button', { name: 'NL' }))
  expect(names()).toEqual(['/teams/BET'])
  expect(row(/Beta/).querySelector('td')).toHaveTextContent('2')
})
it('sorts Pit ascending first and keeps missing values last', () => {
  show()
  fireEvent.click(screen.getByRole('button', { name: /Pit/ }))
  expect(names()).toEqual(['/teams/BET', '/teams/ALP', '/teams/GAM'])
  const l15 = screen.getByRole('button', { name: /L15/ })
  fireEvent.click(l15)
  fireEvent.click(l15)
  expect(names()).toEqual(['/teams/BET', '/teams/ALP', '/teams/GAM'])
})
it('formats values, form arrows and shared win ranks', () => {
  show()
  const alpha = row(/Alpha/)
  expect(within(alpha).getByText('+0.70')).toHaveClass('td-metric-pos')
  expect(within(alpha).getByLabelText('Better than season')).toHaveTextContent('↑')
  expect(alpha).toHaveTextContent('95–67')
  expect(alpha).toHaveTextContent('.600')
  expect(within(row(/Beta/)).queryByLabelText(/than season/)).toBeNull()
  expect(within(row(/Beta/)).getByLabelText('Record: 6–4; league wins rank 1')).toBeInTheDocument()
  expect(within(row(/Gamma/)).getAllByText('—')).toHaveLength(2)
})
it('swaps the phone column set', () => {
  show()
  fireEvent.click(screen.getByRole('button', { name: 'More' }))
  expect(screen.getByRole('table')).toHaveClass('show-more')
})
it('links the best games to their matchups and hides an empty row', () => {
  const { container, rerender } = render(<TonightsBanner games={[{ gameId: 7, awayAbbrev: 'NYY', homeAbbrev: 'BOS', awayRank: 4, homeRank: undefined, gameTime: '7:10 PM ET' }]} />)
  expect(screen.getByRole('link')).toHaveAttribute('href', '/matchup/7')
  expect(container).toHaveTextContent('4 NYY @ — BOS 7:10 PM ET')
  rerender(<TonightsBanner games={[]} />)
  expect(container).toBeEmptyDOMElement()
})
