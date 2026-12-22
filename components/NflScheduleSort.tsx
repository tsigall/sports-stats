'use client'

import { useSyncExternalStore, type ReactNode } from 'react'

const KEY = 'nflGamesSort'

function subscribe(refresh: () => void) {
  window.addEventListener('storage', refresh)
  window.addEventListener('nfl-games-sort', refresh)
  return () => {
    window.removeEventListener('storage', refresh)
    window.removeEventListener('nfl-games-sort', refresh)
  }
}

function getSort() {
  try { return localStorage.getItem(KEY) === 'quality' ? 'quality' : 'time' } catch { return 'time' }
}

/** Switches between two server-rendered orders. The choice is saved, so it holds from week to week. */
export default function NflScheduleSort({ nav, byTime, byQuality }: { nav: ReactNode; byTime: ReactNode; byQuality: ReactNode }) {
  const sort = useSyncExternalStore(subscribe, getSort, () => 'time')
  function change(next: string) {
    try { localStorage.setItem(KEY, next) } catch { /* Storage is blocked: the order stays by kickoff. */ }
    window.dispatchEvent(new Event('nfl-games-sort'))
  }
  return <>
    <div className="nfl-schedule-bar">
      {nav}
      <div className="nfl-filters" role="group" aria-label="Sort games">
        <button aria-pressed={sort === 'time'} onClick={() => change('time')}>Kickoff</button>
        <button aria-pressed={sort === 'quality'} title="Best matchups first: the average of both teams' Adj Net EPA minus half the gap between them" onClick={() => change('quality')}>Quality</button>
      </div>
    </div>
    {sort === 'quality' ? byQuality : byTime}
  </>
}
