'use client'

import { useState, useMemo } from 'react'
import type { BatterStats, StarterStats } from '@/lib/types'

type Tab = 'batters' | 'pitchers'
type BatterSort = 'oWar' | 'plateAppearances' | 'avg' | 'ops' | 'woba' | 'homeRuns' | 'walks' | 'strikeouts'
type PitcherSort = 'war' | 'inningsPitched' | 'era' | 'fip' | 'strikeoutsPer9' | 'walksPer9'

interface BatterCol { key: BatterSort; label: string; defaultDesc: boolean }
interface PitcherCol { key: PitcherSort; label: string; defaultDesc: boolean }

const BATTER_COLS: BatterCol[] = [
  { key: 'oWar',             label: 'WAR',  defaultDesc: true  },
  { key: 'plateAppearances', label: 'PA',   defaultDesc: true  },
  { key: 'avg',              label: 'AVG',  defaultDesc: true  },
  { key: 'ops',              label: 'OPS',  defaultDesc: true  },
  { key: 'woba',             label: 'wOBA', defaultDesc: true  },
  { key: 'homeRuns',         label: 'HR',   defaultDesc: true  },
  { key: 'walks',            label: 'BB',   defaultDesc: true  },
  { key: 'strikeouts',       label: 'K',    defaultDesc: false },
]

const PITCHER_COLS: PitcherCol[] = [
  { key: 'war',            label: 'WAR',  defaultDesc: true  },
  { key: 'inningsPitched', label: 'IP',   defaultDesc: true  },
  { key: 'era',            label: 'ERA',  defaultDesc: false },
  { key: 'fip',            label: 'FIP',  defaultDesc: false },
  { key: 'strikeoutsPer9', label: 'K/9',  defaultDesc: true  },
  { key: 'walksPer9',      label: 'BB/9', defaultDesc: false },
]

const TEAM_COLORS: Record<string, string> = {
  LAD: '#005A9C', ATL: '#CE1141', NYY: '#1C2B52', BOS: '#BD3039',
  PIT: '#FDB827', MIN: '#D31145', SEA: '#0C2C56', CHC: '#0E3386',
  MIL: '#12284B', DET: '#0C2340', MIA: '#00A3E0', PHI: '#E81828',
  SD:  '#7B4F2E', SDP: '#7B4F2E',
  LAA: '#BA0021', TEX: '#003278', TOR: '#134A8E',
  HOU: '#002D62', NYM: '#002D72', SF:  '#FD5A1E', STL: '#C41E3A',
  CIN: '#C6011F', COL: '#33006F',
  ARI: '#A71930', AZ:  '#A71930',
  OAK: '#003831', ATH: '#003831',
  TB:  '#092C5C', TBR: '#092C5C',
  BAL: '#DF4601', CWS: '#27251F', CHA: '#27251F', KC:  '#004687', KCR: '#004687',
  CLE: '#00385D', WSH: '#AB0003', WAS: '#AB0003',
}

function isLightColor(hex: string): boolean {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return 0.299 * r + 0.587 * g + 0.114 * b > 140
}

interface Props {
  batters: BatterStats[]
  pitchers: StarterStats[]
  teamAbbrevs: Record<number, string>
}

function fmtRate(v: number): string {
  return v.toFixed(3).replace(/^0/, '')
}

function formatIP(ip: number): string {
  const whole = Math.floor(ip)
  const outs = Math.round((ip - whole) * 3)
  return `${whole}.${outs}`
}

function hiColor(val: number, green: number, red: number): string {
  if (val >= green) return 'td-metric-pos'
  if (val < red) return 'td-metric-neg'
  return ''
}

function loColor(val: number, green: number, red: number): string {
  if (val <= green) return 'td-metric-pos'
  if (val > red) return 'td-metric-neg'
  return ''
}

function teamBadge(abbrev: string): React.CSSProperties {
  const color = TEAM_COLORS[abbrev] ?? '#666666'
  return {
    display: 'inline-block',
    backgroundColor: color,
    color: isLightColor(color) ? '#111111' : '#ffffff',
    fontFamily: 'var(--font-mono)',
    fontSize: '10px',
    fontWeight: 700,
    letterSpacing: '0.4px',
    padding: '2px 5px',
    borderRadius: '3px',
    marginLeft: '8px',
    verticalAlign: 'middle',
  }
}

function rankCellStyle(abbrev: string): React.CSSProperties {
  const color = TEAM_COLORS[abbrev] ?? '#666666'
  return {
    fontSize: '11px',
    fontVariantNumeric: 'tabular-nums',
    boxShadow: `inset 4px 0 0 ${color}`,
    paddingLeft: '10px',
  }
}

const sortBtnStyle = (active: boolean): React.CSSProperties => ({
  background: 'none',
  border: 'none',
  width: '100%',
  textAlign: 'right',
  padding: '5px 8px 5px 4px',
  fontSize: '10px',
  fontWeight: 600,
  fontFamily: 'var(--font-sans)',
  textTransform: 'uppercase',
  letterSpacing: '0.9px',
  color: active ? 'var(--color-accent)' : 'var(--color-text-muted)',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
})

export default function LeaderboardTabs({ batters, pitchers, teamAbbrevs }: Props) {
  const [tab, setTab] = useState<Tab>('batters')
  const [batterSort, setBatterSort] = useState<BatterSort>('oWar')
  const [batterDesc, setBatterDesc] = useState(true)
  const [pitcherSort, setPitcherSort] = useState<PitcherSort>('war')
  const [pitcherDesc, setPitcherDesc] = useState(true)
  const [search, setSearch] = useState('')

  function handleBatterSort(key: BatterSort) {
    if (key === batterSort) {
      setBatterDesc(d => !d)
    } else {
      const col = BATTER_COLS.find(c => c.key === key)!
      setBatterSort(key)
      setBatterDesc(col.defaultDesc)
    }
  }

  function handlePitcherSort(key: PitcherSort) {
    if (key === pitcherSort) {
      setPitcherDesc(d => !d)
    } else {
      const col = PITCHER_COLS.find(c => c.key === key)!
      setPitcherSort(key)
      setPitcherDesc(col.defaultDesc)
    }
  }

  const topBatters = useMemo(() => {
    const q = search.trim().toLowerCase()
    const sorted = [...batters].sort((a, b) => {
      const av = a[batterSort] as number
      const bv = b[batterSort] as number
      return batterDesc ? bv - av : av - bv
    })
    if (q) return sorted.filter(b => b.batterName.toLowerCase().includes(q))
    return sorted.slice(0, 50)
  }, [batters, batterSort, batterDesc, search])

  const topPitchers = useMemo(() => {
    const q = search.trim().toLowerCase()
    const sorted = [...pitchers].sort((a, b) => {
      const fallback = pitcherDesc ? -Infinity : Infinity
      const av = (a[pitcherSort] as number | undefined) ?? fallback
      const bv = (b[pitcherSort] as number | undefined) ?? fallback
      return pitcherDesc ? bv - av : av - bv
    })
    if (q) return sorted.filter(p => p.pitcherName.toLowerCase().includes(q))
    return sorted.slice(0, 50)
  }, [pitchers, pitcherSort, pitcherDesc, search])

  return (
    <div>
      <div style={{ marginBottom: '12px' }}>
        <input
          type="text"
          placeholder="Search players…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{
            width: '100%',
            maxWidth: '280px',
            padding: '6px 10px',
            fontSize: '13px',
            fontFamily: 'var(--font-sans)',
            color: 'var(--color-text-primary)',
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            borderRadius: '4px',
            outline: 'none',
          }}
        />
      </div>
      <div className="leaderboard-tabs">
        {(['batters', 'pitchers'] as Tab[]).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`leaderboard-tab${tab === t ? ' leaderboard-tab-active' : ''}`}
          >
            {t === 'batters' ? 'Batters' : 'Pitchers'}
          </button>
        ))}
      </div>

      {tab === 'batters' && (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th className="col-sticky-rank" style={{ width: '40px', color: 'var(--color-text-muted)', fontSize: '10px' }}>#</th>
                <th className="th-left col-sticky-team" style={{ minWidth: '140px', paddingLeft: '8px', fontSize: '10px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.9px', color: 'var(--color-text-muted)' }}>Player</th>
                {BATTER_COLS.map(col => {
                  const active = batterSort === col.key
                  return (
                    <th key={col.key}>
                      <button className="sort-btn" style={sortBtnStyle(active)} onClick={() => handleBatterSort(col.key)}>
                        {col.label}{active ? (batterDesc ? ' ▼' : ' ▲') : ''}
                      </button>
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {topBatters.map((b, i) => {
                const abbrev = teamAbbrevs[b.teamId] ?? ''
                return (
                  <tr key={b.batterId} className={i % 2 === 1 ? 'row-odd' : 'row-even'} style={{ '--row-index': i } as React.CSSProperties}>
                    <td className="td-muted col-sticky-rank" style={rankCellStyle(abbrev)}>{i + 1}</td>
                    <td className="td-left td-primary col-sticky-team">
                      {b.batterName}
                      <span style={teamBadge(abbrev)}>{abbrev}</span>
                    </td>
                    <td className={hiColor(b.oWar, 1.0, 0)}>{b.oWar.toFixed(1)}</td>
                    <td>{b.plateAppearances}</td>
                    <td className={hiColor(b.avg, 0.280, 0.220)}>{fmtRate(b.avg)}</td>
                    <td className={hiColor(b.ops, 0.850, 0.700)}>{fmtRate(b.ops)}</td>
                    <td className={hiColor(b.woba, 0.370, 0.290)}>{fmtRate(b.woba)}</td>
                    <td>{b.homeRuns}</td>
                    <td>{b.walks}</td>
                    <td>{b.strikeouts}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'pitchers' && (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th className="col-sticky-rank" style={{ width: '40px', color: 'var(--color-text-muted)', fontSize: '10px' }}>#</th>
                <th className="th-left col-sticky-team" style={{ minWidth: '140px', paddingLeft: '8px', fontSize: '10px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.9px', color: 'var(--color-text-muted)' }}>Player</th>
                {PITCHER_COLS.map(col => {
                  const active = pitcherSort === col.key
                  return (
                    <th key={col.key}>
                      <button className="sort-btn" style={sortBtnStyle(active)} onClick={() => handlePitcherSort(col.key)}>
                        {col.label}{active ? (pitcherDesc ? ' ▼' : ' ▲') : ''}
                      </button>
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {topPitchers.map((p, i) => {
                const abbrev = teamAbbrevs[p.teamId] ?? ''
                return (
                  <tr key={p.pitcherId} className={i % 2 === 1 ? 'row-odd' : 'row-even'} style={{ '--row-index': i } as React.CSSProperties}>
                    <td className="td-muted col-sticky-rank" style={rankCellStyle(abbrev)}>{i + 1}</td>
                    <td className="td-left td-primary col-sticky-team">
                      {p.pitcherName}
                      <span style={teamBadge(abbrev)}>{abbrev}</span>
                    </td>
                    <td className={hiColor(p.war, 1.0, 0.3)}>{p.war.toFixed(1)}</td>
                    <td>{formatIP(p.inningsPitched)}</td>
                    <td className={p.era !== undefined ? loColor(p.era, 3.50, 4.50) : ''}>{p.era !== undefined ? p.era.toFixed(2) : '—'}</td>
                    <td className={loColor(p.fip, 3.50, 4.50)}>{p.fip.toFixed(2)}</td>
                    <td className={hiColor(p.strikeoutsPer9, 9.0, 7.0)}>{p.strikeoutsPer9.toFixed(1)}</td>
                    <td className={loColor(p.walksPer9, 2.5, 4.0)}>{p.walksPer9.toFixed(1)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
