'use client'

import { useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { espnAbbreviation, type NflQb } from '../lib/nfl-qb'
import { nflTeamHref } from '../lib/nfl-api'
import colors from '../data/nfl-colors.json'

type Sort = 'epa' | 'success' | 'cpoe' | 'dropbacks'
const columns: [Sort, string, string, string][] = [
  ['epa', 'EPA/DB', 'EPA/DB', 'QB EPA per dropback; higher is better'],
  ['success', 'SR', 'SR', 'Dropbacks with positive QB EPA'],
  ['cpoe', 'CPOE', 'CPOE', 'Completion percentage over expected, in percentage points'],
  ['dropbacks', 'Dropbacks', 'DB', 'Passes, sacks, and scrambles'],
]

function format(qb: NflQb, key: Sort) {
  const value = qb[key]
  if (value === null) return '—'
  if (key === 'dropbacks') return String(value)
  if (key === 'success') return `${(value * 100).toFixed(1)}%`
  return `${value > 0 ? '+' : ''}${value.toFixed(key === 'cpoe' ? 1 : 3)}`
}

export default function NflQbTable({ qbs }: { qbs: NflQb[] }) {
  const [sort, setSort] = useState<Sort>('epa')
  const [ascending, setAscending] = useState(false)
  const rank = new Map([...qbs].sort((a, b) => b.epa - a.epa).map((qb, i) => [qb.id, i + 1]))
  const rows = [...qbs].sort((a, b) => {
    const av = a[sort], bv = b[sort]
    if (av === null) return bv === null ? a.name.localeCompare(b.name) : 1
    if (bv === null) return -1
    return (ascending ? av - bv : bv - av) || a.name.localeCompare(b.name)
  })
  function changeSort(key: Sort) {
    setAscending(sort === key ? !ascending : false)
    setSort(key)
  }
  return <table className="data-table nfl-table nfl-epa-table nfl-qb-table table-sticky">
    <caption className="sr-only">Regular-season NFL quarterbacks ranked by EPA per dropback</caption>
    <thead><tr><th scope="col" aria-label="Rank">#</th><th scope="col" className="th-left">Quarterback</th><th scope="col" className="th-left">Tm</th><th scope="col" title="Games">G</th>
      {columns.map(([key, label, short, description]) => <th key={key} scope="col" aria-sort={sort === key ? ascending ? 'ascending' : 'descending' : 'none'}><button title={description} onClick={() => changeSort(key)}><span className="label-full">{label}</span><span className="label-short" aria-hidden="true">{short}</span>{sort === key ? ascending ? ' ↑' : ' ↓' : ''}</button></th>)}
    </tr></thead>
    <tbody>{rows.map((qb, i) => {
      const team = espnAbbreviation(qb.team)
      const palette = colors[team as keyof typeof colors]
      const style = palette ? { '--team-primary': `#${palette.primary}`, '--team-secondary': `#${palette.secondary}` } as CSSProperties : undefined
      return <tr key={qb.id} className={i % 2 ? 'row-odd' : ''}>
        <td>{rank.get(qb.id)}</td>
        <th scope="row" className="td-left td-primary nfl-team-cell" style={style}><span className="nfl-team-mark" aria-hidden="true" /><span className="nfl-team-name">{qb.name}</span></th>
        <td className="td-left">{palette ? <Link href={nflTeamHref(team)} prefetch={false}>{team}</Link> : team}</td>
        <td>{qb.games}</td>
        {columns.map(([key]) => <td key={key} className={key === 'epa' ? qb.epa > 0 ? 'td-metric-pos' : qb.epa < 0 ? 'td-metric-neg' : '' : ''}>{format(qb, key)}</td>)}
      </tr>
    })}</tbody>
  </table>
}
