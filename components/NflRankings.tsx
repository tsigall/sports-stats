'use client'

import { useSyncExternalStore, type CSSProperties } from 'react'
import Link from 'next/link'
import type { NflEpaTeam } from '@/lib/nfl-epa'
import { formatNflRecord, nflTeamHref } from '../lib/nfl-api'
import colors from '../data/nfl-colors.json'
import { getNflRanks } from '../lib/nfl-rankings'

type Sort = 'adjNet' | 'adjOffense' | 'adjDefense' | 'offSuccess' | 'defSuccess' | 'margin' | 'wins'
const lowerIsBetter: Sort[] = ['adjDefense', 'defSuccess']
const columns: [Sort, string, string, string][] = [
  ['adjNet', 'Adj Net', 'Adj', 'Opponent-adjusted offensive minus defensive EPA/play; higher is better'],
  ['adjOffense', 'Adj Off', 'AdjO', 'Offensive EPA per play adjusted for opposing defenses; higher is better'],
  ['adjDefense', 'Adj Def', 'AdjD', 'EPA allowed per play adjusted for opposing offenses; lower is better'],
  ['offSuccess', 'Off SR', 'OSR', 'Offensive plays with positive EPA'],
  ['defSuccess', 'Def SR', 'DSR', 'Opponent plays with positive EPA; lower is better'],
  ['margin', 'Diff/G', 'Diff', 'Current point differential per game'],
]
/** Phones show one set of columns at a time; "More" swaps to these. */
const moreColumns: Sort[] = ['offSuccess', 'defSuccess']
const phoneSet = (key: Sort) => `${moreColumns.includes(key) ? 'col-more' : 'col-core'}${key === 'margin' ? ' col-diff' : ''}`

// Keep the default table in the static HTML, then read the shared URL on hydration.
function subscribeToView(refresh: () => void) {
  window.addEventListener('popstate', refresh)
  window.addEventListener('nfl-view-change', refresh)
  return () => {
    window.removeEventListener('popstate', refresh)
    window.removeEventListener('nfl-view-change', refresh)
  }
}

function replaceView(changes: Record<string, string | null>) {
  const url = new URL(window.location.href)
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) url.searchParams.delete(key)
    else url.searchParams.set(key, value)
  }
  window.history.replaceState(null, '', url.href)
  // replaceState does not emit popstate.
  window.dispatchEvent(new Event('nfl-view-change'))
}

export default function NflRankings({ teams, title, dataThrough }: { teams: NflEpaTeam[]; title: string; dataThrough?: string }) {
  const search = useSyncExternalStore(subscribeToView, () => window.location.search, () => '')
  const params = new URLSearchParams(search)
  const conf = params.get('conference')
  const conference = conf === 'AFC' || conf === 'NFC' ? conf : 'All'
  const requested = params.get('sort')
  const sort = requested === 'wins' ? 'wins' : columns.find(([key]) => key === requested)?.[0] ?? 'adjNet'
  const direction = params.get('dir')
  const ascending = direction === 'asc' || (direction !== 'desc' && lowerIsBetter.includes(sort))
  const more = params.get('more') === '1'
  const ranks = new Map<Sort, Map<string, number | null>>(
    (['wins', ...columns.map(([key]) => key)] as Sort[]).map(key => [
      key,
      getNflRanks(teams, key, lowerIsBetter.includes(key)),
    ]),
  )
  const rows = teams.filter(t => conference === 'All' || t.conference === conference).sort((a, b) => {
    const av = a[sort], bv = b[sort]
    if (av == null) return bv == null ? a.name.localeCompare(b.name) : 1
    if (bv == null) return -1
    return (ascending ? av - bv : bv - av) || a.name.localeCompare(b.name)
  })
  function changeSort(key: Sort) {
    const nextAscending = sort === key ? !ascending : lowerIsBetter.includes(key)
    replaceView({
      sort: key === 'adjNet' ? null : key,
      dir: nextAscending === lowerIsBetter.includes(key) ? null : nextAscending ? 'asc' : 'desc',
    })
  }
  function format(team: NflEpaTeam, key: Sort) {
    const value = team[key]
    if (value == null) return '—'
    if (key === 'offSuccess' || key === 'defSuccess') return `${(value * 100).toFixed(1)}%`
    return `${value > 0 ? '+' : ''}${value.toFixed(key === 'margin' ? 1 : 3)}`
  }
  function tone(team: NflEpaTeam, key: Sort) {
    const value = team[key]
    if (key !== 'adjNet' || value == null) return ''
    return value > 0 ? 'td-metric-pos' : value < 0 ? 'td-metric-neg' : ''
  }
  function metricWithRank(team: NflEpaTeam, key: Sort) {
    const value = format(team, key)
    return <>{value}{rankSuffix(team, key)}</>
  }
  function rankSuffix(team: NflEpaTeam, key: Sort) {
    const teamRank = ranks.get(key)?.get(team.id)
    return teamRank && <span className="metric-rank" aria-label={`League rank ${teamRank}`}>{teamRank}</span>
  }
  const arrow = (key: Sort) => sort === key ? ascending ? ' ↑' : ' ↓' : ''
  return <>
    <div className="nfl-bar">
      <h1>{title}</h1>
      {dataThrough && <span className="nfl-bar-tag">Thru {dataThrough}</span>}
      <div className="nfl-bar-controls">
        <div className="nfl-filters" role="group" aria-label="Filter by conference">
          {['All', 'AFC', 'NFC'].map(c => <button key={c} aria-pressed={conference === c} aria-label={c === 'All' ? 'All 32 teams' : c} onClick={() => replaceView({ conference: c === 'All' ? null : c })}>{c}</button>)}
        </div>
        <button className="nfl-more-toggle" aria-pressed={more} onClick={() => replaceView({ more: more ? null : '1' })}>More</button>
      </div>
    </div>
    <table className={`data-table nfl-table nfl-epa-table nfl-rank-table table-sticky${more ? ' show-more' : ''}`}>
      <caption className="sr-only">Regular-season NFL teams ranked by opponent-adjusted net EPA per play</caption>
      <thead><tr><th scope="col" aria-label="Rank">#</th><th scope="col" className="th-left">Team</th>
        <th scope="col" aria-sort={sort === 'wins' ? ascending ? 'ascending' : 'descending' : 'none'}><button title="Sort by wins" aria-label="Record: sort by wins" onClick={() => changeSort('wins')}>W-L{arrow('wins')}</button></th>
        {columns.map(([key, label, short, description]) => <th key={key} scope="col" className={phoneSet(key)} aria-sort={sort === key ? ascending ? 'ascending' : 'descending' : 'none'}><button title={description} onClick={() => changeSort(key)}><span className="label-full">{label}</span><span className="label-short" aria-hidden="true">{short}</span>{arrow(key)}</button></th>)}
        <th scope="col" className="col-more col-plays" title="Eligible offensive / defensive plays in the EPA dataset"><span className="label-full">Plays O/D</span><span className="label-short" aria-hidden="true">Plays</span></th>
      </tr></thead>
      <tbody>{rows.map((team, i) => {
        const palette = colors[team.abbreviation as keyof typeof colors]
        const style = palette ? { '--team-primary': `#${palette.primary}`, '--team-secondary': `#${palette.secondary}` } as CSSProperties : undefined
        return <tr key={team.id} className={i % 2 ? 'row-odd' : ''}>
          <td>{ranks.get('adjNet')?.get(team.id) ?? '—'}</td><th scope="row" className="td-left td-primary nfl-team-cell" style={style}><span className="nfl-team-mark" aria-hidden="true" /><Link href={nflTeamHref(team.abbreviation)} prefetch={false} className="nfl-team-name"><span className="nfl-team-full">{team.name}</span><abbr className="nfl-team-short" title={team.name}>{team.abbreviation || team.name}</abbr></Link></th>
          <td className="col-record" aria-label={`Record: ${formatNflRecord(team)}; league wins rank ${ranks.get('wins')?.get(team.id) ?? 'unranked'}`}>{formatNflRecord(team)}{rankSuffix(team, 'wins')}</td>
          {columns.map(([key]) => <td key={key} className={`${phoneSet(key)} ${tone(team, key)}`.trim()}>{metricWithRank(team, key)}</td>)}
          <td className="col-more col-plays">{team.offense === null ? '—' : team.offPlays} / {team.defense === null ? '—' : team.defPlays}</td>
        </tr>
      })}</tbody>
    </table>
  </>
}
