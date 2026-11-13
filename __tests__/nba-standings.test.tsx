import React from 'react'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import NbaStandings from '../components/NbaStandings'
import type { NbaStanding } from '../lib/nba-api'
import teams from '../data/nba-teams.json'

afterEach(cleanup)

function league(seeded = true): NbaStanding[] {
  return (['East', 'West'] as const).flatMap(conference => teams.filter(t => t.conference === conference).map((t, i): NbaStanding => ({
    teamId: t.id, conference, wins: 15 - i, losses: i, winPct: (15 - i) / 15, gamesBehind: i === 0 ? 0 : i / 2,
    seed: seeded ? i + 1 : null, streak: 'W2', home: '7-2', road: '8-1', lastTen: '7-3', pointsFor: null, pointsAgainst: null,
  })))
}

const tableRows = (name: RegExp) => within(screen.getByRole('table', { name })).getAllByRole('row').slice(1)

it('orders each conference by seed regardless of input order', () => {
  render(<NbaStandings standings={[...league()].reverse()} />)
  const rows = tableRows(/Eastern/)
  expect(rows).toHaveLength(15)
  expect(rows.map(row => within(row).getAllByRole('cell')[0].textContent?.replace(/,.*/, ''))).toEqual(Array.from({ length: 15 }, (_, i) => String(i + 1)))
})

it('shades seeds 1-6 and draws cutlines under seeds 6 and 10 only', () => {
  render(<NbaStandings standings={league()} />)
  const rows = tableRows(/Western/)
  expect(rows.map(row => row.classList.contains('playoff-row'))).toEqual(rows.map((_, i) => i < 6))
  expect(rows.map(row => row.classList.contains('cutline-row'))).toEqual(rows.map((_, i) => i === 5 || i === 9))
  expect(screen.getByText('Top 6: playoffs · 7–10: play-in')).toBeInTheDocument()
})

it('formats pct, games behind and records', () => {
  const standings = league()
  standings.find(t => t.teamId === '2')!.winPct = 0.75
  render(<NbaStandings standings={standings} />)
  const first = tableRows(/Eastern/)[0]
  const cells = within(first).getAllByRole('cell').map(c => c.textContent)
  expect(cells[1]).toBe('15–0')
  expect(cells[3]).toBe('—')
  expect(cells[4]).toBe('7–2')
  expect(cells[5]).toBe('8–1')
  expect(cells[6]).toBe('7–3')
  const boston = screen.getByRole('link', { name: /Celtics/ }).closest('tr')!
  expect(within(boston).getAllByRole('cell')[2].textContent).toBe('.750')
})

it('shows a dash for missing home and road records, never zero', () => {
  const standings = league()
  Object.assign(standings.find(t => t.teamId === '2')!, { home: null, road: null, lastTen: null, winPct: null, gamesBehind: null })
  render(<NbaStandings standings={standings} />)
  const cells = within(screen.getByRole('link', { name: /Celtics/ }).closest('tr')!).getAllByRole('cell').map(c => c.textContent)
  // Pct, GB, Home, Road, L10
  expect(cells.slice(2, 7)).toEqual(['—', '—', '—', '—', '—'])
})

it('lists by wins with no seeds and no shading when seeds are missing', () => {
  render(<NbaStandings standings={league(false)} />)
  const rows = tableRows(/Eastern/)
  expect(rows).toHaveLength(15)
  rows.forEach(row => {
    expect(within(row).getAllByRole('cell')[0].textContent).toBe('')
    expect(row.classList.contains('playoff-row')).toBe(false)
    expect(row.classList.contains('cutline-row')).toBe(false)
  })
  expect(screen.queryByText(/play-in/)).not.toBeInTheDocument()
})
