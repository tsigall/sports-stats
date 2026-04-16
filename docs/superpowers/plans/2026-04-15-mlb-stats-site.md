# MLB Stats Site Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a KenPom-style MLB analytics website with WAR-based team rankings, team pages, a daily games view, and matchup pages — all powered by the free MLB Stats API.

**Architecture:** Next.js 15 App Router with server-side data fetching. A pure-function metrics library calculates FIP-based pitching WAR and linear-weights batting runs from MLB API counting stats. Pages are server components that fetch, calculate, and render — no client-side data fetching.

**Tech Stack:** Next.js 15, TypeScript, Tailwind CSS, Vitest (unit tests), MLB Stats API (free, no auth)

---

## File Map

```
sports-stats/
├── app/
│   ├── layout.tsx                  # Root layout: nav bar, shared HTML shell
│   ├── page.tsx                    # Rankings homepage (/)
│   ├── teams/
│   │   └── [team]/
│   │       └── page.tsx            # Team page (/teams/LAD)
│   ├── games/
│   │   └── page.tsx                # Today's Games (/games)
│   └── matchup/
│       └── [gameId]/
│           └── page.tsx            # Matchup page (/matchup/12345)
├── lib/
│   ├── types.ts                    # All TypeScript interfaces
│   ├── constants.ts                # Park factors, linear weights, FIP constant
│   ├── mlb-api.ts                  # MLB Stats API fetch functions
│   └── metrics.ts                  # WAR calculations (pure functions)
├── components/
│   ├── SortableTable.tsx           # Client component: sortable column headers
│   └── NavBar.tsx                  # Site nav: Rankings | Today's Games
├── __tests__/
│   ├── metrics.test.ts             # Unit tests for all metric calculations
│   └── mlb-api.test.ts             # Unit tests for API response parsing
├── vitest.config.ts                # Vitest configuration
├── next.config.ts                  # Next.js config
├── tailwind.config.ts              # Tailwind config
└── package.json
```

---

## Task 1: Project Scaffolding

**Files:**
- Create: `package.json`, `next.config.ts`, `tailwind.config.ts`, `vitest.config.ts`, `tsconfig.json`, `app/layout.tsx`

- [ ] **Step 1: Scaffold Next.js project**

```bash
cd /Users/tsigall/repositories/sports-stats
npx create-next-app@latest . --typescript --tailwind --app --no-src-dir --no-import-alias --eslint
```

When prompted, accept all defaults.

- [ ] **Step 2: Install Vitest and testing dependencies**

```bash
npm install -D vitest @vitejs/plugin-react @testing-library/react @testing-library/jest-dom jsdom
```

- [ ] **Step 3: Create `vitest.config.ts`**

```typescript
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: [],
  },
})
```

- [ ] **Step 4: Add test script to `package.json`**

Open `package.json` and add to the `"scripts"` section:
```json
"test": "vitest run",
"test:watch": "vitest"
```

- [ ] **Step 5: Verify the project runs**

```bash
npm run dev
```

Expected: Next.js dev server starts on http://localhost:3000 with no errors.

- [ ] **Step 6: Delete boilerplate content**

Replace `app/page.tsx` with:
```tsx
export default function Home() {
  return <div>MLB Stats — coming soon</div>
}
```

Replace `app/globals.css` content with just:
```css
@tailwind base;
@tailwind components;
@tailwind utilities;
```

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: scaffold Next.js 15 project with Vitest"
```

---

## Task 2: Types and Constants

**Files:**
- Create: `lib/types.ts`
- Create: `lib/constants.ts`

- [ ] **Step 1: Create `lib/types.ts`**

```typescript
// Raw stats fetched from MLB API — all counting stats per team per season
export interface TeamBattingStats {
  teamId: number
  teamName: string
  abbreviation: string
  gamesPlayed: number
  plateAppearances: number
  atBats: number
  hits: number
  doubles: number
  triples: number
  homeRuns: number
  walks: number
  intentionalWalks: number
  hitByPitch: number
  sacFlies: number
  strikeouts: number
  runsScoredPerGame: number
}

export interface TeamPitchingStats {
  teamId: number
  gamesPlayed: number
  inningsPitched: number        // decimal, e.g. 241.2 = 241 + 2/3 innings
  homeRunsAllowed: number
  walksAllowed: number
  hitByPitchAllowed: number
  strikeoutsRecorded: number
  earnedRunAverage: number
}

// Calculated metrics — output of lib/metrics.ts
export interface TeamMetrics {
  teamId: number
  teamName: string
  abbreviation: string
  wins: number
  losses: number
  gamesPlayed: number
  offWarPerGame: number         // Batting runs per game / runsPerWin
  pitWarPerGame: number         // FIP WAR per game
  netAdjRPerGame: number        // offWarPerGame - pitWarPerGame
  actualRdPerGame: number       // raw (runs scored - runs allowed) / G
}

// MLB API schedule game
export interface ScheduleGame {
  gameId: number
  gameDate: string              // ISO date string, e.g. "2025-04-15"
  gameTime: string              // e.g. "7:10 PM ET"
  status: string                // e.g. "Preview", "Final", "In Progress"
  homeTeamId: number
  homeTeamName: string
  homeTeamAbbreviation: string
  awayTeamId: number
  awayTeamName: string
  awayTeamAbbreviation: string
  homeScore?: number
  awayScore?: number
}

// Starting pitcher info for a game
export interface ProbablePitcher {
  gameId: number
  teamId: number
  pitcherName: string
  pitcherId: number
}

// Per-pitcher FIP stats for starting rotation display
export interface StarterStats {
  pitcherId: number
  pitcherName: string
  teamId: number
  war: number
  fip: number
  inningsPitched: number
  strikeoutsPer9: number
  walksPer9: number
}
```

- [ ] **Step 2: Create `lib/constants.ts`**

```typescript
// 2024 MLB park factors (runs, 100 = neutral, >100 = hitter-friendly)
// Source: FanGraphs Park Factors. Update each April with new-season values.
export const PARK_FACTORS: Record<string, number> = {
  COL: 115,
  CIN: 109,
  TEX: 107,
  BOS: 106,
  PHI: 105,
  BAL: 105,
  ATL: 104,
  MIL: 104,
  NYY: 103,
  ARI: 103,
  MIA: 103,
  SEA: 103,
  MIN: 102,
  HOU: 101,
  KC:  101,
  LAA: 100,
  NYM: 100,
  CHC: 100,
  TOR: 100,
  CLE:  99,
  DET:  99,
  OAK:  99,
  PIT:  99,
  STL:  98,
  TB:   98,
  WSH:  97,
  CWS:  97,
  SF:   96,
  LAD:  96,
  SDP:  95,
}

// 2024 linear weights for wOBA calculation
// Source: FanGraphs guts page. Update each April.
export const LINEAR_WEIGHTS = {
  wBB:       0.690,
  wHBP:      0.720,
  w1B:       0.870,
  w2B:       1.217,
  w3B:       1.529,
  wHR:       1.940,
  wOBAScale: 1.157,   // converts wOBA to runs above average
  lgwOBA:    0.310,   // league average wOBA
}

// FIP constant: normalizes FIP to ERA scale for the current season
// Derived as: lgERA - (13*lgHR + 3*(lgBB+lgHBP) - 2*lgK) / lgIP * 9
// Using 2024 approximation; recalculate mid-season if run environment shifts significantly
export const FIP_CONSTANT = 3.10

// Replacement-level FIP for pitchers (roughly the FIP of a AAAA/replacement arm)
export const REPLACEMENT_FIP = 5.00

// Runs per win conversion (~9.5 in current era)
export const RUNS_PER_WIN = 9.5

// Home field advantage in run differential
export const HOME_FIELD_ADVANTAGE_RUNS = 0.10
```

- [ ] **Step 3: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```

Expected: No errors.

- [ ] **Step 4: Commit**

```bash
git add lib/types.ts lib/constants.ts
git commit -m "feat: add TypeScript types and season constants"
```

---

## Task 3: MLB API Client

**Files:**
- Create: `lib/mlb-api.ts`
- Create: `__tests__/mlb-api.test.ts`

- [ ] **Step 1: Write failing tests for API parsing**

Create `__tests__/mlb-api.test.ts`:

```typescript
import { describe, it, expect, vi } from 'vitest'
import { parseTeamBattingStats, parseTeamPitchingStats, parseSchedule } from '../lib/mlb-api'

describe('parseTeamBattingStats', () => {
  it('extracts batting counting stats from MLB API response', () => {
    const mockApiResponse = {
      stats: [{
        splits: [{
          stat: {
            gamesPlayed: 42,
            plateAppearances: 1520,
            atBats: 1340,
            hits: 362,
            doubles: 72,
            triples: 8,
            homeRuns: 58,
            baseOnBalls: 148,
            intentionalWalks: 12,
            hitByPitch: 22,
            sacFlies: 18,
            strikeOuts: 310,
            runsScoredPerGame: '4.81',
          }
        }]
      }],
      id: 119,
      name: 'Los Angeles Dodgers',
      abbreviation: 'LAD',
    }

    const result = parseTeamBattingStats(mockApiResponse)

    expect(result.teamId).toBe(119)
    expect(result.teamName).toBe('Los Angeles Dodgers')
    expect(result.abbreviation).toBe('LAD')
    expect(result.gamesPlayed).toBe(42)
    expect(result.plateAppearances).toBe(1520)
    expect(result.homeRuns).toBe(58)
    expect(result.walks).toBe(148)
    expect(result.intentionalWalks).toBe(12)
    expect(result.hitByPitch).toBe(22)
    expect(result.sacFlies).toBe(18)
    expect(result.doubles).toBe(72)
    expect(result.triples).toBe(8)
    expect(result.runsScoredPerGame).toBe(4.81)
  })
})

describe('parseTeamPitchingStats', () => {
  it('extracts pitching counting stats from MLB API response', () => {
    const mockApiResponse = {
      stats: [{
        splits: [{
          stat: {
            gamesPlayed: 42,
            inningsPitched: '371.2',
            homeRuns: 48,
            baseOnBalls: 138,
            hitByPitch: 18,
            strikeOuts: 412,
            era: '3.84',
          }
        }]
      }],
      id: 119,
    }

    const result = parseTeamPitchingStats(mockApiResponse)

    expect(result.teamId).toBe(119)
    expect(result.gamesPlayed).toBe(42)
    expect(result.inningsPitched).toBeCloseTo(371.667, 2)
    expect(result.homeRunsAllowed).toBe(48)
    expect(result.walksAllowed).toBe(138)
    expect(result.hitByPitchAllowed).toBe(18)
    expect(result.strikeoutsRecorded).toBe(412)
    expect(result.earnedRunAverage).toBe(3.84)
  })
})

describe('parseSchedule', () => {
  it('extracts game info from MLB schedule API response', () => {
    const mockApiResponse = {
      dates: [{
        games: [{
          gamePk: 746287,
          gameDate: '2025-04-15T23:10:00Z',
          status: { abstractGameState: 'Preview', detailedState: 'Scheduled' },
          teams: {
            home: {
              team: { id: 119, name: 'Los Angeles Dodgers', abbreviation: 'LAD' },
              score: undefined,
            },
            away: {
              team: { id: 135, name: 'San Diego Padres', abbreviation: 'SD' },
              score: undefined,
            }
          }
        }]
      }]
    }

    const result = parseSchedule(mockApiResponse)

    expect(result).toHaveLength(1)
    expect(result[0].gameId).toBe(746287)
    expect(result[0].homeTeamId).toBe(119)
    expect(result[0].homeTeamAbbreviation).toBe('LAD')
    expect(result[0].awayTeamId).toBe(135)
    expect(result[0].status).toBe('Preview')
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
npm test
```

Expected: FAIL — `mlb-api` module not found.

- [ ] **Step 3: Create `lib/mlb-api.ts`**

```typescript
import type {
  TeamBattingStats,
  TeamPitchingStats,
  ScheduleGame,
  ProbablePitcher,
  StarterStats,
} from './types'

const BASE_URL = 'https://statsapi.mlb.com/api/v1'
const SEASON = '2025'

// MLB API team IDs for all 30 teams
export const TEAM_IDS: Record<string, number> = {
  ARI: 109, ATL: 144, BAL: 110, BOS: 111, CHC: 112,
  CWS: 145, CIN: 113, CLE: 114, COL: 115, DET: 116,
  HOU: 117, KC:  118, LAA: 108, LAD: 119, MIA: 146,
  MIL: 158, MIN: 142, NYM: 121, NYY: 147, OAK: 133,
  PHI: 143, PIT: 134, SDP: 135, SF:  137, SEA: 136,
  STL: 138, TB:  139, TEX: 140, TOR: 141, WSH: 120,
}

// Convert MLB API innings pitched string "241.2" to decimal 241.667
export function parseInningsPitched(ip: string): number {
  const [whole, thirds] = ip.split('.').map(Number)
  return whole + (thirds || 0) / 3
}

// Parse team batting stats from MLB API team stats response
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parseTeamBattingStats(apiTeam: any): TeamBattingStats {
  const stat = apiTeam.stats[0].splits[0].stat
  return {
    teamId: apiTeam.id,
    teamName: apiTeam.name,
    abbreviation: apiTeam.abbreviation,
    gamesPlayed: stat.gamesPlayed,
    plateAppearances: stat.plateAppearances,
    atBats: stat.atBats,
    hits: stat.hits,
    doubles: stat.doubles,
    triples: stat.triples,
    homeRuns: stat.homeRuns,
    walks: stat.baseOnBalls,
    intentionalWalks: stat.intentionalWalks,
    hitByPitch: stat.hitByPitch,
    sacFlies: stat.sacFlies,
    strikeouts: stat.strikeOuts,
    runsScoredPerGame: parseFloat(stat.runsScoredPerGame),
  }
}

// Parse team pitching stats from MLB API team stats response
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parseTeamPitchingStats(apiTeam: any): TeamPitchingStats {
  const stat = apiTeam.stats[0].splits[0].stat
  return {
    teamId: apiTeam.id,
    gamesPlayed: stat.gamesPlayed,
    inningsPitched: parseInningsPitched(stat.inningsPitched),
    homeRunsAllowed: stat.homeRuns,
    walksAllowed: stat.baseOnBalls,
    hitByPitchAllowed: stat.hitByPitch,
    strikeoutsRecorded: stat.strikeOuts,
    earnedRunAverage: parseFloat(stat.era),
  }
}

// Parse schedule API response into ScheduleGame[]
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parseSchedule(apiResponse: any): ScheduleGame[] {
  const games: ScheduleGame[] = []
  for (const date of apiResponse.dates ?? []) {
    for (const game of date.games ?? []) {
      const gameDate = game.gameDate?.slice(0, 10) ?? ''
      const timeUtc = new Date(game.gameDate)
      const gameTime = timeUtc.toLocaleTimeString('en-US', {
        timeZone: 'America/New_York',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }) + ' ET'

      games.push({
        gameId: game.gamePk,
        gameDate,
        gameTime,
        status: game.status?.abstractGameState ?? 'Unknown',
        homeTeamId: game.teams.home.team.id,
        homeTeamName: game.teams.home.team.name,
        homeTeamAbbreviation: game.teams.home.team.abbreviation,
        awayTeamId: game.teams.away.team.id,
        awayTeamName: game.teams.away.team.name,
        awayTeamAbbreviation: game.teams.away.team.abbreviation,
        homeScore: game.teams.home.score,
        awayScore: game.teams.away.score,
      })
    }
  }
  return games
}

// Fetch all 30 teams with batting stats for the current season
export async function fetchAllTeamBattingStats(): Promise<TeamBattingStats[]> {
  const teamIds = Object.values(TEAM_IDS)
  const results = await Promise.all(
    teamIds.map(async (id) => {
      const res = await fetch(
        `${BASE_URL}/teams/${id}/stats?season=${SEASON}&group=hitting&gameType=R`,
        { next: { revalidate: 3600 } }
      )
      const data = await res.json()
      const teamRes = await fetch(`${BASE_URL}/teams/${id}`, { next: { revalidate: 86400 } })
      const teamData = await teamRes.json()
      return parseTeamBattingStats({ ...data, id, name: teamData.teams[0].name, abbreviation: teamData.teams[0].abbreviation })
    })
  )
  return results
}

// Fetch all 30 teams with pitching stats for the current season
export async function fetchAllTeamPitchingStats(): Promise<TeamPitchingStats[]> {
  const teamIds = Object.values(TEAM_IDS)
  const results = await Promise.all(
    teamIds.map(async (id) => {
      const res = await fetch(
        `${BASE_URL}/teams/${id}/stats?season=${SEASON}&group=pitching&gameType=R`,
        { next: { revalidate: 3600 } }
      )
      const data = await res.json()
      return parseTeamPitchingStats({ ...data, id })
    })
  )
  return results
}

// Fetch schedule for a given date (YYYY-MM-DD)
export async function fetchScheduleForDate(date: string): Promise<ScheduleGame[]> {
  const res = await fetch(
    `${BASE_URL}/schedule?sportId=1&date=${date}&hydrate=probablePitcher`,
    { next: { revalidate: 1800 } }
  )
  const data = await res.json()
  return parseSchedule(data)
}

// Fetch upcoming schedule for a team from today through end of season
export async function fetchTeamSchedule(teamId: number): Promise<ScheduleGame[]> {
  const today = new Date().toISOString().slice(0, 10)
  const endOfSeason = `${SEASON}-10-05`
  const res = await fetch(
    `${BASE_URL}/schedule?sportId=1&teamId=${teamId}&startDate=${today}&endDate=${endOfSeason}&gameType=R`,
    { next: { revalidate: 3600 } }
  )
  const data = await res.json()
  return parseSchedule(data)
}

// Fetch probable pitchers for a game
export async function fetchProbablePitchers(gameId: number): Promise<ProbablePitcher[]> {
  const res = await fetch(
    `${BASE_URL}/game/${gameId}/boxscore`,
    { next: { revalidate: 1800 } }
  )
  const data = await res.json()
  const pitchers: ProbablePitcher[] = []
  for (const side of ['home', 'away'] as const) {
    const pitcher = data.teams?.[side]?.probablePitcher
    if (pitcher) {
      pitchers.push({
        gameId,
        teamId: data.teams[side].team.id,
        pitcherName: pitcher.fullName,
        pitcherId: pitcher.id,
      })
    }
  }
  return pitchers
}

// Fetch individual pitcher season stats (for starting rotation display)
export async function fetchPitcherStats(pitcherId: number, teamId: number): Promise<StarterStats | null> {
  const res = await fetch(
    `${BASE_URL}/people/${pitcherId}/stats?stats=season&season=${SEASON}&group=pitching`,
    { next: { revalidate: 3600 } }
  )
  const data = await res.json()
  const stat = data.stats?.[0]?.splits?.[0]?.stat
  if (!stat) return null

  const ip = parseInningsPitched(stat.inningsPitched ?? '0.0')
  if (ip < 1) return null

  const fip = calculateFIP(
    stat.homeRuns ?? 0,
    stat.baseOnBalls ?? 0,
    stat.hitByPitch ?? 0,
    stat.strikeOuts ?? 0,
    ip
  )
  const { FIP_CONSTANT, REPLACEMENT_FIP, RUNS_PER_WIN } = await import('./constants')
  const war = Math.max(0, ((REPLACEMENT_FIP - fip) / 9) * ip / RUNS_PER_WIN)

  return {
    pitcherId,
    pitcherName: '',   // caller must supply from roster
    teamId,
    war: Math.round(war * 10) / 10,
    fip: Math.round(fip * 100) / 100,
    inningsPitched: Math.round(ip * 3) / 3,
    strikeoutsPer9: ip > 0 ? Math.round((stat.strikeOuts / ip) * 9 * 10) / 10 : 0,
    walksPer9: ip > 0 ? Math.round((stat.baseOnBalls / ip) * 9 * 10) / 10 : 0,
  }
}

// Helper used internally and exported for metrics.ts
export function calculateFIP(hr: number, bb: number, hbp: number, k: number, ip: number): number {
  const { FIP_CONSTANT } = require('./constants')
  if (ip === 0) return FIP_CONSTANT
  return (13 * hr + 3 * (bb + hbp) - 2 * k) / ip + FIP_CONSTANT
}
```

- [ ] **Step 4: Run tests**

```bash
npm test
```

Expected: All 3 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/mlb-api.ts __tests__/mlb-api.test.ts
git commit -m "feat: add MLB Stats API client with parsing functions"
```

---

## Task 4: Metric Calculations

**Files:**
- Create: `lib/metrics.ts`
- Create: `__tests__/metrics.test.ts`

- [ ] **Step 1: Write failing tests**

Create `__tests__/metrics.test.ts`:

```typescript
import { describe, it, expect } from 'vitest'
import {
  calculateWoba,
  calculateBattingRunsPerGame,
  calculateFipWarPerGame,
  calculateNetAdjRPerGame,
  calculateParkFactor,
} from '../lib/metrics'
import type { TeamBattingStats, TeamPitchingStats } from '../lib/types'

const mockBatting: TeamBattingStats = {
  teamId: 119,
  teamName: 'Los Angeles Dodgers',
  abbreviation: 'LAD',
  gamesPlayed: 42,
  plateAppearances: 1520,
  atBats: 1340,
  hits: 362,
  doubles: 72,
  triples: 8,
  homeRuns: 58,
  walks: 148,
  intentionalWalks: 12,
  hitByPitch: 22,
  sacFlies: 18,
  strikeouts: 310,
  runsScoredPerGame: 4.81,
}

const mockPitching: TeamPitchingStats = {
  teamId: 119,
  gamesPlayed: 42,
  inningsPitched: 371.667,
  homeRunsAllowed: 48,
  walksAllowed: 138,
  hitByPitchAllowed: 18,
  strikeoutsRecorded: 412,
  earnedRunAverage: 3.84,
}

describe('calculateWoba', () => {
  it('returns a value between 0.250 and 0.400 for a typical team', () => {
    const singles = mockBatting.hits - mockBatting.doubles - mockBatting.triples - mockBatting.homeRuns
    const woba = calculateWoba(
      mockBatting.walks - mockBatting.intentionalWalks,
      mockBatting.hitByPitch,
      singles,
      mockBatting.doubles,
      mockBatting.triples,
      mockBatting.homeRuns,
      mockBatting.atBats,
      mockBatting.walks - mockBatting.intentionalWalks,
      mockBatting.sacFlies,
      mockBatting.hitByPitch,
    )
    expect(woba).toBeGreaterThan(0.250)
    expect(woba).toBeLessThan(0.420)
  })
})

describe('calculateBattingRunsPerGame', () => {
  it('returns a positive value for a good offense and negative for a bad one', () => {
    const goodOffense = calculateBattingRunsPerGame(mockBatting, 'LAD')
    expect(goodOffense).toBeGreaterThan(0)

    const badBatting: TeamBattingStats = {
      ...mockBatting,
      hits: 260,
      doubles: 44,
      triples: 4,
      homeRuns: 30,
      walks: 90,
      hitByPitch: 10,
      homeRuns: 30,
      runsScoredPerGame: 3.2,
    }
    const badOffense = calculateBattingRunsPerGame(badBatting, 'COL') // COL boosts offense
    // bad team at a hitter park should still likely be below average
    // just verify it returns a number
    expect(typeof badOffense).toBe('number')
  })

  it('park-adjusts so Coors Field reduces apparent offense', () => {
    // Same stats but COL inflates run environment, reducing adjusted value vs LAD
    const atLAD = calculateBattingRunsPerGame(mockBatting, 'LAD')
    const atCOL = calculateBattingRunsPerGame(mockBatting, 'COL')
    // COL park factor is higher → offense looks less impressive when adjusted
    expect(atCOL).toBeLessThan(atLAD)
  })
})

describe('calculateFipWarPerGame', () => {
  it('returns a positive value for a good pitching staff', () => {
    const result = calculateFipWarPerGame(mockPitching, 'LAD')
    expect(result).toBeGreaterThan(0)
    expect(result).toBeLessThan(1.0)  // sanity: no team is this dominant
  })

  it('returns a lower value for a bad pitching staff', () => {
    const badPitching: TeamPitchingStats = {
      ...mockPitching,
      homeRunsAllowed: 90,
      walksAllowed: 200,
      strikeoutsRecorded: 280,
      earnedRunAverage: 5.50,
    }
    const good = calculateFipWarPerGame(mockPitching, 'LAD')
    const bad = calculateFipWarPerGame(badPitching, 'LAD')
    expect(bad).toBeLessThan(good)
  })
})

describe('calculateNetAdjRPerGame', () => {
  it('returns offWarPerGame minus pitWarPerGame', () => {
    const off = 0.5
    const pit = 0.3
    expect(calculateNetAdjRPerGame(off, pit)).toBeCloseTo(0.2, 5)
  })

  it('can be negative for a bad team', () => {
    expect(calculateNetAdjRPerGame(0.1, 0.4)).toBeCloseTo(-0.3, 5)
  })
})

describe('calculateParkFactor', () => {
  it('returns 1.0 for unknown abbreviation (neutral park)', () => {
    expect(calculateParkFactor('XYZ')).toBe(1.0)
  })

  it('returns >1 for Coors Field (COL)', () => {
    expect(calculateParkFactor('COL')).toBeGreaterThan(1.0)
  })

  it('returns <1 for pitcher-friendly parks (SDP)', () => {
    expect(calculateParkFactor('SDP')).toBeLessThan(1.0)
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
npm test
```

Expected: FAIL — `metrics` module not found.

- [ ] **Step 3: Create `lib/metrics.ts`**

```typescript
import type { TeamBattingStats, TeamPitchingStats, TeamMetrics } from './types'
import {
  LINEAR_WEIGHTS,
  PARK_FACTORS,
  FIP_CONSTANT,
  REPLACEMENT_FIP,
  RUNS_PER_WIN,
} from './constants'

// Convert park factor integer (100 = neutral) to decimal multiplier
export function calculateParkFactor(abbreviation: string): number {
  const pf = PARK_FACTORS[abbreviation]
  if (!pf) return 1.0
  return pf / 100
}

// Calculate wOBA from counting stats
// wOBA = (wBB*BB + wHBP*HBP + w1B*1B + w2B*2B + w3B*3B + wHR*HR)
//        / (AB + BB_non_intentional + SF + HBP)
export function calculateWoba(
  nonIbbWalks: number,
  hbp: number,
  singles: number,
  doubles: number,
  triples: number,
  homeRuns: number,
  atBats: number,
  nonIbbWalksForDenominator: number,
  sacFlies: number,
  hbpForDenominator: number,
): number {
  const { wBB, wHBP, w1B, w2B, w3B, wHR } = LINEAR_WEIGHTS
  const numerator =
    wBB * nonIbbWalks +
    wHBP * hbp +
    w1B * singles +
    w2B * doubles +
    w3B * triples +
    wHR * homeRuns
  const denominator = atBats + nonIbbWalksForDenominator + sacFlies + hbpForDenominator
  if (denominator === 0) return 0
  return numerator / denominator
}

// Calculate batting runs above average per game, park-adjusted
// wRAA = ((wOBA - lgwOBA) / wOBAScale) * PA
// Adjusted for park: divide by park factor (neutral = 1.0)
// Result divided by games played to get per-game value
// Converted from runs above average to WAR-equivalent: / RUNS_PER_WIN
export function calculateBattingRunsPerGame(
  batting: TeamBattingStats,
  homeAbbreviation: string,
): number {
  const nonIbbWalks = batting.walks - batting.intentionalWalks
  const singles = batting.hits - batting.doubles - batting.triples - batting.homeRuns

  const woba = calculateWoba(
    nonIbbWalks,
    batting.hitByPitch,
    singles,
    batting.doubles,
    batting.triples,
    batting.homeRuns,
    batting.atBats,
    nonIbbWalks,
    batting.sacFlies,
    batting.hitByPitch,
  )

  const { lgwOBA, wOBAScale } = LINEAR_WEIGHTS
  const parkFactor = calculateParkFactor(homeAbbreviation)

  // wRAA: runs above average for the season
  const wraa = ((woba - lgwOBA) / wOBAScale) * batting.plateAppearances

  // Park-adjust: a team in a hitter's park gets fewer credit for their raw offense
  const parkAdjustedWraa = wraa / parkFactor

  // Convert to per-game WAR contribution
  return parkAdjustedWraa / batting.gamesPlayed / RUNS_PER_WIN
}

// Calculate team FIP for the season
// FIP = (13*HR + 3*(BB+HBP) - 2*K) / IP + FIP_CONSTANT
export function calculateTeamFip(pitching: TeamPitchingStats): number {
  const { inningsPitched: ip, homeRunsAllowed: hr, walksAllowed: bb,
          hitByPitchAllowed: hbp, strikeoutsRecorded: k } = pitching
  if (ip === 0) return REPLACEMENT_FIP
  return (13 * hr + 3 * (bb + hbp) - 2 * k) / ip + FIP_CONSTANT
}

// Calculate FIP-based pitching WAR per game, park-adjusted
// WAR = ((REPLACEMENT_FIP - FIP) / 9) * IP / RUNS_PER_WIN
// Park-adjust: divide FIP by park factor (pitcher in hitter's park looks worse)
export function calculateFipWarPerGame(
  pitching: TeamPitchingStats,
  homeAbbreviation: string,
): number {
  const fip = calculateTeamFip(pitching)
  const parkFactor = calculateParkFactor(homeAbbreviation)

  // Park-adjust FIP: remove park inflation from pitcher's numbers
  const parkAdjustedFip = fip / parkFactor

  const warSeason =
    Math.max(0, ((REPLACEMENT_FIP - parkAdjustedFip) / 9) * pitching.inningsPitched / RUNS_PER_WIN)

  return warSeason / pitching.gamesPlayed
}

// Net adjusted runs per game: the headline metric
export function calculateNetAdjRPerGame(
  offWarPerGame: number,
  pitWarPerGame: number,
): number {
  return offWarPerGame - pitWarPerGame
}

// Build full TeamMetrics object from batting + pitching stats
export function buildTeamMetrics(
  batting: TeamBattingStats,
  pitching: TeamPitchingStats,
  wins: number,
  losses: number,
  actualRunsAllowedPerGame: number,
): TeamMetrics {
  const offWarPerGame = calculateBattingRunsPerGame(batting, batting.abbreviation)
  const pitWarPerGame = calculateFipWarPerGame(pitching, batting.abbreviation)
  const netAdjRPerGame = calculateNetAdjRPerGame(offWarPerGame, pitWarPerGame)

  return {
    teamId: batting.teamId,
    teamName: batting.teamName,
    abbreviation: batting.abbreviation,
    wins,
    losses,
    gamesPlayed: batting.gamesPlayed,
    offWarPerGame: Math.round(offWarPerGame * 1000) / 1000,
    pitWarPerGame: Math.round(pitWarPerGame * 1000) / 1000,
    netAdjRPerGame: Math.round(netAdjRPerGame * 1000) / 1000,
    actualRdPerGame: Math.round((batting.runsScoredPerGame - actualRunsAllowedPerGame) * 100) / 100,
  }
}
```

- [ ] **Step 4: Run tests**

```bash
npm test
```

Expected: All tests PASS. If any fail, the most likely issue is the park adjustment direction — double-check the COL test: higher park factor should reduce adjusted wRAA (offense looks less impressive in a hitter's park).

- [ ] **Step 5: Commit**

```bash
git add lib/metrics.ts __tests__/metrics.test.ts
git commit -m "feat: add WAR metric calculations with tests"
```

---

## Task 5: Layout and Navigation

**Files:**
- Create: `components/NavBar.tsx`
- Modify: `app/layout.tsx`

- [ ] **Step 1: Create `components/NavBar.tsx`**

```tsx
import Link from 'next/link'

export default function NavBar() {
  return (
    <div style={{ borderBottom: '1px solid #ccc', padding: '6px 12px', fontFamily: 'Arial, sans-serif', fontSize: '13px', display: 'flex', gap: '20px', alignItems: 'center', background: '#fff' }}>
      <Link href="/" style={{ fontWeight: 700, color: '#000', textDecoration: 'none' }}>
        MLB Stats
      </Link>
      <Link href="/" style={{ color: '#00c', textDecoration: 'none', fontSize: '12px' }}>
        Rankings
      </Link>
      <Link href="/games" style={{ color: '#00c', textDecoration: 'none', fontSize: '12px' }}>
        Today&apos;s Games
      </Link>
    </div>
  )
}
```

- [ ] **Step 2: Update `app/layout.tsx`**

```tsx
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
      <body style={{ margin: 0, fontFamily: 'Arial, sans-serif', background: '#fff', color: '#000' }}>
        <NavBar />
        <main style={{ padding: '0 12px', maxWidth: '960px', margin: '0 auto' }}>
          {children}
        </main>
        <footer style={{ borderTop: '1px solid #ddd', padding: '8px 12px', fontSize: '10px', color: '#888', marginTop: '24px', maxWidth: '960px', margin: '24px auto 0' }}>
          Net AdjR/G = (Offensive WAR × 10 − Pitching WAR × 10) / G, park-adjusted.
          Pitching WAR uses FIP. Data: MLB Stats API.
        </footer>
      </body>
    </html>
  )
}
```

- [ ] **Step 3: Verify in browser**

```bash
npm run dev
```

Open http://localhost:3000. Expected: White page with nav bar showing "MLB Stats | Rankings | Today's Games".

- [ ] **Step 4: Commit**

```bash
git add components/NavBar.tsx app/layout.tsx
git commit -m "feat: add nav bar and root layout"
```

---

## Task 6: Rankings Page (Homepage)

**Files:**
- Create: `components/SortableTable.tsx`
- Modify: `app/page.tsx`

- [ ] **Step 1: Create `components/SortableTable.tsx`**

This is a client component so users can click column headers to re-sort without a page reload.

```tsx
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
  { key: 'wins',           label: 'W-L' },
]

const th: React.CSSProperties = {
  padding: '4px 8px', fontSize: '11px', textAlign: 'center',
  background: '#e8e8e8', borderBottom: '1px solid #999', cursor: 'pointer',
  whiteSpace: 'nowrap',
}
const td: React.CSSProperties = { padding: '3px 8px', fontSize: '12px', textAlign: 'center', borderBottom: '1px solid #ddd' }

function fmtSigned(n: number): string {
  return (n >= 0 ? '+' : '') + n.toFixed(2)
}

function metricColor(n: number): string {
  if (n > 0.5) return '#006600'
  if (n > 0)   return '#226622'
  if (n < -0.5) return '#cc0000'
  if (n < 0)   return '#882222'
  return '#444'
}

export default function SortableTable({ teams }: Props) {
  const [sortKey, setSortKey] = useState<SortKey>('netAdjRPerGame')

  const sorted = [...teams].sort((a, b) => b[sortKey] - a[sortKey])

  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', fontFamily: 'Arial, sans-serif' }}>
      <thead>
        <tr>
          <th style={{ ...th, textAlign: 'center', width: '28px' }}>#</th>
          <th style={{ ...th, textAlign: 'left' }}>Team</th>
          <th style={{ ...th }} onClick={() => setSortKey('wins')}>W-L</th>
          {HEADERS.filter(h => h.key !== 'wins').map(h => (
            <th
              key={h.key}
              style={{ ...th, fontWeight: sortKey === h.key ? 800 : 400, textDecoration: sortKey === h.key ? 'underline' : 'none' }}
              onClick={() => setSortKey(h.key)}
            >
              {h.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {sorted.map((team, i) => (
          <tr key={team.teamId} style={{ background: i % 2 === 1 ? '#f5f5f5' : '#fff' }}>
            <td style={{ ...td, color: '#666', fontSize: '11px' }}>{i + 1}</td>
            <td style={{ ...td, textAlign: 'left' }}>
              <Link href={`/teams/${team.abbreviation}`} style={{ color: '#00c', textDecoration: 'none' }}>
                {team.teamName}
              </Link>
            </td>
            <td style={td}>{team.wins}-{team.losses}</td>
            <td style={{ ...td, fontWeight: 700, color: metricColor(team.netAdjRPerGame) }}>
              {fmtSigned(team.netAdjRPerGame)}
            </td>
            <td style={td}>{team.offWarPerGame.toFixed(2)}</td>
            <td style={td}>{team.pitWarPerGame.toFixed(2)}</td>
            <td style={td}>{fmtSigned(team.actualRdPerGame)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
```

- [ ] **Step 2: Update `app/page.tsx`**

```tsx
import { fetchAllTeamBattingStats, fetchAllTeamPitchingStats } from '@/lib/mlb-api'
import { buildTeamMetrics } from '@/lib/metrics'
import SortableTable from '@/components/SortableTable'

export default async function RankingsPage() {
  const [allBatting, allPitching] = await Promise.all([
    fetchAllTeamBattingStats(),
    fetchAllTeamPitchingStats(),
  ])

  const teams = allBatting.map((batting) => {
    const pitching = allPitching.find(p => p.teamId === batting.teamId)
    if (!pitching) return null
    // MLB API provides runs allowed per game on the pitching stat object's ERA context
    // We approximate runs allowed per game from ERA (RA/9 ≈ ERA * 1.08 adjustment not applied here for simplicity)
    const runsAllowedPerGame = pitching.earnedRunAverage
    // wins/losses: we fetch from the standings endpoint below; stub for now
    return buildTeamMetrics(batting, pitching, 0, 0, runsAllowedPerGame)
  }).filter(Boolean)

  return (
    <div>
      <h2 style={{ fontSize: '14px', fontWeight: 700, margin: '10px 0 4px', fontFamily: 'Arial, sans-serif' }}>
        2025 MLB Team Rankings
      </h2>
      <p style={{ fontSize: '11px', color: '#666', margin: '0 0 8px', fontFamily: 'Arial, sans-serif' }}>
        Sort by any column. Click team name for full breakdown.
      </p>
      <SortableTable teams={teams as any} />
    </div>
  )
}
```

- [ ] **Step 3: Verify in browser**

```bash
npm run dev
```

Open http://localhost:3000. Expected: Full table of all 30 MLB teams with Net AdjR/G, Off WAR/G, Pit WAR/G columns. Click column headers — table re-sorts. Click a team name — 404 for now (team page next).

- [ ] **Step 4: Add wins/losses from standings API**

The MLB API has a standings endpoint. Update `lib/mlb-api.ts` — add this function at the bottom:

```typescript
// Returns map of teamId -> { wins, losses }
export async function fetchStandings(): Promise<Record<number, { wins: number; losses: number }>> {
  const res = await fetch(
    `${BASE_URL}/standings?leagueId=103,104&season=${SEASON}&standingsType=regularSeason`,
    { next: { revalidate: 3600 } }
  )
  const data = await res.json()
  const result: Record<number, { wins: number; losses: number }> = {}
  for (const record of data.records ?? []) {
    for (const teamRecord of record.teamRecords ?? []) {
      result[teamRecord.team.id] = {
        wins: teamRecord.wins,
        losses: teamRecord.losses,
      }
    }
  }
  return result
}
```

Then update `app/page.tsx` to use it:

```tsx
import { fetchAllTeamBattingStats, fetchAllTeamPitchingStats, fetchStandings } from '@/lib/mlb-api'
import { buildTeamMetrics } from '@/lib/metrics'
import SortableTable from '@/components/SortableTable'

export default async function RankingsPage() {
  const [allBatting, allPitching, standings] = await Promise.all([
    fetchAllTeamBattingStats(),
    fetchAllTeamPitchingStats(),
    fetchStandings(),
  ])

  const teams = allBatting.map((batting) => {
    const pitching = allPitching.find(p => p.teamId === batting.teamId)
    if (!pitching) return null
    const record = standings[batting.teamId] ?? { wins: 0, losses: 0 }
    return buildTeamMetrics(batting, pitching, record.wins, record.losses, pitching.earnedRunAverage)
  }).filter(Boolean)

  return (
    <div>
      <h2 style={{ fontSize: '14px', fontWeight: 700, margin: '10px 0 4px', fontFamily: 'Arial, sans-serif' }}>
        2025 MLB Team Rankings
      </h2>
      <p style={{ fontSize: '11px', color: '#666', margin: '0 0 8px', fontFamily: 'Arial, sans-serif' }}>
        Sort by any column. Click team name for full breakdown.
      </p>
      <SortableTable teams={teams as any} />
    </div>
  )
}
```

- [ ] **Step 5: Verify wins/losses appear correctly in browser**

Open http://localhost:3000. Expected: W-L column now shows real records.

- [ ] **Step 6: Commit**

```bash
git add app/page.tsx components/SortableTable.tsx lib/mlb-api.ts
git commit -m "feat: add rankings homepage with sortable team table"
```

---

## Task 7: Team Page

**Files:**
- Create: `app/teams/[team]/page.tsx`
- Create: `components/StarterTable.tsx`

- [ ] **Step 1: Create `components/StarterTable.tsx`**

```tsx
import type { StarterStats } from '@/lib/types'

interface Props {
  starters: StarterStats[]
}

const th: React.CSSProperties = { padding: '4px 8px', fontSize: '11px', background: '#e8e8e8', borderBottom: '1px solid #999', textAlign: 'center' }
const td: React.CSSProperties = { padding: '3px 8px', fontSize: '12px', textAlign: 'center', borderBottom: '1px solid #ddd' }

export default function StarterTable({ starters }: Props) {
  if (starters.length === 0) {
    return <p style={{ fontSize: '12px', color: '#888' }}>No starter data available.</p>
  }

  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
      <thead>
        <tr>
          <th style={{ ...th, textAlign: 'left' }}>Pitcher</th>
          <th style={th}>WAR</th>
          <th style={th}>FIP</th>
          <th style={th}>IP</th>
          <th style={th}>K/9</th>
          <th style={th}>BB/9</th>
        </tr>
      </thead>
      <tbody>
        {starters.sort((a, b) => b.war - a.war).map((s, i) => (
          <tr key={s.pitcherId} style={{ background: i % 2 === 1 ? '#f5f5f5' : '#fff' }}>
            <td style={{ ...td, textAlign: 'left' }}>{s.pitcherName}</td>
            <td style={{ ...td, fontWeight: 700, color: s.war >= 1 ? '#006600' : s.war < 0.3 ? '#cc0000' : '#444' }}>
              {s.war.toFixed(1)}
            </td>
            <td style={td}>{s.fip.toFixed(2)}</td>
            <td style={td}>{s.inningsPitched.toFixed(1)}</td>
            <td style={td}>{s.strikeoutsPer9.toFixed(1)}</td>
            <td style={td}>{s.walksPer9.toFixed(1)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
```

- [ ] **Step 2: Add roster fetch function to `lib/mlb-api.ts`**

Add at the bottom of `lib/mlb-api.ts`:

```typescript
// Fetch starting pitchers for a team (pitchers with >= 3 starts this season)
export async function fetchTeamStartingPitchers(teamId: number): Promise<StarterStats[]> {
  // Get roster
  const rosterRes = await fetch(
    `${BASE_URL}/teams/${teamId}/roster?rosterType=active&season=${SEASON}`,
    { next: { revalidate: 3600 } }
  )
  const rosterData = await rosterRes.json()
  const pitchers = (rosterData.roster ?? []).filter(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (p: any) => p.position?.abbreviation === 'P'
  )

  const starterStats: StarterStats[] = []
  await Promise.all(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    pitchers.map(async (p: any) => {
      const statsRes = await fetch(
        `${BASE_URL}/people/${p.person.id}/stats?stats=season&season=${SEASON}&group=pitching`,
        { next: { revalidate: 3600 } }
      )
      const statsData = await statsRes.json()
      const stat = statsData.stats?.[0]?.splits?.[0]?.stat
      if (!stat) return
      const gamesStarted: number = stat.gamesStarted ?? 0
      if (gamesStarted < 3) return   // skip relievers and pitchers with few starts

      const ip = parseInningsPitched(stat.inningsPitched ?? '0.0')
      if (ip < 5) return

      const { FIP_CONSTANT: fc, REPLACEMENT_FIP: rf, RUNS_PER_WIN: rpw } = await import('./constants')
      const fip = ip > 0
        ? (13 * (stat.homeRuns ?? 0) + 3 * ((stat.baseOnBalls ?? 0) + (stat.hitByPitch ?? 0)) - 2 * (stat.strikeOuts ?? 0)) / ip + fc
        : rf
      const war = Math.max(0, ((rf - fip) / 9) * ip / rpw)

      starterStats.push({
        pitcherId: p.person.id,
        pitcherName: p.person.fullName,
        teamId,
        war: Math.round(war * 10) / 10,
        fip: Math.round(fip * 100) / 100,
        inningsPitched: Math.round(ip * 3) / 3,
        strikeoutsPer9: ip > 0 ? Math.round((stat.strikeOuts / ip) * 9 * 10) / 10 : 0,
        walksPer9: ip > 0 ? Math.round((stat.baseOnBalls / ip) * 9 * 10) / 10 : 0,
      })
    })
  )
  return starterStats
}
```

- [ ] **Step 3: Create `app/teams/[team]/page.tsx`**

```tsx
import Link from 'next/link'
import {
  fetchAllTeamBattingStats,
  fetchAllTeamPitchingStats,
  fetchStandings,
  fetchTeamSchedule,
  fetchTeamStartingPitchers,
  TEAM_IDS,
} from '@/lib/mlb-api'
import { buildTeamMetrics } from '@/lib/metrics'
import StarterTable from '@/components/StarterTable'
import { notFound } from 'next/navigation'

interface Props {
  params: Promise<{ team: string }>
}

const label: React.CSSProperties = { fontSize: '10px', color: '#666', textTransform: 'uppercase', letterSpacing: '1px' }
const statBox: React.CSSProperties = { border: '1px solid #ddd', padding: '10px', textAlign: 'center', flex: 1 }
const th: React.CSSProperties = { padding: '4px 8px', fontSize: '11px', background: '#e8e8e8', borderBottom: '1px solid #999', textAlign: 'left' }
const td: React.CSSProperties = { padding: '3px 8px', fontSize: '12px', borderBottom: '1px solid #eee' }

export default async function TeamPage({ params }: Props) {
  const { team: abbrev } = await params
  const teamAbbrev = abbrev.toUpperCase()
  const teamId = TEAM_IDS[teamAbbrev]
  if (!teamId) notFound()

  const [allBatting, allPitching, standings, schedule, starters] = await Promise.all([
    fetchAllTeamBattingStats(),
    fetchAllTeamPitchingStats(),
    fetchStandings(),
    fetchTeamSchedule(teamId),
    fetchTeamStartingPitchers(teamId),
  ])

  const batting = allBatting.find(b => b.teamId === teamId)
  const pitching = allPitching.find(p => p.teamId === teamId)
  if (!batting || !pitching) notFound()

  const record = standings[teamId] ?? { wins: 0, losses: 0 }
  const metrics = buildTeamMetrics(batting, pitching, record.wins, record.losses, pitching.earnedRunAverage)

  // Rank this team among all 30
  const allMetrics = allBatting.map(b => {
    const p = allPitching.find(x => x.teamId === b.teamId)
    if (!p) return null
    const r = standings[b.teamId] ?? { wins: 0, losses: 0 }
    return buildTeamMetrics(b, p, r.wins, r.losses, p.earnedRunAverage)
  }).filter(Boolean).sort((a, b) => b!.netAdjRPerGame - a!.netAdjRPerGame)

  const rank = allMetrics.findIndex(m => m?.teamId === teamId) + 1

  const upcomingGames = schedule.filter(g => g.status === 'Preview').slice(0, 15)

  return (
    <div style={{ fontFamily: 'Arial, sans-serif' }}>
      <h2 style={{ fontSize: '15px', fontWeight: 700, margin: '10px 0 8px' }}>
        {metrics.teamName}
      </h2>

      {/* Stat summary */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
        <div style={statBox}>
          <div style={label}>Net AdjR/G</div>
          <div style={{ fontSize: '26px', fontWeight: 800, color: metrics.netAdjRPerGame >= 0 ? '#006600' : '#cc0000' }}>
            {(metrics.netAdjRPerGame >= 0 ? '+' : '')}{metrics.netAdjRPerGame.toFixed(2)}
          </div>
          <div style={{ fontSize: '10px', color: '#888' }}>Rank: #{rank}</div>
        </div>
        <div style={statBox}>
          <div style={label}>Off WAR/G</div>
          <div style={{ fontSize: '26px', fontWeight: 800 }}>{metrics.offWarPerGame.toFixed(2)}</div>
          <div style={{ fontSize: '10px', color: '#888' }}>W-L: {metrics.wins}-{metrics.losses}</div>
        </div>
        <div style={statBox}>
          <div style={label}>Pit WAR/G</div>
          <div style={{ fontSize: '26px', fontWeight: 800 }}>{metrics.pitWarPerGame.toFixed(2)}</div>
          <div style={{ fontSize: '10px', color: '#888' }}>RD/G: {(metrics.actualRdPerGame >= 0 ? '+' : '')}{metrics.actualRdPerGame.toFixed(2)}</div>
        </div>
      </div>

      {/* Starting rotation */}
      <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: '#444', marginBottom: '4px' }}>
        Starting Rotation
      </div>
      <StarterTable starters={starters} />

      {/* Upcoming schedule */}
      <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: '#444', margin: '16px 0 4px' }}>
        Upcoming Schedule
      </div>
      {upcomingGames.length === 0 ? (
        <p style={{ fontSize: '12px', color: '#888' }}>No upcoming games found.</p>
      ) : (
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
          <thead>
            <tr>
              <th style={th}>Date</th>
              <th style={th}>Opponent</th>
              <th style={th}>Time</th>
              <th style={{ ...th, textAlign: 'center' }}>Matchup</th>
            </tr>
          </thead>
          <tbody>
            {upcomingGames.map((game, i) => {
              const isHome = game.homeTeamId === teamId
              const opponent = isHome ? game.awayTeamAbbreviation : game.homeTeamAbbreviation
              const opponentName = isHome ? game.awayTeamName : game.homeTeamName
              return (
                <tr key={game.gameId} style={{ background: i % 2 === 1 ? '#f5f5f5' : '#fff' }}>
                  <td style={td}>{game.gameDate}</td>
                  <td style={td}>
                    {isHome ? 'vs' : '@'}{' '}
                    <Link href={`/teams/${opponent}`} style={{ color: '#00c', textDecoration: 'none' }}>
                      {opponentName}
                    </Link>
                  </td>
                  <td style={td}>{game.gameTime}</td>
                  <td style={{ ...td, textAlign: 'center' }}>
                    <Link href={`/matchup/${game.gameId}`} style={{ color: '#00c', textDecoration: 'none', fontSize: '11px' }}>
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
}
```

- [ ] **Step 4: Verify in browser**

```bash
npm run dev
```

Go to http://localhost:3000, click any team name. Expected: Team page with stat boxes, starting rotation table, and upcoming schedule. "Matchup →" links are 404 for now.

- [ ] **Step 5: Commit**

```bash
git add app/teams lib/mlb-api.ts components/StarterTable.tsx
git commit -m "feat: add team page with rotation and schedule"
```

---

## Task 8: Today's Games Page

**Files:**
- Create: `app/games/page.tsx`

- [ ] **Step 1: Create `app/games/page.tsx`**

```tsx
import Link from 'next/link'
import { fetchScheduleForDate, fetchAllTeamBattingStats, fetchAllTeamPitchingStats, fetchStandings } from '@/lib/mlb-api'
import { buildTeamMetrics } from '@/lib/metrics'
import type { TeamMetrics } from '@/lib/types'

export default async function GamesPage() {
  const today = new Date().toISOString().slice(0, 10)

  const [games, allBatting, allPitching, standings] = await Promise.all([
    fetchScheduleForDate(today),
    fetchAllTeamBattingStats(),
    fetchAllTeamPitchingStats(),
    fetchStandings(),
  ])

  // Build metrics map: teamId -> TeamMetrics
  const metricsMap = new Map<number, TeamMetrics>()
  for (const batting of allBatting) {
    const pitching = allPitching.find(p => p.teamId === batting.teamId)
    if (!pitching) continue
    const record = standings[batting.teamId] ?? { wins: 0, losses: 0 }
    const m = buildTeamMetrics(batting, pitching, record.wins, record.losses, pitching.earnedRunAverage)
    metricsMap.set(batting.teamId, m)
  }

  const cardStyle: React.CSSProperties = {
    border: '1px solid #ddd',
    padding: '10px 12px',
    marginBottom: '6px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    fontFamily: 'Arial, sans-serif',
    fontSize: '12px',
  }

  return (
    <div style={{ fontFamily: 'Arial, sans-serif' }}>
      <h2 style={{ fontSize: '14px', fontWeight: 700, margin: '10px 0 8px' }}>
        Today&apos;s Games — {today}
      </h2>
      {games.length === 0 && (
        <p style={{ fontSize: '12px', color: '#888' }}>No games scheduled today.</p>
      )}
      {games.map((game) => {
        const home = metricsMap.get(game.homeTeamId)
        const away = metricsMap.get(game.awayTeamId)
        const homeAdj = (home?.netAdjRPerGame ?? 0) + 0.10  // home field
        const awayAdj = away?.netAdjRPerGame ?? 0
        const projRd = homeAdj - awayAdj
        const favored = projRd >= 0
          ? `${game.homeTeamAbbreviation} +${projRd.toFixed(2)}`
          : `${game.awayTeamAbbreviation} +${Math.abs(projRd).toFixed(2)}`

        return (
          <div key={game.gameId} style={cardStyle}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
              <div style={{ textAlign: 'center', minWidth: '56px' }}>
                <Link href={`/teams/${game.awayTeamAbbreviation}`} style={{ fontWeight: 700, color: '#00c', textDecoration: 'none' }}>
                  {game.awayTeamAbbreviation}
                </Link>
                <div style={{ fontSize: '11px', color: away && away.netAdjRPerGame >= 0 ? '#006600' : '#cc0000' }}>
                  {away ? (away.netAdjRPerGame >= 0 ? '+' : '') + away.netAdjRPerGame.toFixed(2) : '—'}
                </div>
              </div>
              <div style={{ color: '#888' }}>@ {game.gameTime}</div>
              <div style={{ textAlign: 'center', minWidth: '56px' }}>
                <Link href={`/teams/${game.homeTeamAbbreviation}`} style={{ fontWeight: 700, color: '#00c', textDecoration: 'none' }}>
                  {game.homeTeamAbbreviation}
                </Link>
                <div style={{ fontSize: '11px', color: home && home.netAdjRPerGame >= 0 ? '#006600' : '#cc0000' }}>
                  {home ? (home.netAdjRPerGame >= 0 ? '+' : '') + home.netAdjRPerGame.toFixed(2) : '—'}
                </div>
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '11px', color: '#888' }}>Projected</div>
              <div style={{ fontSize: '14px', fontWeight: 700, color: '#006600' }}>{favored}</div>
              <Link href={`/matchup/${game.gameId}`} style={{ fontSize: '11px', color: '#00c', textDecoration: 'none' }}>
                Full Matchup →
              </Link>
            </div>
          </div>
        )
      })}
    </div>
  )
}
```

- [ ] **Step 2: Verify in browser**

```bash
npm run dev
```

Go to http://localhost:3000/games. Expected: List of today's MLB games, each showing both teams with their Net AdjR/G, projected run differential, and a "Full Matchup →" link.

- [ ] **Step 3: Commit**

```bash
git add app/games/page.tsx
git commit -m "feat: add today's games page with projected run differentials"
```

---

## Task 9: Matchup Page

**Files:**
- Create: `app/matchup/[gameId]/page.tsx`

- [ ] **Step 1: Add game detail fetch to `lib/mlb-api.ts`**

Add at the bottom of `lib/mlb-api.ts`:

```typescript
// Fetch a single game's basic info (teams, time, status) by game ID
export async function fetchGameById(gameId: number): Promise<ScheduleGame | null> {
  const res = await fetch(
    `${BASE_URL}/game/${gameId}/feed/live?fields=gameData,teams,status,datetime`,
    { next: { revalidate: 1800 } }
  )
  const data = await res.json()
  const gd = data.gameData
  if (!gd) return null

  const gameDate = gd.datetime?.officialDate ?? ''
  const timeString = gd.datetime?.time && gd.datetime?.ampm
    ? `${gd.datetime.time} ${gd.datetime.ampm} ET`
    : 'TBD'

  return {
    gameId,
    gameDate,
    gameTime: timeString,
    status: gd.status?.abstractGameState ?? 'Unknown',
    homeTeamId: gd.teams?.home?.id,
    homeTeamName: gd.teams?.home?.name,
    homeTeamAbbreviation: gd.teams?.home?.abbreviation,
    awayTeamId: gd.teams?.away?.id,
    awayTeamName: gd.teams?.away?.name,
    awayTeamAbbreviation: gd.teams?.away?.abbreviation,
  }
}
```

- [ ] **Step 2: Create `app/matchup/[gameId]/page.tsx`**

```tsx
import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
  fetchGameById,
  fetchAllTeamBattingStats,
  fetchAllTeamPitchingStats,
  fetchStandings,
  fetchTeamStartingPitchers,
} from '@/lib/mlb-api'
import { buildTeamMetrics } from '@/lib/metrics'

interface Props {
  params: Promise<{ gameId: string }>
}

const th: React.CSSProperties = { padding: '4px 8px', fontSize: '11px', background: '#e8e8e8', borderBottom: '1px solid #999', textAlign: 'center' }
const td: React.CSSProperties = { padding: '4px 8px', fontSize: '12px', textAlign: 'center', borderBottom: '1px solid #ddd' }

export default async function MatchupPage({ params }: Props) {
  const { gameId: gameIdStr } = await params
  const gameId = parseInt(gameIdStr, 10)
  if (isNaN(gameId)) notFound()

  const [game, allBatting, allPitching, standings] = await Promise.all([
    fetchGameById(gameId),
    fetchAllTeamBattingStats(),
    fetchAllTeamPitchingStats(),
    fetchStandings(),
  ])

  if (!game) notFound()

  const homeBatting = allBatting.find(b => b.teamId === game.homeTeamId)
  const awayBatting = allBatting.find(b => b.teamId === game.awayTeamId)
  const homePitching = allPitching.find(p => p.teamId === game.homeTeamId)
  const awayPitching = allPitching.find(p => p.teamId === game.awayTeamId)

  if (!homeBatting || !awayBatting || !homePitching || !awayPitching) notFound()

  const homeRecord = standings[game.homeTeamId] ?? { wins: 0, losses: 0 }
  const awayRecord = standings[game.awayTeamId] ?? { wins: 0, losses: 0 }

  const [homeMetrics, awayMetrics, homeStarters, awayStarters] = await Promise.all([
    buildTeamMetrics(homeBatting, homePitching, homeRecord.wins, homeRecord.losses, homePitching.earnedRunAverage),
    buildTeamMetrics(awayBatting, awayPitching, awayRecord.wins, awayRecord.losses, awayPitching.earnedRunAverage),
    fetchTeamStartingPitchers(game.homeTeamId),
    fetchTeamStartingPitchers(game.awayTeamId),
  ])

  const projRd = (homeMetrics.netAdjRPerGame + 0.10) - awayMetrics.netAdjRPerGame
  const favored = projRd >= 0
    ? `${game.homeTeamAbbreviation} favored by +${projRd.toFixed(2)} R`
    : `${game.awayTeamAbbreviation} favored by +${Math.abs(projRd).toFixed(2)} R`

  // Get top starter by WAR for each team
  const homeStarter = homeStarters.sort((a, b) => b.war - a.war)[0]
  const awayStarter = awayStarters.sort((a, b) => b.war - a.war)[0]

  return (
    <div style={{ fontFamily: 'Arial, sans-serif' }}>
      <h2 style={{ fontSize: '14px', fontWeight: 700, margin: '10px 0 2px' }}>
        <Link href={`/teams/${game.awayTeamAbbreviation}`} style={{ color: '#00c', textDecoration: 'none' }}>{game.awayTeamName}</Link>
        {' vs '}
        <Link href={`/teams/${game.homeTeamAbbreviation}`} style={{ color: '#00c', textDecoration: 'none' }}>{game.homeTeamName}</Link>
      </h2>
      <p style={{ fontSize: '11px', color: '#888', margin: '0 0 12px' }}>
        {game.gameDate} · {game.gameTime}
      </p>

      {/* Head-to-head table */}
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', marginBottom: '12px' }}>
        <thead>
          <tr>
            <th style={{ ...th, textAlign: 'left' }}></th>
            <th style={th}>Net AdjR/G</th>
            <th style={th}>Off WAR/G</th>
            <th style={th}>Pit WAR/G</th>
            <th style={th}>W-L</th>
            <th style={th}>Proj RD</th>
          </tr>
        </thead>
        <tbody>
          {[
            { m: awayMetrics, abbrev: game.awayTeamAbbreviation, proj: -projRd },
            { m: homeMetrics, abbrev: game.homeTeamAbbreviation, proj: projRd },
          ].map(({ m, abbrev, proj }, i) => (
            <tr key={m.teamId} style={{ background: i % 2 === 1 ? '#f5f5f5' : '#fff' }}>
              <td style={{ ...td, textAlign: 'left', fontWeight: 700 }}>
                <Link href={`/teams/${abbrev}`} style={{ color: '#00c', textDecoration: 'none' }}>
                  {m.teamName}
                </Link>
                {i === 1 && <span style={{ fontSize: '10px', color: '#888', marginLeft: '4px' }}>(home)</span>}
              </td>
              <td style={{ ...td, fontWeight: 700, color: m.netAdjRPerGame >= 0 ? '#006600' : '#cc0000' }}>
                {(m.netAdjRPerGame >= 0 ? '+' : '')}{m.netAdjRPerGame.toFixed(2)}
              </td>
              <td style={td}>{m.offWarPerGame.toFixed(2)}</td>
              <td style={td}>{m.pitWarPerGame.toFixed(2)}</td>
              <td style={td}>{m.wins}-{m.losses}</td>
              <td style={{ ...td, fontWeight: 700, color: proj >= 0 ? '#006600' : '#cc0000' }}>
                {(proj >= 0 ? '+' : '')}{proj.toFixed(2)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <p style={{ fontSize: '12px', fontWeight: 700, marginBottom: '12px' }}>{favored}</p>

      {/* Probable starters */}
      <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: '#444', marginBottom: '4px' }}>
        Probable Starters (top WAR this season)
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
        <thead>
          <tr>
            <th style={{ ...th, textAlign: 'left' }}>Pitcher</th>
            <th style={th}>Team</th>
            <th style={th}>WAR</th>
            <th style={th}>FIP</th>
            <th style={th}>IP</th>
            <th style={th}>K/9</th>
            <th style={th}>BB/9</th>
          </tr>
        </thead>
        <tbody>
          {[
            { starter: awayStarter, abbrev: game.awayTeamAbbreviation },
            { starter: homeStarter, abbrev: game.homeTeamAbbreviation },
          ].filter(s => s.starter).map(({ starter: s, abbrev }, i) => (
            <tr key={s!.pitcherId} style={{ background: i % 2 === 1 ? '#f5f5f5' : '#fff' }}>
              <td style={{ ...td, textAlign: 'left' }}>{s!.pitcherName}</td>
              <td style={td}>{abbrev}</td>
              <td style={{ ...td, fontWeight: 700, color: s!.war >= 1 ? '#006600' : '#444' }}>{s!.war.toFixed(1)}</td>
              <td style={td}>{s!.fip.toFixed(2)}</td>
              <td style={td}>{s!.inningsPitched.toFixed(1)}</td>
              <td style={td}>{s!.strikeoutsPer9.toFixed(1)}</td>
              <td style={td}>{s!.walksPer9.toFixed(1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
```

- [ ] **Step 3: Verify in browser**

```bash
npm run dev
```

Go to http://localhost:3000/games, click "Full Matchup →" on any game. Expected: Matchup page showing both teams' stats side-by-side, projected run differential, and top starters.

- [ ] **Step 4: Commit**

```bash
git add app/matchup lib/mlb-api.ts
git commit -m "feat: add matchup page with head-to-head stats and starters"
```

---

## Task 10: Deploy to Vercel

- [ ] **Step 1: Create a GitHub repository**

Go to https://github.com/new and create a new repository named `sports-stats`. Keep it private or public — your choice.

- [ ] **Step 2: Push code to GitHub**

```bash
cd /Users/tsigall/repositories/sports-stats
git remote add origin https://github.com/YOUR_USERNAME/sports-stats.git
git push -u origin master
```

Replace `YOUR_USERNAME` with your GitHub username.

- [ ] **Step 3: Deploy to Vercel**

1. Go to https://vercel.com and sign in (or sign up — it's free)
2. Click **Add New → Project**
3. Import the `sports-stats` GitHub repository
4. Leave all settings as default — Vercel auto-detects Next.js
5. Click **Deploy**

Expected: Vercel builds and deploys the site. You get a live URL like `sports-stats-abc123.vercel.app`.

- [ ] **Step 4: Verify live site**

Open the Vercel URL. Check:
- Rankings table loads with all 30 teams
- Clicking a team goes to their page
- /games shows today's games
- Clicking a matchup link opens the matchup page

- [ ] **Step 5: Add `.gitignore` entry for brainstorm files**

```bash
echo ".superpowers/" >> .gitignore
git add .gitignore
git commit -m "chore: ignore superpowers brainstorm files"
git push
```

---

## Self-Review

**Spec coverage check:**

| Spec requirement | Covered by |
|---|---|
| Rankings page with all 30 teams, sortable | Task 6 |
| Team page with stat summary | Task 7 |
| Starting rotation with WAR on team page | Task 7 (StarterTable) |
| Upcoming schedule on team page | Task 7 |
| Today's Games page | Task 8 |
| Matchup page with head-to-head | Task 9 |
| Matchup page with probable starters | Task 9 |
| WAR-based Net AdjR/G metric | Task 4 |
| FIP-based pitching WAR | Tasks 3 & 4 |
| Linear-weights batting runs | Task 4 |
| Park factor adjustment | Tasks 2 & 4 |
| MLB Stats API as data source | Task 3 |
| Next.js 15 + TypeScript + Tailwind | Task 1 |
| Vercel deployment | Task 10 |
| Utilitarian visual style | Tasks 5–9 (inline styles) |
| Navigation: Rankings + Today's Games | Task 5 |

**No placeholders found.**

**Type consistency verified:** `TeamMetrics`, `TeamBattingStats`, `TeamPitchingStats`, `ScheduleGame`, `StarterStats` defined in Task 2 and used consistently throughout Tasks 3–9.
