import React from 'react'
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import NflRankings from '../components/NflRankings'
import type { NflEpaTeam } from '../lib/nfl-epa'

afterEach(() => {
  cleanup()
  window.history.replaceState(null, '', '/nfl')
})
const base = { offense: 0.1, defense: -0.1, offSuccess: 0.5, defSuccess: 0.4, offPlays: 60, defPlays: 60, abbreviation: 'TST', wins: 1, losses: 0, ties: 0, games: 1, epaGames: 1, division: null, playoffSeed: null, pointsFor: 20, pointsAgainst: 10, scored: 20, allowed: 10 }
const teams: NflEpaTeam[] = [
  { ...base, id: '1', name: 'Alpha', conference: 'AFC', margin: 10, net: -0.1, adjOffense: 0.1, adjDefense: -0.1, adjNet: 0.2 },
  { ...base, id: '2', name: 'Beta', conference: 'NFC', margin: -5, net: 0.2, defense: 0.2, allowed: 25, adjOffense: 0.1, adjDefense: 0.2, adjNet: -0.1 },
  { ...base, id: '3', name: 'Gamma', conference: 'AFC', margin: null, net: null, defense: null, allowed: null, adjOffense: 0.1, adjDefense: null, adjNet: null },
]
it('filters conferences while preserving league rank and missing metrics', () => {
  render(<NflRankings title="NFL" teams={teams} />)
  fireEvent.click(screen.getByRole('button', { name: 'NFC' }))
  expect(screen.queryByText('Alpha')).not.toBeInTheDocument()
  expect(within(screen.getAllByRole('row')[1]).getAllByText('2')).toHaveLength(4)
  fireEvent.click(screen.getByRole('button', { name: 'All 32 teams' }))
  expect(screen.getByText('Gamma')).toBeInTheDocument()
})
it('sorts lower defensive EPA first then reverses, keeping missing values last', () => {
  render(<NflRankings title="NFL" teams={teams} />)
  const button = screen.getByRole('button', { name: /Adj Def/ })
  fireEvent.click(button)
  expect(screen.getAllByRole('row')[1]).toHaveTextContent('Alpha')
  fireEvent.click(button)
  expect(screen.getAllByRole('row')[1]).toHaveTextContent('Beta')
  expect(screen.getAllByRole('row')[3]).toHaveTextContent('Gamma')
})
it('keeps current records beside names, includes ties, and still sorts by wins', () => {
  render(<NflRankings title="NFL" teams={[teams[0], { ...teams[1], wins: 2, losses: 1, ties: 1, games: 4, epaGames: 1 }]} />)
  expect(screen.getByRole('rowheader', { name: /Beta/ }).closest('tr')).toHaveTextContent('2–1–1')
  expect(screen.getByRole('rowheader', { name: /Alpha/ }).closest('tr')).toHaveTextContent('1–0')
  expect(screen.queryByText(/EPA games?/)).not.toBeInTheDocument()
  expect(screen.queryByRole('columnheader', { name: /W–L/ })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /Record/ }))
  expect(screen.getAllByRole('row')[1]).toHaveTextContent('Beta')
  fireEvent.click(screen.getByRole('button', { name: /Record/ }))
  expect(screen.getAllByRole('row')[1]).toHaveTextContent('Alpha')
})
it('does not present unavailable EPA play counts as zero', () => {
  render(<NflRankings title="NFL" teams={[{ ...teams[0], offense: null, defense: null, net: null, offPlays: 0, defPlays: 0, epaGames: 0 }]} />)
  const row = screen.getAllByRole('row')[1]
  expect(within(row).getByText('— / —')).toBeInTheDocument()
  expect(row).toHaveTextContent('1–0')
})
it('shows only opponent-adjusted EPA columns, ranks by Adj Net instead of raw net, sorts adjusted defense low first, and keeps missing values as —', () => {
  render(<NflRankings title="NFL" teams={[
    { ...teams[0], adjOffense: 0.16, adjDefense: -0.05, adjNet: 0.21 },
    { ...teams[1], adjOffense: 0.05, adjDefense: -0.12, adjNet: 0.17 },
    teams[2],
  ]} />)
  expect(screen.getByRole('columnheader', { name: /Adj Net/ })).toBeInTheDocument()
  expect(screen.queryByRole('columnheader', { name: /(Net|Off|Def) EPA/ })).not.toBeInTheDocument()
  expect(screen.getAllByRole('row')[1]).toHaveTextContent(/^1Alpha/)
  expect(within(screen.getAllByRole('row')[1]).getByText('+0.210')).toHaveClass('td-metric-pos')
  fireEvent.click(screen.getByRole('button', { name: /Adj Def/ }))
  expect(screen.getAllByRole('row')[1]).toHaveTextContent('Beta')
  expect(screen.getAllByRole('row')[3]).toHaveTextContent('Gamma')
  expect(within(screen.getAllByRole('row')[3]).getAllByText('—')).toHaveLength(5)
})

it('shows league ranks beside available stats', () => {
  render(<NflRankings title="NFL" teams={teams} />)
  const alpha = screen.getByRole('rowheader', { name: /Alpha/ }).closest('tr')
  expect(alpha).toHaveTextContent('1–0')
  expect(alpha).toHaveTextContent('+0.2001')
  expect(within(alpha!).getAllByText('1', { selector: '.metric-rank' })).toHaveLength(7)
})

it('shares conference, sort direction and mobile columns without adding history entries', () => {
  window.history.replaceState(null, '', '/nfl?source=link#stats')
  const length = window.history.length
  const view = render(<NflRankings title="NFL" teams={teams} />)
  fireEvent.click(screen.getByRole('button', { name: 'AFC' }))
  fireEvent.click(screen.getByRole('button', { name: 'More' }))
  const defense = screen.getByRole('button', { name: /Def SR/ })
  fireEvent.click(defense)
  fireEvent.click(defense)
  expect(window.history.length).toBe(length)
  expect(window.location.hash).toBe('#stats')
  expect(Object.fromEntries(new URLSearchParams(window.location.search))).toEqual({
    source: 'link', conference: 'AFC', more: '1', sort: 'defSuccess', dir: 'desc',
  })
  view.unmount()
  render(<NflRankings title="NFL" teams={teams} />)
  expect(screen.queryByText('Beta')).not.toBeInTheDocument()
  expect(screen.getByRole('table')).toHaveClass('show-more')
  expect(screen.getByRole('columnheader', { name: /Def SR/ })).toHaveAttribute('aria-sort', 'descending')
})

it('restores history changes and ignores unsupported URL values', () => {
  window.history.replaceState(null, '', '/nfl?conference=NFC&sort=wins')
  render(<NflRankings title="NFL" teams={teams} />)
  expect(screen.queryByText('Alpha')).not.toBeInTheDocument()
  expect(screen.getByTitle('Sort by wins').closest('th')).toHaveAttribute('aria-sort', 'descending')
  window.history.replaceState(null, '', '/nfl?conference=West&sort=constructor&dir=up&more=false')
  fireEvent(window, new PopStateEvent('popstate'))
  expect(screen.getAllByRole('row')).toHaveLength(4)
  expect(screen.getByRole('table')).not.toHaveClass('show-more')
  expect(screen.getByRole('columnheader', { name: /Adj Net/ })).toHaveAttribute('aria-sort', 'descending')
})

it('sorts by luck, highest first, with a sign, no negative zero and missing values last', () => {
  render(<NflRankings title="NFL" teams={[{ ...teams[0], luck: -0.04 }, { ...teams[1], luck: 2.26 }, teams[2]]} />)
  fireEvent.click(screen.getByRole('button', { name: /Luck/ }))
  const rows = screen.getAllByRole('row').slice(1)
  expect(rows.map(row => within(row).getByRole('rowheader').textContent)).toEqual(['BetaTST', 'AlphaTST', 'GammaTST'])
  expect(rows[0]).toHaveTextContent('+2.31')
  expect(within(rows[1]).getByText('0.0')).toBeInTheDocument()
  expect(window.location.search).toBe('?sort=luck')
})
