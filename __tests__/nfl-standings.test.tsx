import React from 'react'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import NflStandings from '../components/NflStandings'
import type { NflEpaTeam } from '../lib/nfl-epa'
import { conferencePlayoffOrder, formatNflRecord } from '../lib/nfl-api'
import type { PlayoffStandings } from '../lib/nfl-tiebreakers'

afterEach(cleanup)

function conferenceTeams(conference: 'AFC' | 'NFC'): NflEpaTeam[] {
  return Array.from({ length: 16 }, (_, i) => ({
    id: `${conference}-${i + 1}`, name: `${conference} Team ${i + 1}`, abbreviation: `T${i + 1}`, conference, division: `${conference} ${['East', 'North', 'South', 'West'][i % 4]}`,
    net: null, adjNet: (conference === 'AFC' ? 32 : 16) - i, offense: null, defense: null, offSuccess: null, defSuccess: null, offPlays: 0, defPlays: 0, epaGames: 1,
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
    expect(rows[0]).toHaveTextContent(`${conference} East`)
    expect(rows[1]).toHaveTextContent(`${conference} North`)
    for (let seed = 5; seed <= 7; seed++) {
      expect(rows[seed - 1]).toHaveTextContent(`Wild Card ${seed - 4}`)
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

describe('computed seeding', () => {
  // Reverse the provider order: club 16 becomes seed 1.
  const seeding = (tiebreak = false): PlayoffStandings => Object.fromEntries((['AFC', 'NFC'] as const).map(conference => [conference,
    Array.from({ length: 16 }, (_, i) => ({
      teamId: `${conference}-${16 - i}`, seed: i + 1, divisionRank: 1, wins: 1, losses: 0, ties: 0, divisionTiebreak: null,
      seedTiebreak: tiebreak && i === 0 ? {
        procedure: 'wildcard' as const, winner: `${conference}-16`, clubs: [`${conference}-16`, `${conference}-15`], settled: true,
        steps: [{ rule: 'conference-record' as const, label: 'conference record', clubs: [`${conference}-16`, `${conference}-15`], kept: [`${conference}-16`], values: { [`${conference}-16`]: '6–2', [`${conference}-15`]: '5–3' } }],
      } : null,
    }))])) as PlayoffStandings

  it('orders by computed seeds ahead of provider seeds', () => {
    render(<NflStandings teams={[...conferenceTeams('AFC'), ...conferenceTeams('NFC')]} seeding={seeding()} />)
    const rows = within(screen.getByRole('table', { name: /AFC playoff standings in seed order from game results/ })).getAllByRole('row').slice(1)
    expect(rows[0]).toHaveTextContent('AFC Team 16')
    expect(within(rows[0]).getAllByRole('cell')[0]).toHaveTextContent('1')
    expect(rows[6]).toHaveClass('cutline-row')
    expect(screen.queryByText(/tiebreakers \(/)).toBeNull()
  })

  it('lists the decisive tiebreaker in a closed disclosure', () => {
    render(<NflStandings teams={[...conferenceTeams('AFC'), ...conferenceTeams('NFC')]} seeding={seeding(true)} />)
    const summary = screen.getByText('AFC tiebreakers (1)')
    expect(summary.closest('details')).not.toHaveAttribute('open')
    expect(summary.closest('details')).toHaveTextContent('T16 wins tiebreaker over T15 — conference record (6–2 vs 5–3)')
  })

  it('falls back to provider seeds when no computed seeding is given', () => {
    render(<NflStandings teams={[...conferenceTeams('AFC'), ...conferenceTeams('NFC')]} seeding={null} />)
    const rows = within(screen.getByRole('table', { name: /AFC playoff standings in ESPN seed order/ })).getAllByRole('row').slice(1)
    expect(rows[0]).toHaveTextContent('AFC Team 1')
  })
})
