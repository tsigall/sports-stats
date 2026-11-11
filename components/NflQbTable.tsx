'use client'

import { useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { espnAbbreviation, type NflQb } from '../lib/nfl-qb'
import { nflTeamHref } from '../lib/nfl-api'
import colors from '../data/nfl-colors.json'
import { getNflRanks } from '../lib/nfl-rankings'

type Sort = 'epa' | 'adjEpa' | 'success' | 'cpoe' | 'recentEpa' | 'adot' | 'anya' | 'sackRate' | 'intRate' | 'tds' | 'games' | 'dropbacks' | 'rushEpa' | 'totalEpa'
/** Phones show one column set at a time so nothing scrolls sideways. */
type ColumnSet = 'all' | 'eff' | 'pass' | 'vol'
const sets: [ColumnSet, string, string][] = [['eff', 'EPA', 'Efficiency columns'], ['pass', 'Pass', 'Passing columns'], ['vol', 'Vol', 'Volume columns']]
const lowerIsBetter: Sort[] = ['sackRate', 'intRate']
const columns: [Sort, string, string, string, ColumnSet][] = [
  ['dropbacks', 'DB', 'DB', 'Dropbacks: passes, sacks, and scrambles', 'all'],
  ['epa', 'EPA/DB', 'EPA', 'QB EPA per dropback; higher is better', 'eff'],
  ['adjEpa', 'Adj EPA', 'Adj', 'EPA per dropback adjusted for the pass defenses faced', 'eff'],
  ['success', 'SR', 'SR', 'Dropbacks with positive QB EPA', 'eff'],
  ['recentEpa', 'L3', 'L3', 'EPA per dropback over the last three games played', 'eff'],
  ['cpoe', 'CPOE', 'CPOE', 'Completion percentage over expected, in percentage points', 'pass'],
  ['adot', 'aDOT', 'aDOT', 'Average depth of target: air yards per attempt', 'pass'],
  ['anya', 'ANY/A', 'ANY/A', 'Adjusted net yards per attempt: (yards + 20 TD − 45 INT − sack yards) / (attempts + sacks)', 'pass'],
  ['sackRate', 'Sack%', 'Sk%', 'Sacks per dropback; lower is better', 'pass'],
  ['intRate', 'INT%', 'INT%', 'Interceptions per attempt; lower is better', 'pass'],
  ['games', 'G', 'G', 'Games with a dropback', 'vol'],
  ['tds', 'TD-INT', 'TD-INT', 'Passing touchdowns and interceptions; sorts by touchdowns', 'vol'],
  ['rushEpa', 'Rush EPA', 'Rush', 'Total EPA on scrambles and designed runs', 'vol'],
  ['totalEpa', 'Tot EPA', 'Total', 'Total EPA on dropbacks and designed runs', 'vol'],
]
const toned: Sort[] = ['epa', 'adjEpa']
const signed = (value: number, digits: number) => `${value > 0 ? '+' : ''}${value.toFixed(digits)}`

function format(qb: NflQb, key: Sort) {
  const value = qb[key]
  if (value === null) return '—'
  switch (key) {
    case 'games': case 'dropbacks': return String(value)
    case 'tds': return `${qb.tds}-${qb.ints}`
    case 'success': case 'sackRate': case 'intRate': return `${(value * 100).toFixed(1)}%`
    case 'adot': return value.toFixed(1)
    case 'anya': return value.toFixed(2)
    case 'cpoe': case 'rushEpa': case 'totalEpa': return signed(value, 1)
    default: return signed(value, 3)
  }
}

export default function NflQbTable({ qbs, title, shortTitle, dataThrough }: { qbs: NflQb[]; title: string; shortTitle: string; dataThrough?: string }) {
  // With nobody qualified yet (early season), start on the full list.
  const [all, setAll] = useState(!qbs.some(qb => qb.qualified))
  const [sort, setSort] = useState<Sort>('epa')
  const [ascending, setAscending] = useState(false)
  const [set, setSet] = useState<ColumnSet>('eff')
  // League ranks among qualified passers only; equal values share a rank.
  const qualified = qbs.filter(qb => qb.qualified)
  const ranks = new Map<Sort, Map<string, number | null>>(columns.map(([key]) => [key, getNflRanks(qualified, key, lowerIsBetter.includes(key))]))
  const rank = ranks.get('epa')!
  const rows = qbs.filter(qb => all || qb.qualified).sort((a, b) => {
    const av = a[sort], bv = b[sort]
    if (av === null) return bv === null ? a.name.localeCompare(b.name) : 1
    if (bv === null) return -1
    return (ascending ? av - bv : bv - av) || a.name.localeCompare(b.name)
  })
  function changeSort(key: Sort) {
    setAscending(sort === key ? !ascending : lowerIsBetter.includes(key))
    setSort(key)
  }
  function tone(qb: NflQb, key: Sort) {
    const value = qb[key]
    if (!toned.includes(key) || value === null) return ''
    return value > 0 ? ' td-metric-pos' : value < 0 ? ' td-metric-neg' : ''
  }
  const group = (key: Sort, i: number) => `col-${columns[i][4]}${i && columns[i - 1][4] !== columns[i][4] ? ' col-group' : ''}`
  return <>
    <div className="nfl-bar">
      <h1 aria-label={title}><span className="label-full">{title}</span><span className="label-short" aria-hidden="true">{shortTitle}</span></h1>
      {dataThrough && <span className="nfl-bar-tag">Thru {dataThrough}</span>}
      <div className="nfl-bar-controls">
        <div className="nfl-filters nfl-qb-sets" role="group" aria-label="Columns">
          {sets.map(([key, label, description]) => <button key={key} aria-pressed={set === key} aria-label={description} onClick={() => setSet(key)}>{label}</button>)}
        </div>
        <button className="nfl-qb-all" aria-pressed={all} aria-label="All passers" title="Include passers below the qualifying minimum" onClick={() => setAll(!all)}><span className="label-full">All passers</span><span className="label-short" aria-hidden="true">All</span></button>
      </div>
    </div>
    <table className={`data-table nfl-table nfl-epa-table nfl-qb-table table-sticky set-${set}`}>
      <caption className="sr-only">Regular-season NFL quarterbacks ranked by EPA per dropback</caption>
      <thead><tr><th scope="col" aria-label="Rank">#</th><th scope="col" className="th-left"><span className="label-full">Quarterback</span><span className="label-short" aria-hidden="true">QB</span></th><th scope="col" className="th-left">Tm</th>
        {columns.map(([key, label, short, description], i) => <th key={key} scope="col" className={group(key, i)} aria-sort={sort === key ? ascending ? 'ascending' : 'descending' : 'none'}><button title={description} onClick={() => changeSort(key)}><span className="label-full">{label}</span><span className="label-short" aria-hidden="true">{short}</span>{sort === key ? ascending ? ' ↑' : ' ↓' : ''}</button></th>)}
      </tr></thead>
      <tbody>{rows.map((qb, i) => {
        const team = espnAbbreviation(qb.team)
        const palette = colors[team as keyof typeof colors]
        const style = palette ? { '--team-primary': `#${palette.primary}`, '--team-secondary': `#${palette.secondary}` } as CSSProperties : undefined
        return <tr key={qb.id} className={`${i % 2 ? 'row-odd' : ''}${qb.qualified ? '' : ' nfl-qb-unqualified'}`.trim() || undefined}>
          <td aria-label={qb.qualified ? undefined : 'Unranked: below the qualifying minimum'}>{rank.get(qb.id) ?? '—'}</td>
          <th scope="row" className="td-left td-primary nfl-team-cell" style={style}><span className="nfl-team-mark" aria-hidden="true" /><span className="nfl-team-name">{qb.name}</span></th>
          <td className="td-left nfl-qb-team">{palette ? <Link href={nflTeamHref(team)} prefetch={false}>{team}</Link> : team}</td>
          {columns.map(([key], c) => <td key={key} className={`${group(key, c)}${tone(qb, key)}`}>{format(qb, key)}{key !== 'games' && key !== 'dropbacks' && ranks.get(key)?.get(qb.id) ? <span className="metric-rank" aria-label={`Rank ${ranks.get(key)?.get(qb.id)}`}>{ranks.get(key)?.get(qb.id)}</span> : null}</td>)}
        </tr>
      })}</tbody>
    </table>
  </>
}
