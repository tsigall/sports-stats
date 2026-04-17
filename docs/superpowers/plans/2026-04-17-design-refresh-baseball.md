# Design Refresh — Baseball Theme & Mobile Accessibility Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the plain Arial/white inline-style aesthetic with a charcoal/amber baseball theme, EB Garamond for headings, Inter for all data, and improved mobile tap targets across every page.

**Architecture:** Add CSS custom properties and shared utility classes to `globals.css`, load Google Fonts in `layout.tsx`, then replace inline styles in each component and page file one at a time. No new components, no layout changes — style-only.

**Tech Stack:** Next.js (App Router), React, Tailwind v4 (`@import "tailwindcss"`), CSS custom properties, Google Fonts (EB Garamond + Inter)

---

## Task 1: Foundation — globals.css + layout.tsx

**Files:**
- Modify: `app/globals.css`
- Modify: `app/layout.tsx`

- [ ] **Step 1: Add Google Fonts link to layout.tsx**

Replace the existing `<html>` block opening in `app/layout.tsx` so the `<head>` includes the font preconnect and stylesheet links:

```tsx
// app/layout.tsx
import type { Metadata } from 'next'
import './globals.css'
import NavBar from '@/components/NavBar'

export const metadata: Metadata = {
  title: 'MLB Stats',
  description: 'Advanced MLB team analytics — WAR-based rankings, matchups, and more.',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=EB+Garamond:wght@400;500;600&family=Inter:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="site-body">
        <NavBar />
        <main className="site-main">
          {children}
        </main>
        <footer className="site-footer">
          Net AdjR/G = (Offensive WAR × 10 − Pitching WAR × 10) / G, park-adjusted.
          Pitching WAR uses FIP. Data: MLB Stats API.
        </footer>
      </body>
    </html>
  )
}
```

- [ ] **Step 2: Add CSS custom properties and shared classes to globals.css**

Replace the entire content of `app/globals.css`:

```css
@import "tailwindcss";

:root {
  --color-header-bg: #1e2330;
  --color-accent: #c8962a;
  --color-body-bg: #ffffff;
  --color-text-primary: #1e2330;
  --color-text-secondary: #555555;
  --color-text-muted: #999999;
  --color-border: #efefef;
  --color-row-alt: #fafafa;
  --color-metric-pos: #2a7a2a;
  --color-metric-neg: #cc0000;
  --font-serif: 'EB Garamond', Georgia, serif;
  --font-sans: 'Inter', Arial, sans-serif;
}

/* Layout */
.site-body {
  margin: 0;
  font-family: var(--font-sans);
  background: var(--color-body-bg);
  color: var(--color-text-primary);
}

.site-main {
  padding: 0 12px;
  max-width: 960px;
  margin: 0 auto;
}

.site-footer {
  border-top: 1px solid var(--color-border);
  padding: 8px 12px;
  font-size: 10px;
  color: var(--color-text-muted);
  margin-top: 24px;
  max-width: 960px;
  margin-left: auto;
  margin-right: auto;
  font-family: var(--font-sans);
}

/* Page headings */
.page-heading {
  font-family: var(--font-serif);
  font-size: 20px;
  font-weight: 500;
  color: var(--color-text-primary);
  margin: 14px 0 4px;
}

.page-heading-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  border-bottom: 1px solid var(--color-border);
  padding-bottom: 8px;
  margin-bottom: 12px;
}

.page-heading-hint {
  font-size: 10px;
  color: var(--color-text-muted);
  font-family: var(--font-sans);
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

/* Section labels (Regulars, Bullpen, etc.) */
.section-label {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.8px;
  color: var(--color-text-muted);
  font-family: var(--font-sans);
  margin: 16px 0 6px;
}

.section-label:first-child {
  margin-top: 0;
}

/* Shared table styles */
.data-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
  font-family: var(--font-sans);
}

.data-table th {
  padding: 6px 8px;
  font-size: 10px;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.8px;
  color: var(--color-text-muted);
  text-align: center;
  white-space: nowrap;
  border-bottom: 2px solid var(--color-text-primary);
  background: transparent;
}

.data-table th.th-left {
  text-align: left;
}

.data-table th.th-active {
  color: var(--color-accent);
  text-decoration: underline;
  cursor: pointer;
}

.data-table th.th-sortable {
  cursor: pointer;
}

.data-table td {
  padding: 9px 8px;
  font-size: 12px;
  text-align: center;
  border-bottom: 1px solid var(--color-border);
  color: var(--color-text-secondary);
}

.data-table td.td-left {
  text-align: left;
}

.data-table td.td-muted {
  color: var(--color-text-muted);
  font-size: 11px;
}

.data-table td.td-primary {
  color: var(--color-text-primary);
  font-weight: 500;
}

.data-table td.td-metric-pos {
  color: var(--color-metric-pos);
  font-weight: 600;
}

.data-table td.td-metric-neg {
  color: var(--color-metric-neg);
  font-weight: 600;
}

.data-table tr.row-alt {
  background: var(--color-row-alt);
}

/* Table links */
.table-link {
  color: var(--color-text-primary);
  text-decoration: none;
  font-weight: 500;
}

.table-link:hover {
  text-decoration: underline;
}

.table-link-action {
  color: var(--color-accent);
  text-decoration: none;
  font-size: 11px;
  white-space: nowrap;
  display: inline-block;
  padding: 4px 6px;
}

.table-link-action:hover {
  text-decoration: underline;
}

/* Stat summary boxes (team page) */
.stat-boxes {
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
}

.stat-box {
  border: 1px solid var(--color-border);
  padding: 10px;
  text-align: center;
  flex: 1;
}

.stat-box-label {
  font-size: 10px;
  color: var(--color-text-muted);
  text-transform: uppercase;
  letter-spacing: 1px;
  font-family: var(--font-sans);
}

.stat-box-value {
  font-size: 26px;
  font-weight: 800;
  font-family: var(--font-sans);
}

.stat-box-sub {
  font-size: 10px;
  color: var(--color-text-muted);
  font-family: var(--font-sans);
}
```

- [ ] **Step 3: Start the dev server and verify the page loads without errors**

```bash
npm run dev
```

Open http://localhost:3000 — the page should load. It will still look unstyled (no components updated yet) but there should be no build errors.

- [ ] **Step 4: Commit**

```bash
git add app/globals.css app/layout.tsx
git commit -m "feat: add design system foundation — CSS vars, shared classes, Google Fonts"
```

---

## Task 2: NavBar

**Files:**
- Modify: `components/NavBar.tsx`

- [ ] **Step 1: Replace NavBar with themed version**

```tsx
// components/NavBar.tsx
import Link from 'next/link'

export default function NavBar() {
  return (
    <nav style={{
      background: 'var(--color-header-bg)',
      borderBottom: '3px solid var(--color-accent)',
      padding: '0 16px',
      display: 'flex',
      gap: '20px',
      alignItems: 'center',
      height: '48px',
    }}>
      <Link href="/" style={{
        fontFamily: 'var(--font-serif)',
        fontWeight: 500,
        fontSize: '17px',
        color: '#ffffff',
        textDecoration: 'none',
        letterSpacing: '0.3px',
      }}>
        MLB Stats
      </Link>
      <Link href="/" className="nav-link">
        Rankings
      </Link>
      <Link href="/games" className="nav-link">
        Today&apos;s Games
      </Link>
    </nav>
  )
}
```

Add the `.nav-link` class to `app/globals.css` (append at the end):

```css
/* Nav links */
.nav-link {
  color: rgba(255, 255, 255, 0.55);
  text-decoration: none;
  font-size: 13px;
  font-family: var(--font-sans);
  padding: 10px 4px;
  display: inline-block;
}

.nav-link:hover {
  color: rgba(255, 255, 255, 0.85);
}
```

- [ ] **Step 2: Check the nav in the browser**

Visit http://localhost:3000 — the nav bar should show charcoal background with the amber stripe, white EB Garamond wordmark, and dimmed Inter links. Tap targets should be comfortably tall.

- [ ] **Step 3: Commit**

```bash
git add components/NavBar.tsx app/globals.css
git commit -m "feat: apply charcoal/amber theme to NavBar"
```

---

## Task 3: SortableTable (Rankings)

**Files:**
- Modify: `components/SortableTable.tsx`

- [ ] **Step 1: Replace SortableTable with themed version**

```tsx
// components/SortableTable.tsx
'use client'

import { useState } from 'react'
import Link from 'next/link'
import type { TeamMetrics } from '@/lib/types'

type SortKey = keyof Pick<TeamMetrics, 'netAdjRPerGame' | 'offWarPerGame' | 'pitWarPerGame' | 'actualRdPerGame' | 'wins'>

interface Props {
  teams: TeamMetrics[]
}

const HEADERS: { key: SortKey; label: string }[] = [
  { key: 'netAdjRPerGame', label: 'Net AdjR/G' },
  { key: 'offWarPerGame',  label: 'Off WAR/G' },
  { key: 'pitWarPerGame',  label: 'Pit WAR/G' },
  { key: 'actualRdPerGame', label: 'RD/G' },
]

function fmtSigned(n: number): string {
  return (n >= 0 ? '+' : '') + n.toFixed(2)
}

export default function SortableTable({ teams }: Props) {
  const [sortKey, setSortKey] = useState<SortKey>('netAdjRPerGame')

  const sorted = [...teams].sort((a, b) => b[sortKey] - a[sortKey])

  return (
    <table className="data-table">
      <thead>
        <tr>
          <th className="th-left" style={{ width: '28px' }}>#</th>
          <th className="th-left">Team</th>
          <th
            className={`th-sortable${sortKey === 'wins' ? ' th-active' : ''}`}
            onClick={() => setSortKey('wins')}
          >
            W-L
          </th>
          {HEADERS.map(h => (
            <th
              key={h.key}
              className={`th-sortable${sortKey === h.key ? ' th-active' : ''}`}
              onClick={() => setSortKey(h.key)}
            >
              {h.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {sorted.map((team, i) => (
          <tr key={team.teamId} className={i % 2 === 1 ? 'row-alt' : ''}>
            <td className="td-muted">{i + 1}</td>
            <td className="td-left">
              <Link href={`/teams/${team.abbreviation}`} className="table-link">
                {team.teamName}
              </Link>
            </td>
            <td>{team.wins}-{team.losses}</td>
            <td className={team.netAdjRPerGame >= 0 ? 'td-metric-pos' : 'td-metric-neg'}>
              {fmtSigned(team.netAdjRPerGame)}
            </td>
            <td>{team.offWarPerGame.toFixed(2)}</td>
            <td>{team.pitWarPerGame.toFixed(2)}</td>
            <td>{fmtSigned(team.actualRdPerGame)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
```

- [ ] **Step 2: Update the rankings page heading in app/page.tsx**

```tsx
// app/page.tsx
import { fetchAllTeamBattingStats, fetchAllTeamPitchingStats, fetchStandings } from '@/lib/mlb-api'
import { buildTeamMetrics } from '@/lib/metrics'
import SortableTable from '@/components/SortableTable'
import type { TeamMetrics } from '@/lib/types'

export default async function RankingsPage() {
  const [allBatting, allPitching, standings] = await Promise.all([
    fetchAllTeamBattingStats(),
    fetchAllTeamPitchingStats(),
    fetchStandings(),
  ])

  const teams: TeamMetrics[] = []
  for (const batting of allBatting) {
    const pitching = allPitching.find(p => p.teamId === batting.teamId)
    if (!pitching) continue
    const record = standings[batting.teamId] ?? { wins: 0, losses: 0 }
    teams.push(buildTeamMetrics(batting, pitching, record.wins, record.losses, pitching.earnedRunAverage))
  }

  return (
    <div>
      <div className="page-heading-row">
        <h2 className="page-heading">2026 MLB Team Rankings</h2>
        <span className="page-heading-hint">Sort by any column</span>
      </div>
      <SortableTable teams={teams} />
    </div>
  )
}
```

- [ ] **Step 3: Check in browser**

Visit http://localhost:3000 — the rankings table should show uppercase letter-spaced column headers, the active sort column in amber, team names in dark Inter, and properly spaced rows.

- [ ] **Step 4: Commit**

```bash
git add components/SortableTable.tsx app/page.tsx
git commit -m "feat: apply design theme to rankings table and page heading"
```

---

## Task 4: GamesTable

**Files:**
- Modify: `components/GamesTable.tsx`
- Modify: `app/games/page.tsx`

- [ ] **Step 1: Replace GamesTable with themed version**

```tsx
// components/GamesTable.tsx
'use client'

import { useState } from 'react'
import Link from 'next/link'

export interface GameRow {
  gameId: number
  gameTime: string
  status: string
  homeAbbrev: string
  awayAbbrev: string
  homeScore?: number
  awayScore?: number
  homeNet: number
  awayNet: number
  qualityScore: number
  projFavored: string
}

type SortKey = 'time' | 'quality'

function fmtNet(n: number): string {
  return (n >= 0 ? '+' : '') + n.toFixed(2)
}

export default function GamesTable({ rows }: { rows: GameRow[] }) {
  const [sort, setSort] = useState<SortKey>('time')

  const displayed = sort === 'quality'
    ? [...rows].sort((a, b) => b.qualityScore - a.qualityScore)
    : rows

  return (
    <table className="data-table">
      <thead>
        <tr>
          <th className="th-left">Away</th>
          <th>Net AdjR/G</th>
          <th>Time / Score</th>
          <th className="th-left">Home</th>
          <th>Net AdjR/G</th>
          <th
            className={`th-sortable${sort === 'quality' ? ' th-active' : ''}`}
            onClick={() => setSort(s => s === 'quality' ? 'time' : 'quality')}
            title="Click to sort by game quality"
          >
            Quality {sort === 'quality' ? '▼' : '↕'}
          </th>
          <th>Projected</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        {displayed.map((row, i) => {
          const isFinal = row.status === 'Final'
          const isLive  = row.status === 'Live'
          const awayWon = (row.awayScore ?? 0) > (row.homeScore ?? 0)

          const scoreCell = isFinal ? (
            <div>
              <div style={{ fontSize: '10px', color: 'var(--color-text-muted)', marginBottom: '1px' }}>Final</div>
              <div style={{ fontWeight: 700 }}>
                <span style={{ opacity: awayWon ? 1 : 0.5 }}>{row.awayScore}</span>
                <span style={{ color: '#ccc', margin: '0 3px' }}>–</span>
                <span style={{ opacity: awayWon ? 0.5 : 1 }}>{row.homeScore}</span>
              </div>
            </div>
          ) : isLive ? (
            <div>
              <div style={{ fontSize: '10px', color: 'var(--color-metric-neg)', fontWeight: 700, marginBottom: '1px' }}>● Live</div>
              <div style={{ fontWeight: 700 }}>{row.awayScore} – {row.homeScore}</div>
            </div>
          ) : (
            <span style={{ color: 'var(--color-text-secondary)' }}>{row.gameTime}</span>
          )

          return (
            <tr key={row.gameId} className={i % 2 === 0 ? '' : 'row-alt'}>
              <td className="td-left">
                <Link href={`/teams/${row.awayAbbrev}`} className="table-link" style={{ fontWeight: 600 }}>
                  {row.awayAbbrev}
                </Link>
              </td>
              <td className={row.awayNet >= 0 ? 'td-metric-pos' : 'td-metric-neg'}>
                {fmtNet(row.awayNet)}
              </td>
              <td style={{ minWidth: '90px' }}>{scoreCell}</td>
              <td className="td-left">
                <Link href={`/teams/${row.homeAbbrev}`} className="table-link" style={{ fontWeight: 600 }}>
                  {row.homeAbbrev}
                </Link>
              </td>
              <td className={row.homeNet >= 0 ? 'td-metric-pos' : 'td-metric-neg'}>
                {fmtNet(row.homeNet)}
              </td>
              <td className={row.qualityScore >= 0 ? 'td-metric-pos' : 'td-metric-neg'}>
                {fmtNet(row.qualityScore)}
              </td>
              <td style={{ color: 'var(--color-text-secondary)' }}>
                {isFinal || isLive ? '—' : row.projFavored}
              </td>
              <td>
                <Link
                  href={`/matchup/${row.gameId}`}
                  className="table-link-action"
                >
                  {isFinal ? 'Box Score →' : 'Matchup →'}
                </Link>
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
```

- [ ] **Step 2: Update games/page.tsx headings and date nav**

Replace the `return` block (line 85 onward) in `app/games/page.tsx`. The data-fetching logic above it is unchanged:

```tsx
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', margin: '14px 0 12px' }}>
        <Link href={`/games?date=${prevDay}`} className="date-nav-link">← Prev</Link>
        <h2 className="page-heading" style={{ margin: 0 }}>
          {isToday ? 'Today — ' : ''}{formatDateLabel(date)}
        </h2>
        <Link href={`/games?date=${nextDay}`} className="date-nav-link">Next →</Link>
        {!isToday && (
          <Link href="/games" className="date-nav-today">
            Back to today
          </Link>
        )}
      </div>

      {rows.length === 0 ? (
        <p style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>No games scheduled for this date.</p>
      ) : (
        <>
          <p style={{ fontSize: '11px', color: 'var(--color-text-muted)', margin: '0 0 8px' }}>
            Click <strong>Quality ↕</strong> to sort by best matchup. Click again to return to time order.
          </p>
          <GamesTable rows={rows} />
        </>
      )}
    </div>
  )
```

Add `.date-nav-link` and `.date-nav-today` to `app/globals.css`:

```css
/* Date navigation */
.date-nav-link {
  font-size: 12px;
  color: var(--color-text-primary);
  text-decoration: none;
  padding: 8px 12px;
  border: 1px solid var(--color-border);
  display: inline-block;
}

.date-nav-link:hover {
  border-color: var(--color-accent);
  color: var(--color-accent);
}

.date-nav-today {
  font-size: 11px;
  color: var(--color-text-muted);
  text-decoration: none;
  padding: 6px 4px;
  display: inline-block;
}

.date-nav-today:hover {
  color: var(--color-text-secondary);
}
```

- [ ] **Step 3: Check in browser**

Visit http://localhost:3000/games — the games table should show the same column header treatment as rankings, amber "Matchup →" action links, and comfortably tappable team abbreviation links.

- [ ] **Step 4: Commit**

```bash
git add components/GamesTable.tsx app/games/page.tsx app/globals.css
git commit -m "feat: apply design theme to games table and date navigation"
```

---

## Task 5: StarterTable and BatterTable

**Files:**
- Modify: `components/StarterTable.tsx`
- Modify: `components/BatterTable.tsx`

- [ ] **Step 1: Replace StarterTable with themed version**

```tsx
// components/StarterTable.tsx
import type { StarterStats } from '@/lib/types'

interface Props {
  starters: StarterStats[]
}

function formatIP(ip: number): string {
  const whole = Math.floor(ip)
  const outs = Math.round((ip - whole) * 3)
  return `${whole}.${outs}`
}

export default function StarterTable({ starters }: Props) {
  if (starters.length === 0) {
    return <p style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>No starter data available.</p>
  }

  const sorted = [...starters].sort((a, b) => b.war - a.war)

  return (
    <table className="data-table">
      <thead>
        <tr>
          <th className="th-left">Pitcher</th>
          <th>WAR</th>
          <th>FIP</th>
          <th>IP</th>
          <th>K/9</th>
          <th>BB/9</th>
        </tr>
      </thead>
      <tbody>
        {sorted.map((s, i) => (
          <tr key={s.pitcherId} className={i % 2 === 1 ? 'row-alt' : ''}>
            <td className="td-left td-primary">{s.pitcherName}</td>
            <td className={s.war >= 1 ? 'td-metric-pos' : s.war < 0.3 ? 'td-metric-neg' : ''} style={{ fontWeight: 700 }}>
              {s.war.toFixed(1)}
            </td>
            <td>{s.fip.toFixed(2)}</td>
            <td>{formatIP(s.inningsPitched)}</td>
            <td>{s.strikeoutsPer9.toFixed(1)}</td>
            <td>{s.walksPer9.toFixed(1)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
```

- [ ] **Step 2: Replace BatterTable with themed version**

```tsx
// components/BatterTable.tsx
import type { BatterStats } from '@/lib/types'

interface Props {
  batters: BatterStats[]
  variant: 'regulars' | 'bench' | 'lineup'
}

function fmtRate(v: number): string {
  return v.toFixed(3).replace(/^0/, '')
}

export default function BatterTable({ batters, variant }: Props) {
  if (batters.length === 0) {
    return <p style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>No batter data available.</p>
  }

  const sorted = variant === 'lineup'
    ? batters
    : [...batters].sort(
        (a, b) => b.plateAppearances - a.plateAppearances || b.gamesPlayed - a.gamesPlayed
      )

  const showOrder = variant === 'lineup'

  return (
    <table className="data-table">
      <thead>
        <tr>
          {showOrder && <th>#</th>}
          <th className="th-left">Player</th>
          <th>Pos</th>
          <th>PA</th>
          <th>AB</th>
          <th>HR</th>
          <th>RBI</th>
          <th>BB</th>
          <th>K</th>
          <th>AVG</th>
          <th>OBP</th>
          <th>SLG</th>
          <th>OPS</th>
          <th>wOBA</th>
          <th>oWAR</th>
        </tr>
      </thead>
      <tbody>
        {sorted.map((b, i) => (
          <tr key={b.batterId} className={i % 2 === 1 ? 'row-alt' : ''}>
            {showOrder && <td className="td-muted">{i + 1}</td>}
            <td className="td-left td-primary">{b.batterName}</td>
            <td className="td-muted">{b.position}</td>
            <td>{b.plateAppearances}</td>
            <td>{b.atBats}</td>
            <td>{b.homeRuns}</td>
            <td>{b.rbi}</td>
            <td>{b.walks}</td>
            <td>{b.strikeouts}</td>
            <td>{fmtRate(b.avg)}</td>
            <td>{fmtRate(b.obp)}</td>
            <td>{fmtRate(b.slg)}</td>
            <td>{fmtRate(b.ops)}</td>
            <td>{fmtRate(b.woba)}</td>
            <td className={b.oWar >= 1 ? 'td-metric-pos' : b.oWar < 0 ? 'td-metric-neg' : ''} style={{ fontWeight: 700 }}>
              {b.oWar.toFixed(1)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
```

- [ ] **Step 3: Check in browser**

Visit a team page such as http://localhost:3000/teams/LAD — the batter and pitcher tables should match the rankings table style.

- [ ] **Step 4: Commit**

```bash
git add components/StarterTable.tsx components/BatterTable.tsx
git commit -m "feat: apply design theme to StarterTable and BatterTable"
```

---

## Task 6: Team Page

**Files:**
- Modify: `app/teams/[team]/page.tsx`

- [ ] **Step 1: Replace inline styles in the team page return block**

The data-fetching logic (lines 1–71) is unchanged. Replace only the `return` block:

```tsx
  return (
    <div>
      <div className="page-heading-row">
        <h2 className="page-heading">{metrics.teamName}</h2>
      </div>

      {/* Stat summary boxes */}
      <div className="stat-boxes">
        <div className="stat-box">
          <div className="stat-box-label">Net AdjR/G</div>
          <div className="stat-box-value" style={{ color: metrics.netAdjRPerGame >= 0 ? 'var(--color-metric-pos)' : 'var(--color-metric-neg)' }}>
            {(metrics.netAdjRPerGame >= 0 ? '+' : '')}{metrics.netAdjRPerGame.toFixed(2)}
          </div>
          <div className="stat-box-sub">Rank: #{rank}</div>
        </div>
        <div className="stat-box">
          <div className="stat-box-label">Off WAR/G</div>
          <div className="stat-box-value">{metrics.offWarPerGame.toFixed(2)}</div>
          <div className="stat-box-sub">W-L: {metrics.wins}-{metrics.losses}</div>
        </div>
        <div className="stat-box">
          <div className="stat-box-label">Pit WAR/G</div>
          <div className="stat-box-value">{metrics.pitWarPerGame.toFixed(2)}</div>
          <div className="stat-box-sub">RD/G: {(metrics.actualRdPerGame >= 0 ? '+' : '')}{metrics.actualRdPerGame.toFixed(2)}</div>
        </div>
      </div>

      <div className="section-label">Regulars</div>
      <BatterTable batters={regulars} variant="regulars" />

      <div className="section-label">Bench</div>
      <BatterTable batters={bench} variant="bench" />

      <div className="section-label">Starting Rotation</div>
      <StarterTable starters={rotation} />

      <div className="section-label">Bullpen</div>
      <StarterTable starters={bullpen} />

      <div className="section-label">Upcoming Schedule</div>
      {upcomingGames.length === 0 ? (
        <p style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>No upcoming games found.</p>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th className="th-left">Date</th>
              <th className="th-left">Opponent</th>
              <th>Time</th>
              <th>Matchup</th>
            </tr>
          </thead>
          <tbody>
            {upcomingGames.map((game, i) => {
              const isHome = game.homeTeamId === teamId
              const opponentAbbrev = isHome ? game.awayTeamAbbreviation : game.homeTeamAbbreviation
              const opponentName = isHome ? game.awayTeamName : game.homeTeamName
              return (
                <tr key={game.gameId} className={i % 2 === 1 ? 'row-alt' : ''}>
                  <td className="td-left">{game.gameDate}</td>
                  <td className="td-left">
                    {isHome ? 'vs' : '@'}{' '}
                    <Link href={`/teams/${opponentAbbrev}`} className="table-link">
                      {opponentName}
                    </Link>
                  </td>
                  <td>{game.gameTime}</td>
                  <td>
                    <Link href={`/matchup/${game.gameId}`} className="table-link-action">
                      Matchup →
                    </Link>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </div>
  )
```

Also remove the now-unused `label`, `statBox`, `th`, and `td` style constants at the top of the file (lines 21–24).

- [ ] **Step 2: Check in browser**

Visit http://localhost:3000/teams/LAD — stat boxes, section labels, and the upcoming schedule table should all reflect the new theme.

- [ ] **Step 3: Commit**

```bash
git add app/teams/[team]/page.tsx
git commit -m "feat: apply design theme to team page"
```

---

## Task 7: Matchup Page

**Files:**
- Modify: `app/matchup/[gameId]/page.tsx`

- [ ] **Step 1: Replace inline styles in the matchup page**

The data-fetching logic and `LinescoreTable` component within the file are largely unchanged except for their inline style constants. Replace the `th` and `td` constants and the `LinescoreTable` function, then replace the `return` block.

Replace the two style constants near the top (lines 26–27):

```tsx
// Remove these two lines entirely — they are replaced by CSS classes:
// const th: React.CSSProperties = { ... }
// const td: React.CSSProperties = { ... }
```

Replace the `LinescoreTable` function (lines 36–95) with:

```tsx
function LinescoreTable({ linescore, awayAbbrev, homeAbbrev }: {
  linescore: Linescore
  awayAbbrev: string
  homeAbbrev: string
}) {
  return (
    <div style={{ marginBottom: '16px', overflowX: 'auto' }}>
      <table className="data-table" style={{ width: 'auto' }}>
        <thead>
          <tr>
            <th className="th-left" style={{ minWidth: '40px' }}></th>
            {linescore.innings.map(inn => (
              <th key={inn.num} style={{ minWidth: '22px' }}>{inn.num}</th>
            ))}
            <th style={{ borderLeft: '2px solid #ccc' }}>R</th>
            <th>H</th>
            <th>E</th>
          </tr>
        </thead>
        <tbody>
          {[
            { label: awayAbbrev, side: 'away' as const, total: linescore.awayTotal },
            { label: homeAbbrev, side: 'home' as const, total: linescore.homeTotal },
          ].map(({ label, side, total }, i) => (
            <tr key={label} className={i % 2 === 0 ? '' : 'row-alt'}>
              <td className="td-left" style={{ fontWeight: 700, paddingLeft: '8px' }}>{label}</td>
              {linescore.innings.map(inn => (
                <td key={inn.num}>
                  {inn[side].runs !== undefined ? inn[side].runs : <span style={{ color: '#ccc' }}>–</span>}
                </td>
              ))}
              <td style={{ fontWeight: 700, borderLeft: '2px solid #ccc' }}>{total.runs}</td>
              <td style={{ fontWeight: 700 }}>{total.hits}</td>
              <td style={{ fontWeight: 700 }}>{total.errors}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
```

Replace the `return` block (line 169 onward):

```tsx
  return (
    <div>
      <div className="page-heading-row">
        <h2 className="page-heading">
          <Link href={`/teams/${game.awayTeamAbbreviation}`} className="table-link">
            {game.awayTeamName}
          </Link>
          {' vs '}
          <Link href={`/teams/${game.homeTeamAbbreviation}`} className="table-link">
            {game.homeTeamName}
          </Link>
        </h2>
      </div>
      <p style={{ fontSize: '11px', color: 'var(--color-text-muted)', margin: '0 0 12px' }}>
        {game.gameDate} · {game.status === 'Final' ? 'Final' : game.status === 'Live' ? `Live — ${linescore?.inningState ?? ''} ${linescore?.currentInning ?? ''}` : game.gameTime}
      </p>

      {linescore && <LinescoreTable linescore={linescore} awayAbbrev={game.awayTeamAbbreviation} homeAbbrev={game.homeTeamAbbreviation} />}

      {/* Head-to-head table */}
      <table className="data-table" style={{ marginBottom: '12px' }}>
        <thead>
          <tr>
            <th className="th-left"></th>
            <th>Net AdjR/G</th>
            <th>Off WAR/G</th>
            <th>Pit WAR/G</th>
            <th>W-L</th>
            <th>Proj RD</th>
          </tr>
        </thead>
        <tbody>
          {[
            { m: awayMetrics, abbrev: game.awayTeamAbbreviation, proj: -projRd },
            { m: homeMetrics, abbrev: game.homeTeamAbbreviation, proj: projRd },
          ].map(({ m, abbrev, proj }, i) => (
            <tr key={m.teamId} className={i % 2 === 1 ? 'row-alt' : ''}>
              <td className="td-left" style={{ fontWeight: 700 }}>
                <Link href={`/teams/${abbrev}`} className="table-link">
                  {m.teamName}
                </Link>
                {i === 1 && <span style={{ fontSize: '10px', color: 'var(--color-text-muted)', marginLeft: '4px' }}>(home)</span>}
              </td>
              <td className={m.netAdjRPerGame >= 0 ? 'td-metric-pos' : 'td-metric-neg'}>
                {(m.netAdjRPerGame >= 0 ? '+' : '')}{m.netAdjRPerGame.toFixed(2)}
              </td>
              <td>{m.offWarPerGame.toFixed(2)}</td>
              <td>{m.pitWarPerGame.toFixed(2)}</td>
              <td>{m.wins}-{m.losses}</td>
              <td className={proj >= 0 ? 'td-metric-pos' : 'td-metric-neg'}>
                {(proj >= 0 ? '+' : '')}{proj.toFixed(2)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <p style={{ fontSize: '12px', fontWeight: 700, marginBottom: '12px', color: 'var(--color-text-primary)' }}>
        {favored}
      </p>

      <div className="section-label">Probable Starters</div>
      {!homeStarter && !awayStarter ? (
        <p style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>No probable pitchers announced yet.</p>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th className="th-left">Pitcher</th>
              <th>Team</th>
              <th>WAR</th>
              <th>FIP</th>
              <th>IP</th>
              <th>K/9</th>
              <th>BB/9</th>
            </tr>
          </thead>
          <tbody>
            {[
              { starter: awayStarter, abbrev: game.awayTeamAbbreviation },
              { starter: homeStarter, abbrev: game.homeTeamAbbreviation },
            ].map(({ starter: s, abbrev }, i) => (
              <tr key={abbrev} className={i % 2 === 1 ? 'row-alt' : ''}>
                <td className="td-left td-primary">{s ? s.pitcherName : <span style={{ color: 'var(--color-text-muted)' }}>TBD</span>}</td>
                <td>{abbrev}</td>
                <td className={s && s.war >= 1 ? 'td-metric-pos' : ''} style={{ fontWeight: 700 }}>
                  {s ? s.war.toFixed(1) : '—'}
                </td>
                <td>{s ? s.fip.toFixed(2) : '—'}</td>
                <td>{s ? formatIP(s.inningsPitched) : '—'}</td>
                <td>{s ? s.strikeoutsPer9.toFixed(1) : '—'}</td>
                <td>{s ? s.walksPer9.toFixed(1) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {[
        { abbrev: game.awayTeamAbbreviation, name: game.awayTeamName, lineup: awayLineup },
        { abbrev: game.homeTeamAbbreviation, name: game.homeTeamName, lineup: homeLineup },
      ].map(({ abbrev, name, lineup }) => (
        <div key={abbrev} style={{ marginTop: '16px' }}>
          <div className="section-label">{abbrev} Lineup</div>
          <div style={{ fontSize: '10px', color: 'var(--color-text-muted)', marginBottom: '6px' }}>
            {lineup.posted
              ? `Posted lineup for ${name}`
              : 'Likely — top 9 by PA (lineup not yet posted)'}
          </div>
          <BatterTable batters={lineup.players} variant="lineup" />
        </div>
      ))}
    </div>
  )
```

- [ ] **Step 2: Check in browser**

Navigate to a game's matchup page from Today's Games — the head-to-head table, probable starters, linescore, and lineup tables should all match the new theme.

- [ ] **Step 3: Run the existing test suite**

```bash
npm test
```

Expected: all existing tests pass. These tests cover metrics calculations and API helpers — not visual styles — so they should be unaffected.

- [ ] **Step 4: Commit**

```bash
git add app/matchup/[gameId]/page.tsx
git commit -m "feat: apply design theme to matchup page"
```

---

## Task 8: Final check and cleanup

**Files:**
- None new

- [ ] **Step 1: Full visual walk-through**

Open each page and verify:
- http://localhost:3000 — rankings, charcoal nav, amber active sort column, correct font treatment
- http://localhost:3000/games — games table, date nav buttons, amber action links
- http://localhost:3000/teams/LAD — stat boxes, section labels, all sub-tables
- Navigate to a matchup from the games page — head-to-head, linescore if available, lineups
- Resize browser to ~375px width (mobile) — nav links should be comfortably tappable, action links have adequate padding

- [ ] **Step 2: Check for any leftover `#00c` or `Arial` inline styles**

```bash
grep -r "#00c\|Arial, sans-serif\|background: '#e8e8e8'\|color: '#00c'" app/ components/ --include="*.tsx"
```

Expected: no matches. If any appear, replace the offending inline style with the appropriate CSS class or variable.

- [ ] **Step 3: Run tests one final time**

```bash
npm test
```

Expected: all pass.

- [ ] **Step 4: Final commit**

```bash
git add -A
git commit -m "feat: complete baseball design refresh — charcoal/amber theme, EB Garamond headings, mobile tap targets"
```
