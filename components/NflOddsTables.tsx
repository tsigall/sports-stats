'use client'

import { useSyncExternalStore } from 'react'
import { nflTeamHref } from '../lib/nfl-api'
import { replaceView, subscribeToView } from '../lib/url-view'
import NflTeamIdentity from './NflTeamIdentity'

export interface OddsRow {
  id: string
  name: string
  abbreviation: string
  conference: string
  record: string
  rank: number | null
  wins: number | null
  playoffs: number | null
  division: number | null
  oneSeed: number | null
}

const columns = [
  ['wins', 'Proj W', 'projected wins'],
  ['playoffs', 'Playoffs', 'playoff probability'],
  ['division', 'Division', 'division title probability'],
  ['oneSeed', '1 Seed', 'top seed probability'],
] as const
type OddsSort = typeof columns[number][0] | 'epa'

function format(row: OddsRow, key: typeof columns[number][0]) {
  const value = row[key]
  return value === null ? '—' : key === 'wins' ? value.toFixed(1) : `${value.toFixed(1)}%`
}

export default function NflOddsTables({ rows }: { rows: OddsRow[] }) {
  const search = useSyncExternalStore(subscribeToView, () => window.location.search, () => '')
  const requested = new URLSearchParams(search).get('sort')
  const sort: OddsSort = requested === 'epa' ? 'epa' : columns.find(([key]) => key === requested)?.[0] ?? 'playoffs'
  const sortedBy = sort === 'epa' ? 'EPA rank' : columns.find(([key]) => key === sort)![2]
  const value = (row: OddsRow) => sort === 'epa' ? -(row.rank ?? 999) : row[sort] ?? -1
  const changeSort = (key: OddsSort) => replaceView({ sort: key === 'playoffs' ? null : key })
  return <div className="nfl-odds-conferences">
    {(['AFC', 'NFC'] as const).map(conference => {
      const ordered = rows.filter(row => row.conference === conference).sort((a, b) =>
        value(b) - value(a) || (b.wins ?? -1) - (a.wins ?? -1) || a.id.localeCompare(b.id))
      return <section key={conference} aria-labelledby={`nfl-odds-${conference}`}>
        <h3 className="section-label" id={`nfl-odds-${conference}`}>{conference}</h3>
        <table className="data-table nfl-odds-table table-sticky">
          <caption className="sr-only">{conference} projected playoff odds, sorted by {sortedBy}</caption>
          <thead><tr>
            <th scope="col" className="th-left" aria-sort={sort === 'epa' ? 'ascending' : undefined}><button onClick={() => changeSort('epa')}>Team <span className="sr-only">sort by EPA rank</span></button></th>
            <th scope="col">Record</th>
            {columns.map(([key, label]) => <th key={key} scope="col" aria-sort={sort === key ? 'descending' : undefined}><button onClick={() => changeSort(key)}>{label}</button></th>)}
          </tr></thead>
          <tbody>{ordered.map((row, index) => <tr key={row.id} className={index % 2 ? 'row-odd' : ''}>
            <th scope="row"><NflTeamIdentity name={row.name} abbreviation={row.abbreviation} rank={row.rank} href={nflTeamHref(row.abbreviation)} /></th>
            <td>{row.record}</td>
            {columns.map(([key]) => <td key={key}>{format(row, key)}</td>)}
          </tr>)}</tbody>
        </table>
      </section>
    })}
  </div>
}
