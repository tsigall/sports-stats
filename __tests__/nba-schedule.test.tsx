import React from 'react'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import NbaSchedule from '../components/NbaSchedule'
import type { NbaLiveGame } from '../lib/nba-api'
import { nbaRatings, nbaTeamById } from '../lib/nba-data'
import { projectNbaGame } from '../lib/nba-ratings'

afterEach(cleanup)
const base: NbaLiveGame = {
  id: 'upcoming', date: '2026-11-13T00:30:00Z', homeId: '2', awayId: '28', completed: false, state: 'pre',
  status: 'Fri, November 13th at 7:30 PM EST', homeScore: null, awayScore: null, neutral: false, note: null, broadcast: 'ESPN', seasonType: 2, cupFinal: false,
}
const ids = (rows: HTMLElement[]) => rows.map(row => within(row).getByRole('link', { name: /game details/ }).getAttribute('href')?.split('/').at(-1))

it('orders live, then upcoming, then final', () => {
  render(<NbaSchedule games={[
    { ...base, id: 'final', date: '2026-11-12T23:00:00Z', completed: true, state: 'post', status: 'Final', homeScore: 110, awayScore: 104 },
    { ...base, id: 'later', date: '2026-11-13T03:00:00Z' },
    base,
    { ...base, id: 'live', state: 'in', status: '3rd 5:21', homeScore: 0, awayScore: 7 },
  ]} />)
  expect(ids(screen.getAllByRole('listitem'))).toEqual(['live', 'upcoming', 'later', 'final'])
})

it('shows a projection that matches the ratings model', () => {
  render(<NbaSchedule games={[base]} />)
  const projection = projectNbaGame(nbaRatings, '2', '28', false)!
  const homeFavored = projection.homeWinProb >= 0.5
  const fav = nbaTeamById(homeFavored ? '2' : '28')!
  const full = screen.getByText(/^[A-Z]{2,3} \d+–\d+ \(\d+%\)$/)
  expect(full.textContent).toMatch(/^[A-Z]{2,3} \d+–\d+ \(\d+%\)$/)
  expect(full.textContent!.startsWith(`${fav.abbr} `)).toBe(true)
  const [a, b] = full.textContent!.match(/(\d+)–(\d+)/)!.slice(1).map(Number)
  expect(a).toBeGreaterThan(b)
  const pct = Math.round(100 * (homeFavored ? projection.homeWinProb : 1 - projection.homeWinProb))
  expect(full.textContent).toContain(`(${pct}%)`)
  expect(full.parentElement).toHaveAttribute('aria-label', expect.stringMatching(/^Projection: .+ \d+, .+ \d+, \d+% win probability$/))
  expect(screen.getByText(`${fav.abbr} ${pct}%`)).toBeInTheDocument()
})

it('shows scores and an empty projection for a completed game', () => {
  render(<NbaSchedule games={[{ ...base, completed: true, state: 'post', status: 'Final/OT', homeScore: 110, awayScore: 104 }]} />)
  const row = screen.getByRole('listitem')
  expect(row).toHaveTextContent('Final/OT')
  expect(row).toHaveTextContent('110')
  expect(row).toHaveTextContent('104')
  const cell = row.querySelector('.nba-schedule-projection')!
  expect(cell.textContent).toBe('')
  expect(cell).not.toHaveAttribute('aria-label')
})

it('shows live status and a zero score', () => {
  render(<NbaSchedule games={[{ ...base, state: 'in', status: '3rd 5:21', homeScore: 0, awayScore: 7 }]} />)
  const row = screen.getByRole('listitem')
  expect(row).toHaveTextContent('Live · 3rd 5:21')
  expect([...row.querySelectorAll('.nfl-schedule-score')].map(el => el.textContent)).toEqual(['7', '0'])
  expect(row.querySelector('.nba-projection-full')).not.toBeNull()
})

it('shows the tip-off time in Eastern for upcoming games', () => {
  render(<NbaSchedule games={[base]} />)
  expect(screen.getByText('7:30 PM ET')).toBeInTheDocument()
})

it('shows the game note and links to the ESPN game page', () => {
  render(<NbaSchedule games={[{ ...base, note: 'NBA Cup - Group Play' }]} />)
  expect(screen.getByText('NBA Cup - Group Play')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Toronto Raptors at Boston Celtics, game details/ })).toHaveAttribute('href', 'https://www.espn.com/nba/game/_/gameId/upcoming')
})

it('skips a game with an unknown team id', () => {
  render(<NbaSchedule games={[base, { ...base, id: 'bad', homeId: '9999' }]} />)
  expect(screen.getAllByRole('listitem')).toHaveLength(1)
})

it('never shows a tied projected score', () => {
  render(<NbaSchedule games={[{ ...base, homeId: '20', awayId: '20' }]} />)
  const text = screen.getByRole('listitem').querySelector('.nba-projection-full')?.textContent
  if (text) {
    const [a, b] = text.match(/(\d+)–(\d+)/)!.slice(1).map(Number)
    expect(a).not.toBe(b)
  }
})
