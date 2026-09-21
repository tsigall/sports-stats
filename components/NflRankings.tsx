'use client'

import { useState, type CSSProperties } from 'react'
import type { NflEpaTeam } from '@/lib/nfl-epa'
import { formatNflRecord } from '../lib/nfl-api'
import colors from '../data/nfl-colors.json'

type Sort = 'net' | 'offense' | 'defense' | 'offSuccess' | 'defSuccess' | 'margin' | 'wins'
const columns: [Sort, string, string][] = [
  ['net', 'Net EPA', 'Offensive EPA/play minus defensive EPA allowed/play; higher is better'],
  ['offense', 'Off EPA', 'Offensive EPA per play; higher is better'],
  ['defense', 'Def EPA', 'EPA allowed per defensive play; lower is better'],
  ['offSuccess', 'Off SR', 'Offensive plays with positive EPA'],
  ['defSuccess', 'Def SR', 'Opponent plays with positive EPA; lower is better'],
  ['margin', 'Diff/G', 'Current point differential per game'],
]
export default function NflRankings({ teams }: { teams: NflEpaTeam[] }) {
  const [conference, setConference] = useState('All')
  const [sort, setSort] = useState<Sort>('net')
  const [ascending, setAscending] = useState(false)
  const ranked = [...teams].sort((a, b) => (b.net ?? -Infinity) - (a.net ?? -Infinity) || a.name.localeCompare(b.name))
  const rank = new Map(ranked.map(t => [t.id, t.net === null ? '—' : String(ranked.findIndex(r => r.net === t.net) + 1)]))
  const rows = teams.filter(t => conference === 'All' || t.conference === conference).sort((a, b) => {
    const av = a[sort], bv = b[sort]
    if (av === null) return bv === null ? a.name.localeCompare(b.name) : 1
    if (bv === null) return -1
    return (ascending ? av - bv : bv - av) || a.name.localeCompare(b.name)
  })
  function changeSort(key: Sort) {
    setAscending(sort === key ? !ascending : key === 'defense' || key === 'defSuccess')
    setSort(key)
  }
  function format(team: NflEpaTeam, key: Sort) {
    const value = team[key]
    if (value === null) return '—'
    if (key === 'offSuccess' || key === 'defSuccess') return `${(value * 100).toFixed(1)}%`
    return `${value > 0 ? '+' : ''}${value.toFixed(key === 'margin' ? 1 : 3)}`
  }
  return <>
    <div className="nfl-filters" role="group" aria-label="Filter by conference">
      {['All', 'AFC', 'NFC'].map(c => <button key={c} aria-pressed={conference === c} onClick={() => setConference(c)}>{c === 'All' ? 'All 32 teams' : c}</button>)}
    </div>
    <div className="table-scroll nfl-table-scroll" tabIndex={0} role="region" aria-label="NFL team rankings, scroll horizontally for all statistics">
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
            <td>{rank.get(team.id)}</td><th scope="row" className="td-left td-primary nfl-team-cell" style={style}><span className="nfl-team-mark" aria-hidden="true" /><span><span className="nfl-team-name"><span className="nfl-team-full">{team.name}</span><abbr className="nfl-team-short" title={team.name}>{team.abbreviation || team.name}</abbr></span><span className="nfl-team-meta" aria-label={`Record: ${formatNflRecord(team)}`}>{formatNflRecord(team)}</span></span></th>
            {columns.map(([key]) => <td key={key} className={key === 'net' && team.net !== null ? team.net > 0 ? 'td-metric-pos' : team.net < 0 ? 'td-metric-neg' : '' : ''}>{format(team, key)}</td>)}
            <td>{team.offense === null ? '—' : team.offPlays} / {team.defense === null ? '—' : team.defPlays}</td>
          </tr>
        })}</tbody>
      </table>
    </div>
  </>
}
