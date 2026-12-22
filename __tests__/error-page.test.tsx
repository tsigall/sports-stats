import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import ErrorPage from '../app/error'

it('names no sport and refetches on retry', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const retry = vi.fn()
  render(<ErrorPage error={new Error('x')} unstable_retry={retry} />)
  expect(document.body).not.toHaveTextContent('MLB')
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(retry).toHaveBeenCalledOnce()
})
