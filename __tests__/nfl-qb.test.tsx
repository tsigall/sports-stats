import React from 'react'
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import NflQbTable from '../components/NflQbTable'
import { espnAbbreviation, nflQbSnapshot, type NflQb } from '../lib/nfl-qb'

afterEach(cleanup)
const base = { qualified: true, adjEpa: null, recentEpa: null, adot: 8, anya: 6, sackRate: 0.05, intRate: 0.02, tds: 5, ints: 2, rushEpa: 0, totalEpa: 0 }
const qbs: NflQb[] = [
  { ...base, id: '1', name: 'A.Alpha', team: 'LA', epa: -0.05, adjEpa: 0.2, success: 0.5, cpoe: null, dropbacks: 120, games: 4, sackRate: 0.09, tds: 9, ints: 4 },
  { ...base, id: '2', name: 'B.Beta', team: 'WAS', epa: 0.3, adjEpa: -0.1, success: 0.4, cpoe: 3.25, dropbacks: 150, games: 4, sackRate: 0.03, rushEpa: 12.34 },
  { ...base, id: '3', name: 'C.Gamma', team: 'KC', epa: 0.1, adjEpa: 0.1, success: 0.45, cpoe: -1, dropbacks: 90, games: 3 },
  { ...base, id: '4', name: 'D.Delta', team: 'KC', qualified: false, epa: 0.5, adjEpa: 0.5, success: 0.6, cpoe: 2, dropbacks: 25, games: 1 },
]
const table = () => render(<NflQbTable qbs={qbs} title="2026 NFL Quarterbacks" shortTitle="2026 QBs" dataThrough="Nov 9" />)
const names = () => screen.getAllByRole('row').slice(1).map(row => within(row).getByRole('rowheader').textContent)

it('ranks qualified passers by adjusted EPA only and links the ESPN team page', () => {
  table()
  expect(screen.getByRole('heading', { name: '2026 NFL Quarterbacks' })).toBeInTheDocument()
  expect(screen.getByText('Thru Nov 9')).toBeInTheDocument()
  expect(names()).toEqual(['A.Alpha', 'C.Gamma', 'B.Beta'])
  const first = screen.getAllByRole('row')[1]
  expect(within(first).getByRole('link', { name: 'LAR' })).toHaveAttribute('href', '/nfl/teams/lar')
  expect(within(first).getByText('+0.200')).toHaveClass('td-metric-pos')
  expect(within(screen.getAllByRole('row')[3]).getByText('-0.100')).toHaveClass('td-metric-neg')
  expect(screen.queryByText('EPA/DB')).not.toBeInTheDocument()
  expect(within(first).queryByText('-0.050')).not.toBeInTheDocument() // raw EPA
  expect(within(first).getByText('9-4')).toBeInTheDocument()
  expect(within(first).getAllByText('—')).toHaveLength(2) // CPOE and L3
  expect(screen.getAllByRole('row')[3]).toHaveTextContent('WSH')
  expect(within(screen.getAllByRole('row')[3]).getByText('+12.3')).toBeInTheDocument()
})

it('shows league ranks beside each stat, lower-is-better and qualified-only', () => {
  table()
  const [alpha, gamma, beta] = screen.getAllByRole('row').slice(1)
  const ranks = (row: HTMLElement) => within(row).getAllByLabelText(/^Rank \d+$/).map(el => el.textContent)
  expect(within(alpha).getByText('+0.200').querySelector('.metric-rank')).toHaveTextContent('1')
  expect(within(beta).getByText('+12.3').querySelector('.metric-rank')).toHaveTextContent('1')
  expect(within(beta).getByText('3.0%').querySelector('.metric-rank')).toHaveTextContent('1') // lowest sack rate
  expect(within(alpha).getByText('9.0%').querySelector('.metric-rank')).toHaveTextContent('3')
  expect(within(alpha).getByText('9-4').querySelector('.metric-rank')).toHaveTextContent('1')
  expect(ranks(alpha).length).toBeGreaterThan(8)
  expect(ranks(gamma).length).toBeGreaterThan(8)
  fireEvent.click(screen.getByRole('button', { name: 'All passers' }))
  expect(within(screen.getAllByRole('row')[1]).queryAllByLabelText(/^Rank \d+$/)).toHaveLength(0) // unqualified: no ranks
})

it('adds unqualified passers, unranked, with the All toggle', () => {
  table()
  const toggle = screen.getByRole('button', { name: 'All passers' })
  expect(toggle).toHaveAttribute('aria-pressed', 'false')
  fireEvent.click(toggle)
  expect(toggle).toHaveAttribute('aria-pressed', 'true')
  expect(names()).toEqual(['D.Delta', 'A.Alpha', 'C.Gamma', 'B.Beta'])
  const rows = screen.getAllByRole('row')
  expect(rows[1]).toHaveClass('nfl-qb-unqualified')
  expect(within(rows[1]).getAllByRole('cell')[0]).toHaveTextContent('—')
  expect(within(rows[2]).getAllByRole('cell')[0]).toHaveTextContent('1')
})

it('starts on the full list when nobody qualifies yet', () => {
  render(<NflQbTable qbs={[qbs[3]]} title="2026 NFL Quarterbacks" shortTitle="2026 QBs" />)
  expect(screen.getByRole('button', { name: 'All passers' })).toHaveAttribute('aria-pressed', 'true')
  expect(names()).toEqual(['D.Delta'])
})

it('sorts CPOE high first with missing values last, then reverses', () => {
  table()
  const button = screen.getByRole('button', { name: /CPOE/ })
  fireEvent.click(button)
  expect(names()).toEqual(['B.Beta', 'C.Gamma', 'A.Alpha'])
  expect(within(screen.getAllByRole('row')[1]).getByText('+3.3')).toBeInTheDocument()
  expect(within(screen.getAllByRole('row')[1]).getAllByRole('cell')[0]).toHaveTextContent('3')
  fireEvent.click(button)
  expect(names()).toEqual(['C.Gamma', 'B.Beta', 'A.Alpha'])
})

it('sorts sack rate low first and marks the sorted column', () => {
  table()
  const button = screen.getByRole('button', { name: /Sack%/ })
  fireEvent.click(button)
  expect(names()).toEqual(['B.Beta', 'C.Gamma', 'A.Alpha'])
  expect(button.closest('th')).toHaveAttribute('aria-sort', 'ascending')
})

it('switches the phone column set', () => {
  table()
  const grid = screen.getByRole('table')
  // Dropbacks show in every set, unranked.
  expect(screen.getByRole('button', { name: 'DB' }).closest('th')).toHaveClass('col-all')
  expect(within(screen.getAllByRole('row')[1]).getByText('120').querySelector('.metric-rank')).toBeNull()
  expect(grid).toHaveClass('set-eff')
  fireEvent.click(screen.getByRole('button', { name: 'Passing columns' }))
  expect(grid).toHaveClass('set-pass')
  expect(screen.getByRole('button', { name: 'Passing columns' })).toHaveAttribute('aria-pressed', 'true')
})

it('bundled QB snapshot has valid rates and qualifying flags', () => {
  expect(espnAbbreviation('LA')).toBe('LAR')
  expect(espnAbbreviation('SF')).toBe('SF')
  expect(nflQbSnapshot.minListedDropbacks).toBeGreaterThan(0)
  for (const qb of nflQbSnapshot.qbs) {
    expect(qb.dropbacks).toBeGreaterThanOrEqual(nflQbSnapshot.minListedDropbacks)
    expect(typeof qb.qualified).toBe('boolean')
    for (const rate of [qb.success, qb.sackRate]) {
      expect(rate).toBeGreaterThanOrEqual(0)
      expect(rate).toBeLessThanOrEqual(1)
    }
    expect(Number.isFinite(qb.epa)).toBe(true)
    expect(Number.isFinite(qb.adjEpa)).toBe(true)
    expect(Number.isFinite(qb.totalEpa)).toBe(true)
  }
})
