'use client'

import { useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { formatNbaRecord } from '../lib/nba-api'

export type NbaRankKey = 'wins' | 'adjEM' | 'adjO' | 'adjD' | 'adjT' | 'luck' | 'sos' | 'oppO' | 'oppD'
export interface NbaRankingRow {
  id: string; name: string; abbr: string; href: string; conference: 'East' | 'West'
  primary: string; secondary: string; wins: number; losses: number
  adjEM: number | null; adjO: number | null; adjD: number | null; adjT: number | null
  luck: number | null; sos: number | null; oppO: number | null; oppD: number | null
  /** League ranks (null = unrated), computed on the server. */
  ranks: Record<NbaRankKey, number | null>
}

type Sort = NbaRankKey
const lowerIsBetter: Sort[] = ['adjD', 'oppD']
const columns: [Exclude<Sort, 'wins'>, string, string, string][] = [
  ['adjEM', 'AdjEM', 'EM', 'Adjusted efficiency margin: AdjO minus AdjD; points per 100 possessions against an average team'],
  ['adjO', 'AdjO', 'AdjO', 'Points scored per 100 possessions against an average defense'],
  ['adjD', 'AdjD', 'AdjD', 'Points allowed per 100 possessions against an average offense; lower is better'],
  ['adjT', 'AdjT', 'AdjT', 'Possessions per 48 minutes against an average-tempo opponent'],
  ['luck', 'Luck', 'Luck', 'Actual win% minus the win% expected from points scored and allowed'],
  ['sos', 'SOS', 'SOS', 'Average AdjEM of opponents played'],
  ['oppO', 'OppO', 'OppO', 'Average AdjO of opponents played'],
  ['oppD', 'OppD', 'OppD', 'Average AdjD of opponents played; lower means tougher defenses'],
]
/** Phones show one set of columns at a time; "More" swaps to these. */
const moreColumns: Sort[] = ['adjT', 'luck', 'sos', 'oppO', 'oppD']
const phoneSet = (key: Sort) => `${moreColumns.includes(key) ? 'col-more' : 'col-core'}${key === 'oppO' || key === 'oppD' ? ' nba-opp' : ''}`

export default function NbaRankings({ teams, title, dataThrough }: { teams: NbaRankingRow[]; title: string; dataThrough?: string }) {
  const [conference, setConference] = useState('All')
  const [sort, setSort] = useState<Sort>('adjEM')
  const [ascending, setAscending] = useState(false)
  const [more, setMore] = useState(false)
  const rows = teams.filter(t => conference === 'All' || t.conference === conference).sort((a, b) => {
    const av = a[sort], bv = b[sort]
    if (av == null) return bv == null ? a.name.localeCompare(b.name) : 1
    if (bv == null) return -1
    return (ascending ? av - bv : bv - av) || a.name.localeCompare(b.name)
  })
  function changeSort(key: Sort) {
    setAscending(sort === key ? !ascending : lowerIsBetter.includes(key))
    setSort(key)
  }
  function format(team: NbaRankingRow, key: Exclude<Sort, 'wins'>) {
    const value = team[key]
    if (value == null) return '—'
    if (key === 'luck') return `${value < 0 ? '-' : '+'}${Math.abs(value).toFixed(3).replace(/^0/, '')}`
    if (key === 'adjEM' || key === 'sos') return `${value > 0 ? '+' : ''}${value.toFixed(2)}`
    return value.toFixed(1)
  }
  function tone(team: NbaRankingRow, key: Sort) {
    const value = team[key]
    if (key !== 'adjEM' || value == null) return ''
    return value > 0 ? 'td-metric-pos' : value < 0 ? 'td-metric-neg' : ''
  }
  function rankSuffix(team: NbaRankingRow, key: Sort) {
    const teamRank = team.ranks[key]
    return teamRank && <span className="metric-rank" aria-label={`League rank ${teamRank}`}>{teamRank}</span>
  }
  const arrow = (key: Sort) => sort === key ? ascending ? ' ↑' : ' ↓' : ''
  const ariaSort = (key: Sort) => sort === key ? ascending ? 'ascending' : 'descending' : 'none'
  return <>
    <div className="nfl-bar">
      <h1>{title}</h1>
      {dataThrough && <span className="nfl-bar-tag">Thru {dataThrough}</span>}
      <div className="nfl-bar-controls">
        <div className="nfl-filters" role="group" aria-label="Filter by conference">
          {['All', 'East', 'West'].map(c => <button key={c} aria-pressed={conference === c} aria-label={c === 'All' ? 'All 30 teams' : c} onClick={() => setConference(c)}>{c}</button>)}
        </div>
        <button className="nfl-more-toggle" aria-pressed={more} onClick={() => setMore(!more)}>More</button>
      </div>
    </div>
    <table className={`data-table nfl-table nfl-epa-table nfl-rank-table table-sticky${more ? ' show-more' : ''}`}>
      <caption className="sr-only">Regular-season NBA teams ranked by adjusted efficiency margin</caption>
      <thead><tr><th scope="col" aria-label="Rank">#</th><th scope="col" className="th-left">Team</th>
        <th scope="col" aria-sort={ariaSort('wins')}><button title="Sort by wins" aria-label="Record: sort by wins" onClick={() => changeSort('wins')}>W-L{arrow('wins')}</button></th>
        {columns.map(([key, label, short, description]) => <th key={key} scope="col" className={phoneSet(key)} aria-sort={ariaSort(key)}><button title={description} onClick={() => changeSort(key)}><span className="label-full">{label}</span><span className="label-short" aria-hidden="true">{short}</span>{arrow(key)}</button></th>)}
      </tr></thead>
      <tbody>{rows.map((team, i) => {
        const style = { '--team-primary': `#${team.primary}`, '--team-secondary': `#${team.secondary}` } as CSSProperties
        return <tr key={team.id} className={i % 2 ? 'row-odd' : ''}>
          <td>{team.ranks.adjEM ?? '—'}</td><th scope="row" className="td-left td-primary nfl-team-cell" style={style}><span className="nfl-team-mark" aria-hidden="true" /><Link href={team.href} prefetch={false} className="nfl-team-name"><span className="nfl-team-full">{team.name}</span><abbr className="nfl-team-short" title={team.name}>{team.abbr}</abbr></Link></th>
          <td aria-label={`Record: ${formatNbaRecord(team)}; league wins rank ${team.ranks.wins ?? 'unranked'}`}>{formatNbaRecord(team)}{rankSuffix(team, 'wins')}</td>
          {columns.map(([key]) => <td key={key} className={`${phoneSet(key)} ${tone(team, key)}`.trim()}>{format(team, key)}{rankSuffix(team, key)}</td>)}
        </tr>
      })}</tbody>
    </table>
  </>
}
