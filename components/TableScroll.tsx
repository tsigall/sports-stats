'use client'

import { useEffect, useRef, type ComponentProps } from 'react'

/** Keeps the real header (including sort controls) aligned inside the horizontal scroller. */
export default function TableScroll({ className = '', children, ...props }: ComponentProps<'div'>) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const wrapper = ref.current
    const table = wrapper?.querySelector('table')
    const header = table?.tHead
    if (!wrapper || !table || !header) return

    const nav = document.querySelector('.sports-nav')
    let offset = 0
    let frame = 0
    const update = () => {
      frame = 0
      // Subtract our previous translation to recover the header's natural position.
      const headerRect = header.getBoundingClientRect()
      const naturalTop = headerRect.top - offset
      const tableRect = table.getBoundingClientRect()
      const top = Math.max(0, nav?.getBoundingClientRect().bottom ?? 0)
      offset = Math.max(0, Math.min(top - naturalTop, tableRect.bottom - naturalTop - headerRect.height))
      header.style.transform = `translateY(${offset}px)`
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }

    header.classList.add('scrolling-table-header')
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule)
    observer?.observe(table)
    if (nav) observer?.observe(nav)
    // Changes above a table (fonts, images, expanded content) can move its origin.
    observer?.observe(document.body)
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    update()
    return () => {
      observer?.disconnect()
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      cancelAnimationFrame(frame)
      header.classList.remove('scrolling-table-header')
      header.style.removeProperty('transform')
    }
  }, [children])

  return <div {...props} ref={ref} className={`table-scroll ${className}`.trim()}>{children}</div>
}
