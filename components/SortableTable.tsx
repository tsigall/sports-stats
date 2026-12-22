'use client'

import { useState, type CSSProperties, type ReactNode } from 'react'
import Link from 'next/link'
import type { TeamMetrics } from '../lib/types'
import { FORM_ARROW_THRESHOLD } from '../lib/constants'
import { getNflRanks } from '../lib/nfl-rankings'
import { TEAM_COLORS, TEAM_SECONDARY_COLORS } from '../lib/teamConstants'

type Sort = 'adjRunMarginPerGame' | 'l15' | 'adjRunsScoredPerGame' | 'adjRunsAllowedPerGame' | 'projWins' | 'luck' | 'winPct' | 'wins'
const lowerIsBetter: Sort[] = ['adjRunsAllowedPerGame']
const columns: [Exclude<Sort, 'wins'>, string, string, string][] = [
  ['winPct', 'W%', 'W%', 'Win percentage'],
  ['adjRunMarginPerGame', 'AdjRM/G', 'AdjRM', 'Park-adjusted runs scored minus runs allowed per game; higher is better'],
  ['l15', 'L15', 'L15', 'Park-adjusted run margin over the last 15 games; arrows mark form well above or below the season AdjRM/G'],
  ['adjRunsScoredPerGame', 'Off', 'Off', 'Park-adjusted runs scored per game; higher is better'],
  ['adjRunsAllowedPerGame', 'Pit', 'Pit', 'Park-adjusted runs allowed per game; lower is better'],
  ['projWins', 'Proj', 'Proj', 'Projected final record from simulations of every remaining game'],
  ['luck', 'Luck', 'Luck', 'Actual wins minus Pythagorean expected wins'],
]
const rankedKeys: Sort[] = ['wins', 'adjRunMarginPerGame', 'adjRunsScoredPerGame', 'adjRunsAllowedPerGame', 'luck']
/** Phones show one set of columns at a time; "More" swaps to these. */
const moreColumns: Sort[] = ['winPct', 'projWins', 'luck']
const phoneSet = (key: Sort) => moreColumns.includes(key) ? 'col-more' : 'col-core'

interface Props {
  teams: TeamMetrics[]
  title: string
  dataThrough?: string
  /** Team ID to league, for the AL/NL filter. */
  leagues?: Record<number, 'AL' | 'NL'>
  recentMargins?: Record<number, number | null>
  projections?: Record<number, { wins: number; losses: number }>
  children?: ReactNode
}

const signed = (value: number, digits: number) => {
  const rounded = Number(value.toFixed(digits)) || 0 // No "-0.0".
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(digits)}`
}

export default function SortableTable({ teams, title, dataThrough, leagues = {}, recentMargins = {}, projections = {}, children }: Props) {
  const [league, setLeague] = useState('All')
  const [sort, setSort] = useState<Sort>('adjRunMarginPerGame')
  const [ascending, setAscending] = useState(false)
  const [more, setMore] = useState(false)

  const all = teams.map(team => ({
    ...team,
    id: String(team.teamId),
    name: team.teamName,
    l15: recentMargins[team.teamId] ?? null,
    projWins: projections[team.teamId]?.wins ?? null,
    luck: team.gamesPlayed > 0 ? team.wins - team.pythWins : null,
    winPct: team.gamesPlayed > 0 ? team.wins / team.gamesPlayed : null,
  }))
  type Row = (typeof all)[number]
  const ranks = new Map(rankedKeys.map(key => [key, getNflRanks(all, key, lowerIsBetter.includes(key))]))
  const rows = all.filter(t => league === 'All' || leagues[t.teamId] === league).sort((a, b) => {
    const av = a[sort], bv = b[sort]
    if (av == null) return bv == null ? a.name.localeCompare(b.name) : 1
    if (bv == null) return -1
    return (ascending ? av - bv : bv - av) || a.name.localeCompare(b.name)
  })

  function changeSort(key: Sort) {
    setAscending(sort === key ? !ascending : lowerIsBetter.includes(key))
    setSort(key)
  }
  function format(team: Row, key: Exclude<Sort, 'wins'>) {
    const value = team[key]
    if (value == null) return '—'
    if (key === 'winPct') return value.toFixed(3).replace(/^0/, '')
    if (key === 'projWins') return `${value}–${projections[team.teamId].losses}`
    if (key === 'adjRunMarginPerGame') return signed(value, 2)
    if (key === 'l15' || key === 'luck') return signed(value, 1)
    return value.toFixed(2)
  }
  function tone(team: Row, key: Sort) {
    const value = team[key]
    if (key !== 'adjRunMarginPerGame' || value == null) return ''
    return value > 0 ? 'td-metric-pos' : value < 0 ? 'td-metric-neg' : ''
  }
  function suffix(team: Row, key: Sort) {
    if (key === 'l15') {
      const diff = team.l15 === null ? 0 : team.l15 - team.adjRunMarginPerGame
      if (Math.abs(diff) < FORM_ARROW_THRESHOLD) return <span className="metric-rank" />
      return <span className={`metric-rank ${diff > 0 ? 'form-up' : 'form-down'}`} role="img" aria-label={diff > 0 ? 'Better than season' : 'Worse than season'}>{diff > 0 ? '↑' : '↓'}</span>
    }
    const teamRank = ranks.get(key)?.get(team.id)
    return teamRank && <span className="metric-rank" aria-label={`League rank ${teamRank}`}>{teamRank}</span>
  }
  const arrow = (key: Sort) => sort === key ? ascending ? ' ↑' : ' ↓' : ''
  const ariaSort = (key: Sort) => sort === key ? ascending ? 'ascending' : 'descending' : 'none'

  return <>
    <div className="nfl-bar">
      <h1>{title}</h1>
      {dataThrough && <span className="nfl-bar-tag">Thru {dataThrough}</span>}
      <div className="nfl-bar-controls">
        <div className="nfl-filters" role="group" aria-label="Filter by league">
          {['All', 'AL', 'NL'].map(l => <button key={l} aria-pressed={league === l} aria-label={l === 'All' ? 'All 30 teams' : l} onClick={() => setLeague(l)}>{l}</button>)}
        </div>
        <button className="nfl-more-toggle" aria-pressed={more} onClick={() => setMore(!more)}>More</button>
      </div>
    </div>
    {children}
    <table className={`data-table nfl-table nfl-epa-table nfl-rank-table table-sticky${more ? ' show-more' : ''}`}>
      <caption className="sr-only">Regular-season MLB teams ranked by park-adjusted run margin per game</caption>
      <thead><tr><th scope="col" aria-label="Rank">#</th><th scope="col" className="th-left">Team</th>
        <th scope="col" aria-sort={ariaSort('wins')}><button title="Sort by wins" aria-label="Record: sort by wins" onClick={() => changeSort('wins')}>W-L{arrow('wins')}</button></th>
        {columns.map(([key, label, short, description]) => <th key={key} scope="col" className={phoneSet(key)} aria-sort={ariaSort(key)}><button title={description} onClick={() => changeSort(key)}><span className="label-full">{label}</span><span className="label-short" aria-hidden="true">{short}</span>{arrow(key)}</button></th>)}
      </tr></thead>
      <tbody>{rows.map((team, i) => {
        const style = { '--team-primary': TEAM_COLORS[team.abbreviation], '--team-secondary': TEAM_SECONDARY_COLORS[team.abbreviation] } as CSSProperties
        return <tr key={team.id} className={i % 2 ? 'row-odd' : ''}>
          <td>{ranks.get('adjRunMarginPerGame')?.get(team.id) ?? '—'}</td><th scope="row" className="td-left td-primary nfl-team-cell" style={style}><span className="nfl-team-mark" aria-hidden="true" /><Link href={`/teams/${team.abbreviation}`} prefetch={false} className="nfl-team-name"><span className="nfl-team-full">{team.name}</span><abbr className="nfl-team-short" title={team.name}>{team.abbreviation}</abbr></Link></th>
          <td className="col-record" aria-label={`Record: ${team.wins}–${team.losses}; league wins rank ${ranks.get('wins')?.get(team.id) ?? 'unranked'}`}>{team.wins}–{team.losses}{suffix(team, 'wins')}</td>
          {columns.map(([key]) => <td key={key} className={`${phoneSet(key)} ${tone(team, key)}`.trim()}>{format(team, key)}{suffix(team, key)}</td>)}
        </tr>
      })}</tbody>
    </table>
  </>
}
