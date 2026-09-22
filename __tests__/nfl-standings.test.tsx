import React from 'react'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import NflStandings from '../components/NflStandings'
import type { NflEpaTeam } from '../lib/nfl-epa'
import { conferencePlayoffOrder, formatNflRecord } from '../lib/nfl-api'

afterEach(cleanup)

function conferenceTeams(conference: 'AFC' | 'NFC'): NflEpaTeam[] {
  return Array.from({ length: 16 }, (_, i) => ({
    id: `${conference}-${i + 1}`, name: `${conference} Team ${i + 1}`, abbreviation: `T${i + 1}`, conference, division: `${conference} ${['East', 'North', 'South', 'West'][i % 4]}`,
    net: (conference === 'AFC' ? 32 : 16) - i, offense: null, defense: null, offSuccess: null, defSuccess: null, offPlays: 0, defPlays: 0, epaGames: 1,
    playoffSeed: i + 1, wins: i === 3 ? 0 : 1, losses: i === 3 ? 1 : 0, ties: 0, games: 1,
    pointsFor: null, pointsAgainst: null, margin: null, scored: null, allowed: null,
  })).reverse()
}

it('uses provider seeding ahead of record, name, or source row order', () => {
  const ordered = conferencePlayoffOrder(conferenceTeams('NFC'), 'NFC')!
  expect(ordered.map(t => t.playoffSeed)).toEqual(Array.from({ length: 16 }, (_, i) => i + 1))
  expect(ordered[3].wins).toBe(0)
  expect(ordered[4].wins).toBe(1)
})

it('does not invent playoff order for partial, duplicate, missing, or preseason seeds', () => {
  const teams = conferenceTeams('AFC')
  expect(conferencePlayoffOrder(teams.slice(1), 'AFC')).toBeNull()
  for (const seed of [null, 0, 1.5, 17, 1]) {
    expect(conferencePlayoffOrder([{ ...teams[0], playoffSeed: seed }, ...teams.slice(1)], 'AFC')).toBeNull()
  }
  expect(conferencePlayoffOrder(teams.map(t => ({ ...t, games: 0 })), 'AFC')).toBeNull()
})

it('shows both conferences with exactly seven playoff positions and a cutoff', () => {
  render(<NflStandings teams={[...conferenceTeams('AFC'), ...conferenceTeams('NFC')]} />)
  for (const conference of ['AFC', 'NFC']) {
    const table = screen.getByRole('table', { name: new RegExp(`${conference} playoff standings`) })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(16)
    expect(rows[0]).toHaveTextContent(`${conference} Team 1`)
    expect(within(rows[0]).getByRole('rowheader')).toHaveTextContent(`${conference} East`)
    expect(within(rows[1]).getByRole('rowheader')).toHaveTextContent(`${conference} North`)
    for (let seed = 5; seed <= 7; seed++) {
      expect(within(rows[seed - 1]).getByRole('rowheader')).toHaveTextContent(`Wild Card ${seed - 4}`)
    }
    expect(within(rows[7]).getByRole('rowheader')).not.toHaveTextContent(/Wild Card|East|North|South|West/)
    expect(rows.filter(row => row.classList.contains('playoff-row'))).toHaveLength(7)
    expect(rows[6]).toHaveClass('cutline-row')
    expect(rows[7]).toHaveTextContent('outside playoff position')
  }
})

it('keeps a valid conference visible when the other conference lacks seeding', () => {
  render(<NflStandings teams={[...conferenceTeams('AFC'), ...conferenceTeams('NFC').map(t => ({ ...t, playoffSeed: null }))]} />)
  expect(screen.getAllByRole('table')).toHaveLength(1)
  expect(screen.getByRole('status')).toHaveTextContent('NFC playoff seeding is unavailable')
})

it('includes ties only when present', () => {
  expect(formatNflRecord({ wins: 2, losses: 0, ties: 0 })).toBe('2–0')
  expect(formatNflRecord({ wins: 1, losses: 0, ties: 1 })).toBe('1–0–1')
})

 it('uses league-wide EPA ranks, not conference seeds or a top-25 cutoff', () => {
  render(<NflStandings teams={[...conferenceTeams('AFC'), ...conferenceTeams('NFC')]} />)
  const table = screen.getByRole('table', { name: /NFC playoff standings/ })
  const rows = within(table).getAllByRole('row').slice(1)
  expect(within(rows[0]).getByLabelText('EPA rank 17')).toHaveTextContent('17')
  expect(within(rows[15]).getByLabelText('EPA rank 32')).toHaveTextContent('32')
  expect(within(rows[0]).getAllByRole('cell')[0]).toHaveTextContent('1')
})
