import React from 'react'
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import NflQbTable from '../components/NflQbTable'
import { espnAbbreviation, nflQbSnapshot, type NflQb } from '../lib/nfl-qb'

afterEach(cleanup)
const qbs: NflQb[] = [
  { id: '1', name: 'A.Alpha', team: 'LA', epa: 0.2, success: 0.5, cpoe: null, dropbacks: 120, games: 4 },
  { id: '2', name: 'B.Beta', team: 'WAS', epa: -0.1, success: 0.4, cpoe: 3.25, dropbacks: 150, games: 4 },
  { id: '3', name: 'C.Gamma', team: 'KC', epa: 0.1, success: 0.45, cpoe: -1, dropbacks: 90, games: 3 },
]

it('ranks by EPA per dropback and links the ESPN team page', () => {
  render(<NflQbTable qbs={qbs} />)
  const rows = screen.getAllByRole('row')
  expect(rows[1]).toHaveTextContent('A.Alpha')
  expect(within(rows[1]).getByRole('link', { name: 'LAR' })).toHaveAttribute('href', '/nfl/teams/lar')
  expect(within(rows[1]).getByText('+0.200')).toHaveClass('td-metric-pos')
  expect(within(rows[1]).getByText('—')).toBeInTheDocument()
  expect(rows[3]).toHaveTextContent('WSH')
})

it('sorts CPOE high first with missing values last, then reverses', () => {
  render(<NflQbTable qbs={qbs} />)
  const button = screen.getByRole('button', { name: /CPOE/ })
  fireEvent.click(button)
  expect(screen.getAllByRole('row').slice(1).map(row => row.textContent)).toEqual([
    expect.stringContaining('B.Beta'), expect.stringContaining('C.Gamma'), expect.stringContaining('A.Alpha'),
  ])
  expect(within(screen.getAllByRole('row')[1]).getByText('+3.3')).toBeInTheDocument()
  expect(within(screen.getAllByRole('row')[1]).getByText('3')).toBeInTheDocument()
  fireEvent.click(button)
  expect(screen.getAllByRole('row')[1]).toHaveTextContent('C.Gamma')
  expect(screen.getAllByRole('row')[3]).toHaveTextContent('A.Alpha')
})

it('bundled QB snapshot only lists qualified passers with valid rates', () => {
  expect(espnAbbreviation('LA')).toBe('LAR')
  expect(espnAbbreviation('SF')).toBe('SF')
  expect(nflQbSnapshot.minDropbacks).toBeGreaterThan(0)
  for (const qb of nflQbSnapshot.qbs) {
    expect(qb.dropbacks).toBeGreaterThanOrEqual(nflQbSnapshot.minDropbacks)
    expect(qb.success).toBeGreaterThanOrEqual(0)
    expect(qb.success).toBeLessThanOrEqual(1)
    expect(Number.isFinite(qb.epa)).toBe(true)
  }
})
