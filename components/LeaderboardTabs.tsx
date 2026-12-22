'use client'

import { useState, type CSSProperties } from 'react'
import Link from 'next/link'
import type { BatterStats, StarterStats } from '../lib/types'
import { getNflRanks } from '../lib/nfl-rankings'
import { TEAM_COLORS, TEAM_SECONDARY_COLORS, displayAbbrev } from '../lib/teamConstants'

type Tab = 'batters' | 'pitchers'
interface Column<T> {
  key: keyof T & string
  label: string
  title: string
  format: (value: number) => string
  lowerIsBetter?: boolean
  /** Phones show one set of columns at a time; "More" swaps to these. */
  more?: boolean
}

const whole = (v: number) => String(v)
const rate = (v: number) => v.toFixed(3).replace(/^0/, '')
const fixed = (digits: number) => (v: number) => v.toFixed(digits)
function innings(ip: number): string {
  const full = Math.floor(ip)
  return `${full}.${Math.round((ip - full) * 3)}`
}

const batterColumns: Column<BatterStats>[] = [
  { key: 'oWar', label: 'WAR', title: 'Offensive wins above replacement', format: fixed(1) },
  { key: 'plateAppearances', label: 'PA', title: 'Plate appearances', format: whole, more: true },
  { key: 'avg', label: 'AVG', title: 'Batting average', format: rate },
  { key: 'ops', label: 'OPS', title: 'On-base plus slugging', format: rate },
  { key: 'woba', label: 'wOBA', title: 'Weighted on-base average', format: rate },
  { key: 'homeRuns', label: 'HR', title: 'Home runs', format: whole },
  { key: 'walks', label: 'BB', title: 'Walks', format: whole, more: true },
  { key: 'strikeouts', label: 'K', title: 'Strikeouts; lower is better', format: whole, lowerIsBetter: true, more: true },
]
const pitcherColumns: Column<StarterStats>[] = [
  { key: 'war', label: 'WAR', title: 'Wins above replacement, from FIP', format: fixed(1) },
  { key: 'inningsPitched', label: 'IP', title: 'Innings pitched', format: innings, more: true },
  { key: 'era', label: 'ERA', title: 'Earned run average; lower is better', format: fixed(2), lowerIsBetter: true },
  { key: 'fip', label: 'FIP', title: 'Fielding independent pitching; lower is better', format: fixed(2), lowerIsBetter: true },
  { key: 'strikeoutsPer9', label: 'K/9', title: 'Strikeouts per nine innings', format: fixed(1) },
  { key: 'walksPer9', label: 'BB/9', title: 'Walks per nine innings; lower is better', format: fixed(1), lowerIsBetter: true, more: true },
]

type Player<T> = T & { id: string; name: string; abbrev: string }

function Leaders<T extends { teamId: number }>({ players, columns, search, more, caption }: {
  players: Player<T>[]; columns: Column<T>[]; search: string; more: boolean; caption: string
}) {
  const [sort, setSort] = useState(columns[0])
  const [ascending, setAscending] = useState(Boolean(columns[0].lowerIsBetter))
  const value = (player: Player<T>, key: keyof T) => player[key] as number | undefined
  const ranks = getNflRanks(players, sort.key, sort.lowerIsBetter)
  const query = search.trim().toLowerCase()
  const sorted = [...players].sort((a, b) => {
    const av = value(a, sort.key), bv = value(b, sort.key)
    if (av === undefined) return bv === undefined ? a.name.localeCompare(b.name) : 1
    if (bv === undefined) return -1
    return (ascending ? av - bv : bv - av) || a.name.localeCompare(b.name)
  })
  const rows = query ? sorted.filter(player => player.name.toLowerCase().includes(query)) : sorted.slice(0, 50)
  function changeSort(column: Column<T>) {
    setAscending(sort.key === column.key ? !ascending : Boolean(column.lowerIsBetter))
    setSort(column)
  }
  return <>
    <table className={`data-table nfl-table nfl-epa-table nfl-rank-table table-sticky${more ? ' show-more' : ''}`}>
      <caption className="sr-only">{caption}</caption>
      <thead><tr><th scope="col" aria-label="Rank">#</th><th scope="col" className="th-left">Player</th><th scope="col" className="th-left">Tm</th>
        {columns.map(column => <th key={column.key} scope="col" className={column.more ? 'col-more' : 'col-core'} aria-sort={sort.key === column.key ? ascending ? 'ascending' : 'descending' : 'none'}>
          <button title={column.title} onClick={() => changeSort(column)}>{column.label}{sort.key === column.key ? ascending ? ' ↑' : ' ↓' : ''}</button>
        </th>)}
      </tr></thead>
      <tbody>{rows.map((player, i) => {
        const style = { '--team-primary': TEAM_COLORS[player.abbrev], '--team-secondary': TEAM_SECONDARY_COLORS[player.abbrev] } as CSSProperties
        return <tr key={player.id} className={i % 2 ? 'row-odd' : undefined}>
          <td>{ranks.get(player.id) ?? '—'}</td>
          <th scope="row" className="td-left td-primary nfl-team-cell" style={style}><span className="nfl-team-mark" aria-hidden="true" /><span className="nfl-team-name">{player.name}</span></th>
          <td className="td-left">{player.abbrev && <Link href={`/teams/${player.abbrev.toLowerCase()}`} prefetch={false} className="nfl-identity-link">{player.abbrev}</Link>}</td>
          {columns.map(column => {
            const v = value(player, column.key)
            return <td key={column.key} className={column.more ? 'col-more' : 'col-core'}>{v === undefined ? '—' : column.format(v)}</td>
          })}
        </tr>
      })}</tbody>
    </table>
    {rows.length === 0 && <p className="nfl-notice" role="status">No qualified players match “{search.trim()}”.</p>}
  </>
}

interface Props {
  batters: BatterStats[]
  pitchers: StarterStats[]
  teamAbbrevs: Record<number, string>
}

export default function LeaderboardTabs({ batters, pitchers, teamAbbrevs }: Props) {
  const [tab, setTab] = useState<Tab>('batters')
  const [search, setSearch] = useState('')
  const [more, setMore] = useState(false)
  return <>
    <div className="nfl-bar">
      <h1>2026 MLB Leaders</h1>
      <div className="nfl-bar-controls">
        <input className="mlb-search" type="search" placeholder="Search players" aria-label="Search players" value={search} onChange={e => setSearch(e.target.value)} />
        <div className="nfl-filters" role="group" aria-label="Player type">
          <button aria-pressed={tab === 'batters'} onClick={() => setTab('batters')}>Batters</button>
          <button aria-pressed={tab === 'pitchers'} onClick={() => setTab('pitchers')}>Pitchers</button>
        </div>
        <button className="nfl-more-toggle" aria-pressed={more} onClick={() => setMore(!more)}>More</button>
      </div>
    </div>
    {tab === 'batters'
      ? <Leaders key="batters" caption="MLB batting leaders" columns={batterColumns} search={search} more={more}
          players={batters.map(b => ({ ...b, id: String(b.batterId), name: b.batterName, abbrev: displayAbbrev(teamAbbrevs[b.teamId] ?? '') }))} />
      : <Leaders key="pitchers" caption="MLB pitching leaders" columns={pitcherColumns} search={search} more={more}
          players={pitchers.map(p => ({ ...p, id: String(p.pitcherId), name: p.pitcherName, abbrev: displayAbbrev(teamAbbrevs[p.teamId] ?? '') }))} />}
  </>
}
