import React from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import ThemeToggle from '../components/ThemeToggle'

beforeEach(() => {
  // Node's native localStorage can shadow jsdom's storage in this test runtime.
  const values = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  })
})

afterEach(() => {
  cleanup()
  document.documentElement.removeAttribute('data-theme')
  vi.unstubAllGlobals()
})

it('uses the pre-paint theme and persists changes in both directions', async () => {
  document.documentElement.setAttribute('data-theme', 'dark')
  render(<ThemeToggle />)
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Switch to light mode' }))
  })
  expect(document.documentElement).toHaveAttribute('data-theme', 'light')
  expect(localStorage.getItem('theme')).toBe('light')
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }))
  })
  expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
  expect(localStorage.getItem('theme')).toBe('dark')
})

it('updates the toggle when the document theme changes externally', async () => {
  document.documentElement.setAttribute('data-theme', 'light')
  render(<ThemeToggle />)
  await act(async () => {
    document.documentElement.setAttribute('data-theme', 'dark')
  })
  expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeInTheDocument()
})
