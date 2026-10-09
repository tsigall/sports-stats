'use client'

import TableScroll from './TableScroll'

import { useState, type CSSProperties } from 'react'
import Link from 'next/link'
import type { NflEpaTeam } from '@/lib/nfl-epa'
import { formatNflRecord, nflTeamHref } from '../lib/nfl-api'
import colors from '../data/nfl-colors.json'
import { getNflRanks } from '../lib/nfl-rankings'

type Sort = 'net' | 'adjNet' | 'offense' | 'adjOffense' | 'defense' | 'adjDefense' | 'offSuccess' | 'defSuccess' | 'margin' | 'wins'
const lowerIsBetter: Sort[] = ['defense', 'adjDefense', 'defSuccess']
const columns: [Sort, string, string][] = [
  ['net', 'Net EPA', 'Offensive EPA/play minus defensive EPA allowed/play; higher is better'],
  ['adjNet', 'Adj Net', 'Opponent-adjusted offensive minus defensive EPA/play; higher is better'],
  ['offense', 'Off EPA', 'Offensive EPA per play; higher is better'],
  ['adjOffense', 'Adj Off', 'Offensive EPA per play adjusted for opposing defenses; higher is better'],
  ['defense', 'Def EPA', 'EPA allowed per defensive play; lower is better'],
  ['adjDefense', 'Adj Def', 'EPA allowed per play adjusted for opposing offenses; lower is better'],
  ['offSuccess', 'Off SR', 'Offensive plays with positive EPA'],
  ['defSuccess', 'Def SR', 'Opponent plays with positive EPA; lower is better'],
  ['margin', 'Diff/G', 'Current point differential per game'],
]
export default function NflRankings({ teams }: { teams: NflEpaTeam[] }) {
  const [conference, setConference] = useState('All')
  const [sort, setSort] = useState<Sort>('net')
  const [ascending, setAscending] = useState(false)
  const rank = getNflRanks(teams)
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
  function format(team: NflEpaTeam, key: Sort) {
    const value = team[key]
    if (value == null) return '—'
    if (key === 'offSuccess' || key === 'defSuccess') return `${(value * 100).toFixed(1)}%`
    return `${value > 0 ? '+' : ''}${value.toFixed(key === 'margin' ? 1 : 3)}`
  }
  function tone(team: NflEpaTeam, key: Sort) {
    const value = team[key]
    if ((key !== 'net' && key !== 'adjNet') || value == null) return ''
    return value > 0 ? 'td-metric-pos' : value < 0 ? 'td-metric-neg' : ''
  }
  return <>
    <div className="nfl-filters" role="group" aria-label="Filter by conference">
      {['All', 'AFC', 'NFC'].map(c => <button key={c} aria-pressed={conference === c} onClick={() => setConference(c)}>{c === 'All' ? 'All 32 teams' : c}</button>)}
    </div>
    <TableScroll className="nfl-table-scroll" tabIndex={0} role="region" aria-label="NFL team rankings, scroll horizontally for all statistics">
      <table className="data-table nfl-table nfl-epa-table">
        <caption className="sr-only">Regular-season NFL teams ranked by net EPA per play</caption>
        <thead><tr><th scope="col" aria-label="Rank">#</th><th scope="col" className="th-left" aria-sort={sort === 'wins' ? ascending ? 'ascending' : 'descending' : 'none'}><button title="Sort by wins" aria-label="Record: sort by wins" onClick={() => changeSort('wins')}>Team <span aria-hidden="true">{sort === 'wins' ? ascending ? '↑' : '↓' : '↕'}</span></button></th>
          {columns.map(([key, label, description]) => <th key={key} scope="col" aria-sort={sort === key ? ascending ? 'ascending' : 'descending' : 'none'}><button title={description} onClick={() => changeSort(key)}>{label} {sort === key ? ascending ? '↑' : '↓' : '↕'}</button></th>)}
          <th scope="col" title="Eligible offensive / defensive plays in the EPA dataset">Plays O/D</th>
        </tr></thead>
        <tbody>{rows.map((team, i) => {
          const palette = colors[team.abbreviation as keyof typeof colors]
          const style = palette ? { '--team-primary': `#${palette.primary}`, '--team-secondary': `#${palette.secondary}` } as CSSProperties : undefined
          return <tr key={team.id} className={i % 2 ? 'row-odd' : ''}>
            <td>{rank.get(team.id) ?? '—'}</td><th scope="row" className="td-left td-primary nfl-team-cell" style={style}><span className="nfl-team-mark" aria-hidden="true" /><span><Link href={nflTeamHref(team.abbreviation)} prefetch={false} className="nfl-team-name"><span className="nfl-team-full">{team.name}</span><abbr className="nfl-team-short" title={team.name}>{team.abbreviation || team.name}</abbr></Link><span className="nfl-team-meta" aria-label={`Record: ${formatNflRecord(team)}`}>{formatNflRecord(team)}</span></span></th>
            {columns.map(([key]) => <td key={key} className={tone(team, key)}>{format(team, key)}</td>)}
            <td>{team.offense === null ? '—' : team.offPlays} / {team.defense === null ? '—' : team.defPlays}</td>
          </tr>
        })}</tbody>
      </table>
    </TableScroll>
  </>
}
