import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nbaGameLog } from '../lib/nba-ratings'
import { nbaSnapshot } from '../lib/nba-data'
import type { NbaLiveGame } from '../lib/nba-api'

const notFound = vi.fn(() => { throw new Error('NEXT_NOT_FOUND') })
vi.mock('next/navigation', () => ({ notFound: () => notFound() }))
const fetchNbaTeamSchedule = vi.fn()
vi.mock('../lib/nba-api', async () => ({ ...(await vi.importActual<object>('../lib/nba-api')), fetchNbaTeamSchedule: (...args: unknown[]) => fetchNbaTeamSchedule(...args) }))

import NbaTeamPage from '../app/nba/teams/[team]/page'

const BOS = '2'
const log = nbaGameLog(nbaSnapshot.games, BOS)
const live = (row: (typeof log)[number]): NbaLiveGame => ({
  id: row.gameId, date: `${row.date.slice(0, 10)}T00:30Z`, homeId: row.home ? BOS : row.opponentId, awayId: row.home ? row.opponentId : BOS,
  completed: true, state: 'post', status: 'Final', homeScore: row.home ? row.points : row.opponentPoints, awayScore: row.home ? row.opponentPoints : row.points,
  neutral: false, note: null, broadcast: '', seasonType: 2, cupFinal: false,
})
const future = (id: string, homeId: string, awayId: string): NbaLiveGame => ({
  id, date: '2099-01-10T00:30:00Z', homeId, awayId, completed: false, state: 'pre', status: 'Scheduled', homeScore: null, awayScore: null,
  neutral: false, note: null, broadcast: '', seasonType: 2, cupFinal: false,
})
const schedule = () => [...log.slice(0, 3).map(live), future('f1', BOS, '5'), future('f2', '5', BOS)]

const renderPage = async (team: string) => render(await NbaTeamPage({ params: Promise.resolve({ team }) }))

beforeEach(() => { fetchNbaTeamSchedule.mockReset(); notFound.mockClear() })
afterEach(cleanup)

describe('NBA team page', () => {
  it('leaves the NBA Cup final out of the schedule and the projected record', async () => {
    fetchNbaTeamSchedule.mockResolvedValue([...schedule(), { ...future('cup', BOS, '5'), cupFinal: true }])
    await renderPage('bos')
    expect(screen.getByText(/Projected record \(5 scheduled games\)/)).toBeTruthy()
    expect(screen.getByRole('table', { name: /schedule/i }).querySelectorAll('tbody tr')).toHaveLength(5)
  })

  it('renders the hero, six stat boxes, and four factors', async () => {
    fetchNbaTeamSchedule.mockResolvedValue(schedule())
    await renderPage('bos')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Boston Celtics')
    expect(screen.getByText(/AdjEM rank \d+ of 30/)).toBeTruthy()
    const boxes = document.querySelectorAll('.stat-box')
    expect(boxes).toHaveLength(6)
    expect([...boxes].every(box => /of 30/.test(box.textContent ?? ''))).toBe(true)
    expect(screen.getByText('Luck').getAttribute('title')).toMatch(/Actual win%/)
    const factors = screen.getByRole('table', { name: /four factors/i })
    for (const label of ['eFG%', 'TO%', 'OR%', 'FT Rate', '3PA Rate']) expect(within(factors).getByText(label)).toBeTruthy()
    expect(within(factors).getAllByRole('row')[1].textContent).toMatch(/\d{2}\.\d\d+/)
  })

  it('shows completed games with W/L, an en dash score and advanced numbers', async () => {
    fetchNbaTeamSchedule.mockResolvedValue(schedule())
    await renderPage('bos')
    const row = screen.getByRole('table', { name: /schedule/i }).querySelectorAll('tbody tr')[0]
    const first = log[0]
    expect(row.textContent).toContain(`${first.win ? 'W' : 'L'} ${Math.max(first.points, first.opponentPoints)}–${Math.min(first.points, first.opponentPoints)}`)
    expect(row.textContent).toContain(first.tempo.toFixed(1))
    expect(row.textContent).toContain(first.offense.toFixed(1))
    expect(row.textContent).toContain(first.defense.toFixed(1))
  })

  it('shows projected results and win probability for future games without advanced numbers', async () => {
    fetchNbaTeamSchedule.mockResolvedValue(schedule())
    await renderPage('bos')
    const rows = screen.getByRole('table', { name: /schedule/i }).querySelectorAll('tbody tr')
    const cells = rows[3].querySelectorAll('td')
    expect(cells[1].textContent).toMatch(/^[WL] \d+–\d+$/)
    expect(cells[1].className).toContain('nba-team-projected')
    expect(cells[2].textContent).toMatch(/^\d+%$/)
    expect([cells[3], cells[4], cells[5]].map(c => c.textContent)).toEqual(['', '', ''])
    expect(screen.getByText(/Projected record \(5 scheduled games\)/)).toBeTruthy()
  })

  it('resolves the ESPN alias slug and calls notFound for unknown teams', async () => {
    fetchNbaTeamSchedule.mockResolvedValue(schedule())
    await renderPage('gs')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Golden State Warriors')
    cleanup()
    await expect(renderPage('nope')).rejects.toThrow('NEXT_NOT_FOUND')
    expect(notFound).toHaveBeenCalled()
  })

  it('still lists played games from the snapshot when the schedule fetch fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    fetchNbaTeamSchedule.mockRejectedValue(new Error('down'))
    await renderPage('bos')
    expect(screen.getByText('The upcoming schedule is temporarily unavailable.')).toBeTruthy()
    expect(screen.getByRole('table', { name: /schedule/i }).querySelectorAll('tbody tr')).toHaveLength(log.length)
    expect(screen.queryByText(/Projected record/)).toBeNull()
    error.mockRestore()
  })
})
