import { describe, it, expect } from 'vitest'
import { todayEastern, shiftDate, formatDateLabel } from '../lib/dates'

describe('todayEastern', () => {
  it('returns a YYYY-MM-DD string', () => {
    expect(todayEastern()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})

describe('shiftDate', () => {
  it('shifts within a month', () => {
    expect(shiftDate('2026-06-09', 1)).toBe('2026-06-10')
    expect(shiftDate('2026-06-09', -1)).toBe('2026-06-08')
  })

  it('crosses month boundaries', () => {
    expect(shiftDate('2026-06-30', 1)).toBe('2026-07-01')
    expect(shiftDate('2026-07-01', -1)).toBe('2026-06-30')
  })

  it('crosses year boundaries', () => {
    expect(shiftDate('2026-12-31', 1)).toBe('2027-01-01')
    expect(shiftDate('2027-01-01', -1)).toBe('2026-12-31')
  })

  it('handles leap years', () => {
    expect(shiftDate('2028-02-28', 1)).toBe('2028-02-29')
    expect(shiftDate('2026-02-28', 1)).toBe('2026-03-01')
  })
})

describe('formatDateLabel', () => {
  it('formats YYYY-MM-DD into a readable label', () => {
    expect(formatDateLabel('2026-06-09')).toBe('Tue, Jun 9, 2026')
  })
})
