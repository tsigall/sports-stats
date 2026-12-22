import React from 'react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import GamesTable, { type GameRow } from '../components/GamesTable'
import LeaderboardTabs from '../components/LeaderboardTabs'
import KeyPlayers from '../components/KeyPlayers'
import { mlbRanks } from '../lib/mlb-rankings'
import { displayAbbrev } from '../lib/teamConstants'
import type { BatterStats, StarterStats, TeamMetrics } from '../lib/types'

beforeEach(() => {
  const store = new Map<string, string>()
  Object.defineProperty(window, 'localStorage', { configurable: true, value: {
    getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v) },
  } })
})
afterEach(cleanup)

const game = (over: Partial<GameRow>): GameRow => ({
  gameId: 1, gameTime: '7:10 PM ET', status: 'Preview', homeAbbrev: 'LAD', awayAbbrev: 'SF', homeName: 'Dodgers', awayName: 'Giants', qualityScore: 0, ...over,
})
const slate = [
  game({ gameId: 1, qualityScore: 0.2, qualityRank: 2, projWinPct: 0.62, projFavoredAbbrev: 'LAD', awayStarter: 'Webb' }),
  game({ gameId: 2, status: 'Live', awayName: 'Cubs', homeName: 'Reds', awayScore: 0, homeScore: 3, inningState: 'Bottom', currentInning: 7, qualityScore: 0.9, qualityRank: 1 }),
  game({ gameId: 3, status: 'Final', awayName: 'Mets', homeName: 'Braves', awayScore: 5, qualityScore: -0.4 }),
]

it('groups a slate by state, shows a zero score, and marks a missing one unavailable', () => {
  render(<GamesTable rows={slate} nav={<nav />} />)
  expect(screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent)).toEqual(['Live', 'Upcoming', 'Final'])
  expect(screen.getByRole('link', { name: 'Cubs 0 at Reds 3, Bot 7, matchup details' })).toHaveAttribute('href', '/matchup/2')
  expect(screen.getByRole('link', { name: 'Mets 5 at Braves score unavailable, final, matchup details' })).toBeInTheDocument()
  expect(screen.getByText('LAD 62%')).toBeInTheDocument()
  expect(screen.getByText('Webb v TBD')).toBeInTheDocument()
})

it('sorts by quality in one list and saves the choice', () => {
  render(<GamesTable rows={slate} nav={<nav />} />)
  fireEvent.click(screen.getByRole('button', { name: 'Quality' }))
  expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
  expect(screen.getAllByRole('listitem').map(li => within(li).getAllByRole('link')[0].getAttribute('href'))).toEqual(['/matchup/2', '/matchup/1', '/matchup/3'])
  expect(window.localStorage.getItem('gamesSort')).toBe('quality')
})

const pitcher = (id: number, name: string, era: number | undefined, over: Partial<StarterStats> = {}): StarterStats => ({
  pitcherId: id, pitcherName: name, teamId: 109, war: id, fip: 3, inningsPitched: 20 + 1 / 3, strikeoutsPer9: 9, walksPer9: 3, era, ...over,
})

it('sorts ERA low to high, keeps a missing ERA last in both directions, and searches', () => {
  render(<LeaderboardTabs batters={[] as BatterStats[]} teamAbbrevs={{ 109: 'ARI' }}
    pitchers={[pitcher(1, 'No Era', undefined), pitcher(2, 'High Era', 5), pitcher(3, 'Low Era', 2)]} />)
  fireEvent.click(screen.getByRole('button', { name: 'Pitchers' }))
  const names = () => screen.getAllByRole('rowheader').map(cell => cell.textContent)
  fireEvent.click(screen.getByRole('button', { name: 'ERA' }))
  expect(names()).toEqual(['Low Era', 'High Era', 'No Era'])
  fireEvent.click(screen.getByRole('button', { name: /^ERA/ }))
  expect(names()).toEqual(['High Era', 'Low Era', 'No Era'])
  expect(screen.getAllByText('20.1')).toHaveLength(3)
  expect(screen.getAllByRole('link', { name: 'AZ' })[0]).toHaveAttribute('href', '/teams/az')
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'low' } })
  expect(names()).toEqual(['Low Era'])
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz' } })
  expect(screen.getByRole('status')).toHaveTextContent('No qualified players match')
})

it('shows the ERA value next to its rank', () => {
  render(<KeyPlayers batters={[]} rotation={[pitcher(5, 'Ace', 2.53)]} bullpen={[]} pitcherRanks={{ 5: { era: 46 } }} />)
  expect(screen.getByText(/2\.53 ERA/)).toHaveTextContent('2.53 ERA46')
})

it('ranks fewer runs allowed first, shares ties, and shows one code per team', () => {
  const team = (teamId: number, adjRunsAllowedPerGame: number) => ({ teamId, teamName: `T${teamId}`, adjRunsAllowedPerGame }) as TeamMetrics
  const ranks = mlbRanks([team(1, 4.5), team(2, 3.9), team(3, 3.9)], 'adjRunsAllowedPerGame')
  expect([ranks.get(2), ranks.get(3), ranks.get(1)]).toEqual([1, 1, 3])
  expect(['KCR', 'TBR', 'CHA', 'WAS', 'LAD'].map(displayAbbrev)).toEqual(['KC', 'TB', 'CWS', 'WSH', 'LAD'])
})
