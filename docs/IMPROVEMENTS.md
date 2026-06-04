# Improvements Backlog

Single source of truth for all pending work on this project. When an item ships, move it to `docs/DONE.md`. When starting on something, reference this file to pick the next task.

Each item includes: **Priority** (High/Medium/Low) · **Lift** (effort) · **Impact** (user value).

---

## Metrics & Algorithm

- **Injury adjustment to current-state metric (Phase 3 of metric redesign)**: The games/matchup current-state metric now blends recent form, but does not yet account for injuries. Subtract IL players' established per-game run value (`seasonWAR ÷ teamGamesPlayed × runsPerWin`) from a team's current-state run margin. Requires pulling IL status from the MLB API. See `docs/decisions/2026-05-29-ranking-metric-redesign.md` for the full design. **Priority: High · Lift: High · Impact: High** *(2026-05-21)*

- **Park factors stale (values only — weighting fixed)**: The half-game weighting fix shipped (effective PF = `(1 + rawPF)/2`), but the raw values in `constants.ts` are still 2024 FanGraphs figures while the site runs the 2026 season. Refresh to current-season values (and do so each April). **Priority: High · Lift: Low · Impact: High** *(2026-05-29)*

- **Season year hardcoded**: `'2026'` is hardcoded in `mlb-api.ts` and "2026 MLB Rankings" is hardcoded in `app/page.tsx`. Will silently break at the next season boundary. Should derive from current date. **Priority: Medium · Lift: Low · Impact: Medium** *(2026-05-29)*

- **"Playoff Picture" view (extends the season projection)**: The projected W–L column on the rankings is backed by `simulateSeason()`, a Monte Carlo over every remaining game — which already produces a full distribution of outcomes, not just the mean. Build a dedicated view that surfaces that distribution: projected final standings by division + wild-card race, and playoff odds (% to win division / make playoffs / earn a bye) computed by tallying seedings across the simulated seasons. Editorial framing per the KenPom-for-baseball philosophy. **Priority: Medium · Lift: Medium · Impact: High** *(2026-06-04)*

- **Matchup prediction formula seems miscalibrated**: The single-game projection on the matchup page (`projRd = homeCurrentState + HOME_FIELD_ADVANTAGE_RUNS_PER_GAME − awayCurrentState`, run through a win-probability logistic) produces margins that feel off — e.g. a clearly stronger team shown as "favored by 0.24 runs." Audit the home-field constant, the recent-form blend weight, and the logistic slope `k` against actual game outcomes. **Priority: Medium · Lift: High · Impact: High** *(2026-05-30)*

---

## Reliability & Code Health

- **No API error handling on any page**: Every page uses `Promise.all()` with no try/catch. If any one API call fails, the entire page crashes to the error boundary. Should handle partial failures gracefully — show what loaded, surface a soft error for what didn't. **Priority: High · Lift: Medium · Impact: High** *(2026-05-29)*

- **Matchup page 30-second timeout**: `export const maxDuration = 30` on the matchup page is a workaround for slow API calls, not a fix. Page likely takes 10+ seconds regularly. Should audit which of the ~11 parallel calls is slow and optimize (cache, reduce, or parallelize differently). **Priority: Medium · Lift: Medium · Impact: Medium** *(2026-05-29)*

- **Timezone inconsistency across pages**: Some pages use `new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' })`, others use `new Date().toISOString()`. For a baseball site where game dates matter, a mismatch can show wrong games near midnight. Should be one shared utility function. **Priority: Medium · Lift: Low · Impact: Medium** *(2026-05-29)*

- **Code duplication — shared utilities missing**: `TEAM_COLORS` map appears verbatim in `LeaderboardTabs.tsx` and `SortableTable.tsx`. `fmtRate()` formatter is copy-pasted into 4+ components. Color helpers (`qColor`, `hiColor`, `loColor`) are duplicated across `BatterTable`, `StarterTable`, and `LeaderboardTabs`. Date utilities (DAYS/MONTHS arrays) are redefined in multiple files. Should live in `lib/formatters.ts` and `lib/teamConstants.ts`. **Priority: Low · Lift: Medium · Impact: Medium** *(2026-05-29)*

- **Magic numbers scattered across codebase**: Thresholds like star player rank (20), notable win/loss streak (3/4 games), leaderboard display limit (50), quality gap threshold (15), Pythagorean exponent (1.83) are hardcoded inline throughout components with no explanation. Should all be named constants in `lib/constants.ts`. **Priority: Low · Lift: Medium · Impact: Medium** *(2026-05-29)*

- **Groq narrative cache too long for live games**: AI preview is cached for 24 hours (`revalidate: 86400`). For a game that starts at 7pm, the narrative is stale by the middle innings. Should drop to a shorter window on game day. **Priority: Low · Lift: Low · Impact: Medium** *(2026-05-29)*

---

## UX & Design

- **Matchup page layout refresh**: The matchup page layout needs rework — visual hierarchy, spacing, and section ordering all feel off. Do a full design pass on how the head-to-head metrics, lineups, starters, and "What to Watch" are arranged. **Priority: High · Lift: Medium · Impact: Medium** *(2026-05-30)*

- **Loading states — no skeleton screens**: All `loading.tsx` files show plain text only. During the 3–5 second data fetch, users see essentially a blank screen. Skeleton screens or placeholder rows would significantly improve perceived performance. **Priority: Medium · Lift: Medium · Impact: Medium** *(2026-05-29)*

- **"What to Watch" blank before game day**: For upcoming games, the "What to Watch" section renders empty with no explanation. Should show a placeholder (e.g. "Preview available on game day") or a rule-based preview using season stats. **Priority: Low · Lift: Low · Impact: Medium** *(2026-05-29)*

- **AI narrative has no disclosure**: No indication anywhere that "What to Watch" narratives are AI-generated. Should add a small label for transparency. **Priority: Medium · Lift: Low · Impact: Low** *(2026-05-29)*

- **"Quality" score unexplained in games table**: The quality column is never defined for users. Should add a tooltip or footnote similar to how Net AdjR is explained in the footer. **Priority: Low · Lift: Low · Impact: Low** *(2026-05-29)*

- **Sort/tab state not persisted on refresh**: Games table sort order and leaderboard tab (batters vs. pitchers) both reset on page refresh. Should persist to localStorage like the theme toggle does. **Priority: Low · Lift: Low · Impact: Low** *(2026-05-29)*

- **Hardcoded hex colors in components**: `LineupGrid.tsx` hardcodes `#4a7fb5` and `#c8432d` for handedness borders. `ThemeToggle.tsx` hardcodes `rgba(255,255,255,0.12)` for the slider. Violates the design system rule: always use CSS custom properties, never hardcode hex. **Priority: Low · Lift: Low · Impact: Low** *(2026-05-29)*

- **Division standings — tighter stat + rank layout**: Rank badge and stat value sit in separate cells that feel visually disconnected. Should combine into a single cell so rank reads as context for the number rather than a standalone column. **Priority: Low · Lift: Low · Impact: Low** *(2026-05-06)*

- **Dark/light mode toggle hidden by leaderboard nav items on mobile**: New leaderboard links pushed the toggle out of view on small screens. **Priority: Medium · Lift: Low · Impact: Medium** *(logged earlier)*

---

## Leaderboards

- **Search/filter by player name**: "Where does X rank?" use case. Simple text input filtering the visible rows. **Priority: Medium · Lift: Low · Impact: Medium** *(2026-05-15)*
- **Filter by team**: Show only players from a selected team. **Priority: Low · Lift: Low · Impact: Low** *(2026-05-15)*
- **Filter by position**: Filter batter leaderboard by fielding position. **Priority: Low · Lift: Low · Impact: Low** *(2026-05-15)*

---

## New Pages & Features

- **Individual player pages** (`/players/[id]`): Full player profile pages. Requires game logs and career stats not currently in the pipeline. Note: user will provide KenPom reference screenshots before building — ask for them when starting. **Priority: Medium · Lift: High · Impact: High** *(2026-05-06)*

- **Team pages — "Who Should I Watch?" player highlights**: Surface 2–3 key players at the top of each team page with a role label (e.g. "Ace", "Lineup anchor", "Hot bat"). Rank by oWAR / pitching WAR. This is the core value-prop of the site — connecting good teams to the players that make them good. **Priority: High · Lift: Medium · Impact: High** *(logged earlier)*

---

## AI / "What to Watch"

- **AI overview improvement**: Two levers: (1) better model, (2) better input data — the second likely has more impact. Useful context to add: recent batting/pitching trends vs. L/R splits, park factor effects, last-10 form for both teams, starter's last 3 outings, bullpen usage/fatigue. May require new stat calculations not currently in the pipeline. **Priority: Medium · Lift: High · Impact: High** *(2026-05-06)*

---

## Future Research

- **College baseball KenPom-style site**: A site tried to replicate KenPom for college baseball. Review their methods, evaluate whether worth implementing, extract any learnings. *(2026-04-22)*
