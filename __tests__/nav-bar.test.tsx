import React from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import NavBar from '../components/NavBar'

let pathname = '/'
vi.mock('next/navigation', () => ({ usePathname: () => pathname }))

afterEach(cleanup)

it('links the brand to NFL and MLB rankings to /mlb, with MLB active on /mlb', () => {
  pathname = '/mlb'
  render(<NavBar />)
  expect(screen.getByRole('link', { name: 'Sports Stats' })).toHaveAttribute('href', '/nfl')
  expect(screen.getByRole('link', { name: 'MLB' })).toHaveAttribute('href', '/mlb')
  expect(screen.getByRole('link', { name: 'MLB' })).toHaveAttribute('aria-current', 'true')
  const rankings = screen.getByRole('link', { name: 'Rankings' })
  expect(rankings).toHaveAttribute('href', '/mlb')
  expect(rankings).toHaveClass('nav-link-active')
  expect(screen.getByRole('link', { name: 'Divisions' })).not.toHaveClass('nav-link-active')
})

it('shows NFL navigation as active on NFL pages', () => {
  pathname = '/nfl'
  render(<NavBar />)
  expect(screen.getByRole('link', { name: 'NFL' })).toHaveAttribute('aria-current', 'true')
  expect(screen.getByRole('link', { name: 'MLB' })).not.toHaveAttribute('aria-current')
  expect(screen.getByRole('link', { name: 'Rankings' })).toHaveAttribute('href', '/nfl')
  expect(screen.getByRole('link', { name: 'Rankings' })).toHaveClass('nav-link-active')
})

it('shows NBA sub-navigation with the active page marked', () => {
  pathname = '/nba'
  const { unmount } = render(<NavBar />)
  expect(screen.getByRole('link', { name: 'NBA' })).toHaveAttribute('aria-current', 'true')
  expect(screen.getByRole('link', { name: 'Rankings' })).toHaveAttribute('href', '/nba')
  expect(screen.getByRole('link', { name: 'Rankings' })).toHaveAttribute('aria-current', 'page')
  expect(screen.getByRole('link', { name: 'Standings' })).toHaveAttribute('href', '/nba/standings')
  expect(screen.getByRole('link', { name: 'Games' })).toHaveAttribute('href', '/nba/games')
  expect(screen.getByRole('link', { name: 'Games' })).not.toHaveClass('nav-link-active')
  unmount()
  pathname = '/nba/games'
  render(<NavBar />)
  expect(screen.getByRole('link', { name: 'Games' })).toHaveClass('nav-link-active')
  expect(screen.getByRole('link', { name: 'Games' })).toHaveAttribute('aria-current', 'page')
  expect(screen.getByRole('link', { name: 'Rankings' })).not.toHaveClass('nav-link-active')
})
