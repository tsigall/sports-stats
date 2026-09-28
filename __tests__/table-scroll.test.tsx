import React from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import TableScroll from '../components/TableScroll'

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

it('pins the real interactive header below navigation and releases at the table end', () => {
  let scroll = 0
  let navHeight = 48
  const frames: FrameRequestCallback[] = []
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { frames.push(callback); return frames.length })
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const shift = Number(this.style.transform.match(/translateY\((.*)px\)/)?.[1] ?? 0)
    const top = this.tagName === 'NAV' ? 0 : 200 - scroll + (this.tagName === 'THEAD' ? shift : 0)
    const height = this.tagName === 'NAV' ? navHeight : this.tagName === 'THEAD' ? 30 : 600
    return { top, bottom: top + height, height, left: 0, right: 500, width: 500, x: 0, y: top, toJSON() {} }
  })
  const sort = vi.fn()
  render(<><nav className="sports-nav" /><TableScroll><table><thead><tr><th><button onClick={sort}>Sort</button></th></tr></thead><tbody><tr><td>Value</td></tr></tbody></table></TableScroll></>)
  const header = screen.getByRole('columnheader').parentElement!.parentElement!
  const tick = () => { fireEvent.scroll(window); frames.splice(0).forEach(callback => callback(0)) }
  expect(header.style.transform).toBe('translateY(0px)')
  scroll = 300
  tick()
  expect(header.getBoundingClientRect().top).toBe(48)
  tick() // Repeated frames must not accumulate the prior translation.
  expect(header.getBoundingClientRect().top).toBe(48)
  fireEvent.click(screen.getByRole('button', { name: 'Sort' }))
  expect(sort).toHaveBeenCalledOnce()
  expect(screen.getAllByRole('columnheader')).toHaveLength(1)
  navHeight = 82
  tick()
  expect(header.getBoundingClientRect().top).toBe(82)
  scroll = 790
  tick()
  expect(header.getBoundingClientRect().bottom).toBe(screen.getByRole('table').getBoundingClientRect().bottom)
  scroll = 0
  tick()
  expect(header.style.transform).toBe('translateY(0px)')
})
