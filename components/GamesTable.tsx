'use client'

import { useSyncExternalStore, type ReactNode } from 'react'
import Link from 'next/link'
import TeamNameLink from './TeamNameLink'
import './nfl-schedule.css'
import './mlb-schedule.css'

export interface GameRow {
  gameId: number
  gameTime: string        // "7:10 PM ET" — used for display; rows arrive pre-sorted by time
  status: string          // 'Preview' | 'Live' | 'Final'
  homeAbbrev: string
  awayAbbrev: string
  homeName: string        // nickname, e.g. "Dodgers"
  awayName: string
  homeScore?: number
  awayScore?: number
  homeRank?: number
  awayRank?: number
  homeRecord?: string     // "38–26" — desktop only
  awayRecord?: string
  homeForm?: 'up' | 'down'   // hot/cold arrow when recent form diverges from season level
  awayForm?: 'up' | 'down'
  divisionTag?: string    // e.g. "AL East" when both teams share a division
  homeStarter?: string    // probable pitcher last name (undefined = TBD)
  awayStarter?: string
  currentInning?: number  // live games only
  inningState?: string    // 'Top' | 'Middle' | 'Bottom' | 'End'
  qualityScore: number    // matchup quality from season strength of both teams
  qualityRank?: number    // rank among the slate's non-final games (1 = best)
  projWinPct?: number     // win probability for the favored team (0-1)
  projFavoredAbbrev?: string
}

type SortKey = 'time' | 'quality'
const KEY = 'gamesSort'
const QUALITY_TITLE = "The average of both teams' AdjRM/G minus half the gap between them; the small number ranks games that are not final"
const PROJECTION_TITLE = "The favored team's win probability from season AdjRM/G, last-15 form, injuries and home field"
const INNING: Record<string, string> = { Top: 'Top', Bottom: 'Bot', Middle: 'Mid', End: 'End' }

function subscribe(refresh: () => void) {
  window.addEventListener('storage', refresh)
  window.addEventListener('mlb-games-sort', refresh)
  return () => {
    window.removeEventListener('storage', refresh)
    window.removeEventListener('mlb-games-sort', refresh)
  }
}
function getSort(): SortKey {
  try { return localStorage.getItem(KEY) === 'quality' ? 'quality' : 'time' } catch { return 'time' }
}
function changeSort(next: SortKey) {
  try { localStorage.setItem(KEY, next) } catch { /* Storage is blocked: the order stays by time. */ }
  window.dispatchEvent(new Event('mlb-games-sort'))
}

function Team({ abbrev, name, rank, record, form, score }: {
  abbrev: string; name: string; rank?: number; record?: string; form?: 'up' | 'down'; score?: number | string
}) {
  return <span className="nfl-schedule-team">
    <span className="mlb-schedule-side">
      <TeamNameLink abbreviation={abbrev} nickname={name} rank={rank ?? null} />
      {form && <span className={`mlb-schedule-extra form-${form}`} role="img" aria-label={form === 'up' ? 'Recent form above season level' : 'Recent form below season level'}>{form === 'up' ? '↑' : '↓'}</span>}
      {record && <span className="mlb-schedule-extra mlb-schedule-record">{record}</span>}
    </span>
    {score !== undefined && <strong className="nfl-schedule-score">{score}</strong>}
  </span>
}

export default function GamesTable({ rows, nav }: { rows: GameRow[]; nav: ReactNode }) {
  const sort = useSyncExternalStore(subscribe, getSort, () => 'time' as const)
  // Time groups the slate by state; quality is one flat list.
  const groups = sort === 'quality'
    ? [{ label: '', rows: [...rows].sort((a, b) => b.qualityScore - a.qualityScore) }]
    : [
        { label: 'Live', rows: rows.filter(r => r.status === 'Live') },
        { label: 'Upcoming', rows: rows.filter(r => r.status !== 'Live' && r.status !== 'Final') },
        { label: 'Final', rows: rows.filter(r => r.status === 'Final') },
      ].filter(g => g.rows.length > 0)

  return <>
    <div className="nfl-schedule-bar">
      {nav}
      <div className="nfl-filters" role="group" aria-label="Sort games">
        <button aria-pressed={sort === 'time'} onClick={() => changeSort('time')}>Time</button>
        <button aria-pressed={sort === 'quality'} title={QUALITY_TITLE} onClick={() => changeSort('quality')}>Quality</button>
      </div>
    </div>
    <div className="nfl-schedule mlb-schedule">
      <div className="nfl-schedule-heading">
        <span>Matchups</span>
        <span className="mlb-schedule-heading-values"><span title={QUALITY_TITLE}>Quality</span><span title={PROJECTION_TITLE}>Win %</span></span>
      </div>
      {groups.map(group => <section key={group.label || 'all'}>
        {sort === 'time' && groups.length > 1 && <h2 className="nfl-schedule-day">{group.label}</h2>}
        <ol className="nfl-schedule-list">
          {group.rows.map(row => {
            const live = row.status === 'Live', final = row.status === 'Final'
            const showScore = live || final
            const inning = row.inningState && row.currentInning !== undefined ? `${INNING[row.inningState] ?? row.inningState} ${row.currentInning}` : 'Live'
            const side = (name: string, score?: number) => `${name}${showScore ? ` ${score ?? 'score unavailable'}` : ''}`
            const topThree = !final && row.qualityRank !== undefined && row.qualityRank <= 3
            return <li key={row.gameId} className={`nfl-schedule-row${live ? ' nfl-schedule-live' : ''}`}>
              <Link href={`/matchup/${row.gameId}`} prefetch={false} className="nfl-schedule-timing"
                aria-label={`${side(row.awayName, row.awayScore)} at ${side(row.homeName, row.homeScore)}, ${live ? inning : final ? 'final' : row.gameTime}, matchup details`}>
                {showScore ? <span className="nfl-schedule-status">{live ? inning : 'Final'}</span> : <time>{row.gameTime}</time>}
              </Link>
              <div className="nfl-schedule-matchup">
                <Team abbrev={row.awayAbbrev} name={row.awayName} rank={row.awayRank} record={row.awayRecord} form={row.awayForm} score={showScore ? row.awayScore ?? '—' : undefined} />
                <span className="nfl-schedule-at" aria-hidden="true">@</span>
                <Team abbrev={row.homeAbbrev} name={row.homeName} rank={row.homeRank} record={row.homeRecord} form={row.homeForm} score={showScore ? row.homeScore ?? '—' : undefined} />
              </div>
              <span className="mlb-schedule-tag">{row.divisionTag}</span>
              <span className="mlb-schedule-starters">{!final && (row.awayStarter || row.homeStarter) ? `${row.awayStarter ?? 'TBD'} v ${row.homeStarter ?? 'TBD'}` : ''}</span>
              <span className={`mlb-schedule-quality${topThree ? ' mlb-schedule-top' : ''}`}>
                {row.qualityScore >= 0 ? '+' : ''}{row.qualityScore.toFixed(1)}
                <span className="metric-rank" aria-label={!final && row.qualityRank ? `Quality rank ${row.qualityRank}` : undefined}>{final ? '' : row.qualityRank}</span>
              </span>
              <span className="mlb-schedule-projection">{showScore ? '' : row.projWinPct && row.projFavoredAbbrev ? `${row.projFavoredAbbrev} ${Math.round(row.projWinPct * 100)}%` : '—'}</span>
            </li>
          })}
        </ol>
      </section>)}
    </div>
  </>
}
