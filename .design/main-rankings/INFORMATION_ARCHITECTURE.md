# Information Architecture: Main Rankings Page

## Site Map (existing + changes)

- **Rankings** `/` ← this brief
  - → Team detail `/teams/[abbrev]` (via team name link or division card)
  - → Matchup page `/matchup/[gameId]` (via tonight's games banner)
- Games `/games?date=[YYYY-MM-DD]`
  - → Matchup `/matchup/[gameId]`
- Divisions `/divisions`
  - Division detail `/divisions/[division]`
- Teams `/teams/[abbrev]`

No new routes are added by this brief. All new UI elements link to existing destinations.

---

## Navigation Model

- **Primary nav** (existing, unchanged): Rankings · Games · Divisions — sticky top bar, 46px height
- **Secondary nav**: None on the main page — the table's sort buttons serve as in-page navigation
- **Utility nav**: Theme toggle (dark/light) — top right of nav bar
- **Mobile nav**: Full nav items remain visible at mobile widths; brand text shrinks. No hamburger menu.

---

## Content Hierarchy: Main Rankings Page `/`

1. **Tonight's games banner** — answers "what's on tonight" before anything else; the hook that connects the ranking to today. Slim strip, 3 rows max, links out.
2. **Hero strip** (title + metric explainer + division leader cards) — establishes what this page is and what the number means. Division cards give immediate division-level context.
3. **Rankings table** — the primary content. 30 teams, sortable, full-season metrics.
   - Sticky columns: rank (#) + team name
   - Record group: W · L · W%
   - Projected group: Proj W · Playoff
   - Advanced group: Net AdjR · Off WAR · Pit WAR · RD/G · Luck

**Priority rationale**: Tonight's banner is first because it creates urgency and connects to the day. Hero is second because it frames what you're about to read. Table is third and dominant — it's the page's main payload.

---

## User Flows

### "Who are the best teams right now?"
1. User lands on `/`
2. Sees tonight's banner → optional: clicks through to a matchup
3. Reads hero strip → understands Net AdjR from the explainer
4. Scans table sorted by Net AdjR (default) → identifies top 5 teams
5. Optional: clicks a team name → `/teams/[abbrev]`

### "Who is projected to make the playoffs?"
1. User lands on `/`
2. Scans Playoff column → sees D1/WC2/Out badges
3. Optional: sorts by Proj W to see projected win totals in order
4. Optional: clicks through to team page for context

### "Is there a good game on tonight?"
1. User lands on `/`
2. Sees tonight's banner with ranked teams and game times
3. Clicks game row → `/matchup/[gameId]`

---

## Naming Conventions

| Concept | Label in UI | Notes |
|---|---|---|
| Main composite metric | Net AdjR | Keep — established in codebase and user-facing |
| Pythagorean projected wins | Proj W | Short, fits narrow column, clear meaning |
| Playoff projection label | D1 / D2 / D3 / WC1 / WC2 / WC3 / Out | No spaces, uppercase, 2–3 chars max |
| Tonight's section header | Top Games Tonight | Plain English, no jargon |
| Division leader cards | (no label on cards themselves) | Section gets label: "Division Leaders" |
| Team rank in banner | #5 NYY | Hash + rank number + abbreviation, no extra words |

---

## Component Reuse Map

| Component | Used on | Notes |
|---|---|---|
| `NavBar` | All pages | Unchanged |
| `hero-strip` | Rankings, Team pages | Modify on Rankings only |
| `data-table` | Rankings, Team, Divisions, Matchup | No changes to shared class |
| `SortableTable` | Rankings only | Add Proj W + Playoff columns + Luck rank badge |
| Tonight's banner | Rankings only | New component, not shared |
| Division leader cards | Rankings only | Modify sort logic |

---

## Content Growth Plan

- **Teams**: Fixed at 30 MLB teams. No growth.
- **Columns**: Proj W and Playoff are the last additions planned for this brief. Future additions (e.g. streaks, SOS) would append to the right of the existing column groups.
- **Tonight's banner**: Dynamic — shows 0–3 games based on schedule. Hides entirely on days with no games. No pagination needed (top 3 only).
- **Playoff projection**: Recomputed on each page load from live standings. No persistence needed.

---

## URL Strategy

- **Main page**: `/` — no query params; sort state is client-side only (not persisted in URL)
- **Games**: `/games?date=YYYY-MM-DD` — date is the only query param
- **Teams**: `/teams/[abbrev]` — abbreviation is the dynamic segment (e.g. `NYY`, `LAD`)
- **Matchup**: `/matchup/[gameId]` — MLB game ID is the dynamic segment
- **No new URL patterns introduced by this brief**
