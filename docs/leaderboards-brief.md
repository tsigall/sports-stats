# Design Brief — Leaderboards Page

## What We're Building

A `/leaderboards` page with two tabs (Batters / Pitchers) showing the top 50 MLB players for the active sort stat. Accessible from a new nav entry. No player profile pages in this phase.

---

## Core Behavior

### Sort-Dependent Pool
The "top 50" is always the top 50 for whichever column is currently sorted. Clicking a column header re-ranks the full qualified pool by that stat and shows the top 50. This prevents the misleading case where sorting by OPS on a WAR-selected pool gives you "OPS rank among WAR's top 50" instead of the actual OPS leaders.

Default sort: **WAR** (descending) for both tabs.

### Qualification Thresholds
- Batters: **100+ PA**
- Pitchers: **20+ IP**

All active roster players meeting the threshold are eligible. Data is already fetched per-team — no extra API calls needed.

### Data Source
Reuse existing `fetchTeamBatters()` and `fetchTeamPitchers()` calls across all 30 teams. Aggregate, filter by threshold, sort, take top 50.

---

## Columns

### Batters tab
| Column | Stat | Notes |
|--------|------|-------|
| Player | Name + Team abbrev | Team in muted secondary color |
| WAR | oWAR | Default sort |
| PA | Plate appearances | |
| AVG | Batting average | 3 decimal places |
| OPS | On-base + slugging | 3 decimal places |
| wOBA | Weighted on-base avg | 3 decimal places |
| HR | Home runs | Integer |

### Pitchers tab
| Column | Stat | Notes |
|--------|------|-------|
| Player | Name + Team abbrev | Team in muted secondary color |
| WAR | Pitching WAR | Default sort |
| IP | Innings pitched | 1 decimal place |
| ERA | Earned run average | 2 decimal places |
| FIP | Fielding indep. pitching | 2 decimal places |
| K/9 | Strikeouts per 9 | 1 decimal place |
| BB/9 | Walks per 9 | 1 decimal place |

---

## Design & Layout

- Follows the existing data-forward, editorial aesthetic (DESIGN.md)
- Page heading: "Leaderboards" in serif, same treatment as other pages
- Tabs styled like existing section-switcher patterns — sans, uppercase, small, accent underline on active
- Table component reuses existing BatterTable / StarterTable patterns — alternating rows, monospace numbers, sortable headers with accent indicator
- Rank number (1–50) shown as a leading column — muted, small
- Team abbreviation shown inline in the player name cell (secondary color, slightly smaller)
- Coloring: apply same top/bottom quartile green/red logic as team pages where league rank data is available
- No pagination — show all 50 rows

---

## Navigation

Add "Leaderboards" as a 4th nav item in NavBar.tsx. Order: Rankings · Today's Games · Divisions · **Leaderboards**

---

## Out of Scope (This Phase)

- Player profile pages (`/players/[id]`)
- Filtering by team, position, or batter/pitcher hand
- More than 50 rows
- Search/filter by player name

---

## Future Backlog Items (to log)

1. Filter by team
2. Filter by position
3. Filter by batter hand (L/R/S)
4. Search/filter by player name

---

## Success Criteria

- Page loads under 3s (data already cached per-team at 3600s revalidation)
- Sorting any column shows the correct top 50 for that stat
- Works in dark mode
- Mobile-readable (horizontal scroll on table if needed)
