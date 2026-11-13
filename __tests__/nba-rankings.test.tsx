import React from 'react'
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import NbaRankings, { type NbaRankingRow } from '../components/NbaRankings'

afterEach(cleanup)
const ranks = (r: Partial<NbaRankingRow['ranks']>) => ({ wins: null, adjEM: null, adjO: null, adjD: null, adjT: null, luck: null, sos: null, oppO: null, oppD: null, ...r })
const base = { primary: '112233', secondary: 'aabbcc', abbr: 'TST', href: '/nba/teams/tst', wins: 9, losses: 3, adjT: 99.5, sos: 0.5, oppO: 114, oppD: 114 }
const teams: NbaRankingRow[] = [
  { ...base, id: '1', name: 'Alpha', abbr: 'ALP', href: '/nba/teams/alp', conference: 'East', adjEM: 12.85, adjO: 120.1, adjD: 107.3, luck: 0.092, ranks: ranks({ wins: 1, adjEM: 1, adjO: 1, adjD: 2, adjT: 1, luck: 1, sos: 1, oppO: 1, oppD: 2 }) },
  { ...base, id: '2', name: 'Beta', abbr: 'BET', href: '/nba/teams/bet', conference: 'West', wins: 3, losses: 9, adjEM: -5.1, adjO: 108, adjD: 113.1, luck: -0.164, ranks: ranks({ wins: 2, adjEM: 2, adjO: 2, adjD: 1, adjT: 2, luck: 2, sos: 2, oppO: 2, oppD: 1 }) },
  { ...base, id: '3', name: 'Gamma', abbr: 'GAM', href: '/nba/teams/gam', conference: 'East', wins: 0, losses: 0, adjEM: null, adjO: null, adjD: null, adjT: null, luck: null, sos: null, oppO: null, oppD: null, ranks: ranks({ wins: 3 }) },
]
const names = () => screen.getAllByRole('row').slice(1).map(r => within(r).getByRole('rowheader').textContent)

it('orders by AdjEM descending by default', () => {
  render(<NbaRankings title="NBA" teams={[teams[1], teams[2], teams[0]]} />)
  expect(names()).toEqual(['AlphaALP', 'BetaBET', 'GammaGAM'])
})
it('keeps the league AdjEM rank under the East filter', () => {
  render(<NbaRankings title="NBA" teams={teams} />)
  fireEvent.click(screen.getByRole('button', { name: 'West' }))
  expect(names()).toEqual(['BetaBET'])
  expect(screen.getAllByRole('row')[1].querySelector('td')).toHaveTextContent('2')
  fireEvent.click(screen.getByRole('button', { name: 'All 30 teams' }))
  expect(names()).toHaveLength(3)
})
it('sorts AdjD ascending first, then reverses; missing values stay last', () => {
  render(<NbaRankings title="NBA" teams={teams} />)
  const button = screen.getByRole('button', { name: /AdjD/ })
  fireEvent.click(button)
  expect(names()).toEqual(['AlphaALP', 'BetaBET', 'GammaGAM'])
  fireEvent.click(button)
  expect(names()).toEqual(['BetaBET', 'AlphaALP', 'GammaGAM'])
  expect(within(screen.getAllByRole('row')[3]).getAllByText('—').length).toBeGreaterThan(0)
})
it('formats luck, record and AdjEM, and links the team', () => {
  render(<NbaRankings title="NBA" teams={teams} />)
  const alpha = screen.getByRole('rowheader', { name: /Alpha/ }).closest('tr')!
  expect(alpha).toHaveTextContent('9–3')
  expect(alpha).toHaveTextContent('+.092')
  expect(within(alpha).getByText('+12.85')).toHaveClass('td-metric-pos')
  expect(screen.getByRole('rowheader', { name: /Beta/ }).closest('tr')).toHaveTextContent('-.164')
  expect(screen.getByRole('link', { name: /Alpha/ })).toHaveAttribute('href', '/nba/teams/alp')
})
it('shows — for unrated teams and does not rank them', () => {
  render(<NbaRankings title="NBA" teams={teams} />)
  const gamma = screen.getByRole('rowheader', { name: /Gamma/ }).closest('tr')!
  expect(within(gamma).getAllByText('—')).toHaveLength(9)
  expect(gamma).toHaveTextContent('0–0')
})
it('toggles the more column set', () => {
  render(<NbaRankings title="NBA" teams={teams} />)
  const table = screen.getByRole('table')
  expect(table).not.toHaveClass('show-more')
  fireEvent.click(screen.getByRole('button', { name: 'More' }))
  expect(table).toHaveClass('show-more')
})
