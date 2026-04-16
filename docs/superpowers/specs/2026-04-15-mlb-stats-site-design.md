# MLB Stats Site — Design Spec
**Date:** 2026-04-15

## Overview

A KenPom-style analytics website for MLB teams. The site surfaces advanced team ratings built on WAR-based adjusted run differential, giving users a clean, data-driven view of true team quality — stripping out luck and sequencing noise that distorts win-loss records.

The visual philosophy is utilitarian: white background, dense sortable tables, minimal decoration. Function over form, just like KenPom.

---

## Headline Metric: Net AdjR/G

**Net Adjusted Runs per Game = (Offensive WAR × 10) − (Pitching WAR × 10), per game, park + opponent adjusted**

### Offensive component
- Batting runs calculated from linear weights (wRAA methodology)
- Inputs: H, 1B, 2B, 3B, HR, BB, HBP, IBB, SF, PA — all available from MLB Stats API
- Linear weights recalculated each season from run environment (published annually, not proprietary)
- Park-adjusted and league-normalized
- Divided by games played → Off WAR/G

### Pitching component
- FIP-based WAR: `FIP = (13×HR + 3×(BB+HBP) − 2×K) / IP + FIP_constant`
- FIP constant derived from league ERA and FIP to normalize to run environment
- All inputs (HR, BB, HBP, K, IP) available directly from MLB Stats API
- Park-adjusted
- Divided by games played → Pit WAR/G

### Fielding
- Not included. Fielding runs require play-by-play positioning data not available in the MLB Stats API, and are the noisiest WAR component. Omitted intentionally.

### Final metric
`Net AdjR/G = Off WAR/G − Pit WAR/G`

A positive number means the team creates more adjusted runs than it allows. This is the primary ranking column on the homepage, analogous to KenPom's AdjEM.

---

## Data Source

**MLB Stats API** — free, official, no authentication required.

Key endpoints:
- Team season stats (batting, pitching) — used for all metric calculations
- Schedule — used for Today's Games and team schedule pages
- Probable pitchers — used for Matchup page starter display

Data is fetched server-side in Next.js and cached. Nightly refresh is sufficient for stats; schedule/probable pitchers should refresh more frequently (every few hours during season).

---

## Pages

### 1. Rankings (Homepage) — `/`
The main leaderboard. All 30 MLB teams ranked by Net AdjR/G descending.

**Columns:** Rank, Team Name (link), W-L, Net AdjR/G, Off WAR/G, Pit WAR/G, Actual RD/G

**Features:**
- Click any column header to re-sort
- Alternating row shading
- Net AdjR/G color-coded: green for positive, red for negative
- Small footnote explaining the metric
- Last-updated timestamp

### 2. Team Page — `/teams/[team-abbreviation]`
Accessed by clicking a team name in the rankings.

**Sections:**
1. **Stat summary** — Net AdjR/G (with league rank), Off WAR/G (with rank), Pit WAR/G (with rank), W-L record
2. **Starting Rotation** — table of team's starting pitchers with: Name, WAR, FIP, IP, K/9, BB/9
3. **Upcoming Schedule** — remaining games this season, each row showing: Date, Opponent (home/away), Game time, link to Matchup page

### 3. Today's Games — `/games`
A daily view of all MLB games. Defaults to today's date; user can navigate to other dates.

**Each game row shows:**
- Home team + Net AdjR/G
- Away team + Net AdjR/G
- Game time
- Projected run differential (home team Net AdjR/G − away team Net AdjR/G, adjusted for home field)
- Link to Matchup page

### 4. Matchup Page — `/matchup/[game-id]`
Reached from a team's upcoming schedule or from Today's Games. Not a top-level nav item.

**Sections:**
1. **Head-to-head table** — both teams side by side: Net AdjR/G, Off WAR/G, Pit WAR/G, W-L, Projected RD
2. **Probable Starters** — one row per team: Pitcher name, WAR, FIP, IP, K/9, BB/9

---

## Navigation Structure

```
/ (Rankings)
  └── /teams/[team]  (Team Page)
        └── /matchup/[game-id]  (Matchup Page)

/games  (Today's Games)
  └── /matchup/[game-id]  (Matchup Page)
```

Top nav: **MLB Stats** (logo/home) | Rankings | Today's Games

---

## Tech Stack

| Layer | Choice | Reason |
|---|---|---|
| Framework | Next.js 15 (App Router) | Handles frontend + server-side data fetching in one codebase |
| Language | TypeScript | Type safety for stat calculations |
| Styling | Tailwind CSS | Utility-first, easy to keep minimal |
| Hosting | Vercel | Built for Next.js, free tier sufficient, one-click deploy |
| Data | MLB Stats API | Free, official, no key required |

---

## Visual Design Principles

- White background, light gray alternating rows (`#f5f5f5`)
- System font stack (Arial/sans-serif) — plain, functional
- Hyperlink-style team names (blue underline on hover)
- Minimal nav bar — text only, no icons
- Column headers in small uppercase, light gray background
- Green (`#006600`) for positive metrics, red (`#cc0000`) for negative
- Small footer footnote on each page explaining metrics
- No modals, no animations, no charts at launch — data tables only
- Mobile: horizontally scrollable tables, same content

---

## Out of Scope (this version)

- Player stats pages (except starting pitcher display on team page)
- Historical season archives
- Expected vs. actual standings view
- Other sports/leagues (designed to be added later as separate sites)
- User accounts or saved preferences
- Betting odds integration
