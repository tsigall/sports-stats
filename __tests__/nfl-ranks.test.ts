import { expect, it } from 'vitest'
import { getNflRanks } from '../lib/nfl-rankings'

it('ranks all 32 teams across conferences without a top-25 cutoff', () => {
  const teams = Array.from({ length: 32 }, (_, index) => ({ id: String(index), name: `Team ${index}`, adjNet: (32 - index) / 100 }))
  const original = [...teams]
  const ranks = getNflRanks(teams)
  expect([...ranks.values()]).toEqual(Array.from({ length: 32 }, (_, i) => i + 1))
  expect(teams).toEqual(original)
})

it('preserves home-page tie ranks and excludes unavailable EPA', () => {
  const ranks = getNflRanks([
    { id: 'missing', name: 'A', adjNet: null },
    { id: 'low', name: 'B', adjNet: -0.1 },
    { id: 'tie2', name: 'D', adjNet: 0.3 },
    { id: 'tie1', name: 'C', adjNet: 0.3 },
    { id: 'zero', name: 'E', adjNet: 0 },
  ])
  expect(Object.fromEntries(ranks)).toEqual({ missing: null, low: 4, tie1: 1, tie2: 1, zero: 3 })
})

it('ranks arbitrary metrics in either direction', () => {
  const teams = [
    { id: 'a', name: 'A', defense: -0.1 },
    { id: 'b', name: 'B', defense: -0.2 },
    { id: 'c', name: 'C', defense: null },
  ]
  expect(Object.fromEntries(getNflRanks(teams, 'defense', true))).toEqual({ a: 2, b: 1, c: null })
})
