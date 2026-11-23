import React from 'react'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import NflPlayoffOdds from '../components/NflPlayoffOdds'
import type { NflEpaTeam } from '../lib/nfl-epa'
import type { PlayoffOddsSnapshot } from '../lib/nfl-playoff-odds'

afterEach(cleanup)

const teams: NflEpaTeam[] = Array.from({ length: 32 }, (_, i) => {
  const conference = i < 16 ? 'AFC' : 'NFC'
  return {
    id: String(i), name: `Team ${i}`, abbreviation: `T${i}`, conference,
    division: `${conference} ${['East', 'North', 'South', 'West'][Math.floor((i % 16) / 4)]}`,
    playoffSeed: i % 16 + 1, wins: 2, losses: 0, ties: 0, games: 2,
    pointsFor: null, pointsAgainst: null, margin: null, scored: null, allowed: null,
    offense: null, defense: null, net: null, adjNet: 32 - i, offSuccess: null, defSuccess: null,
    offPlays: 0, defPlays: 0, epaGames: 2,
  }
})
const snapshot = {
  generatedAt: '2026-09-23T20:00:00Z', simulations: 25_000, modelVersion: 'ratings-v1',
  odds: teams.map((team, i) => ({ teamId: team.id, projectedWins: 12 - i / 10, projectedLosses: 5 + i / 10,
    playoffPct: i, divisionPct: i / 2, oneSeedPct: i / 4 })),
} as PlayoffOddsSnapshot

it('keeps experimental odds and the current record distinct, and sorts both conferences by selected probability', () => {
  render(<NflPlayoffOdds teams={teams} snapshot={snapshot} sort="division" />)
  expect(screen.getByRole('heading', { name: 'Experimental playoff odds' })).toBeInTheDocument()
  const afc = screen.getByRole('table', { name: /AFC projected playoff odds/ })
  const rows = within(afc).getAllByRole('row').slice(1)
  expect(rows).toHaveLength(16)
  expect(rows[0]).toHaveTextContent('T15')
  expect(rows[0]).toHaveTextContent('2–0')
  expect(rows[0]).toHaveTextContent('7.5%')
  expect(within(afc).getByRole('columnheader', { name: 'Division' })).toHaveAttribute('aria-sort', 'descending')
  expect(screen.getAllByRole('table')).toHaveLength(2)
})

it('shows an unavailable state when no complete stored projection exists', () => {
  render(<NflPlayoffOdds teams={teams} snapshot={null} />)
  expect(screen.getByRole('status')).toHaveTextContent('awaiting a complete prediction refresh')
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
})
