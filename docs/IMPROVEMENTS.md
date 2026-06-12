# Improvements Backlog

Single source of truth for all pending work on this project. When an item ships, move it to `docs/DONE.md`. When starting on something, reference this file to pick the next task.

Each item includes: **Priority** (High/Medium/Low) · **Lift** (effort) · **Impact** (user value).

---

## Metrics & Algorithm

- **Park factors stale (values only — weighting fixed)**: The half-game weighting fix shipped (effective PF = `(1 + rawPF)/2`), but the raw values in `constants.ts` are still 2024 FanGraphs figures while the site runs the 2026 season. Refresh to current-season values (and do so each April). **Priority: High · Lift: Low · Impact: High** *(2026-05-29)*

- **Season year hardcoded**: `'2026'` is hardcoded in `mlb-api.ts` and "2026 MLB Rankings" is hardcoded in `app/page.tsx`. Will silently break at the next season boundary. Should derive from current date. **Priority: Medium · Lift: Low · Impact: Medium** *(2026-05-29)*

- **Matchup prediction formula seems miscalibrated**: The single-game projection on the matchup page (`projRd = homeCurrentState + HOME_FIELD_ADVANTAGE_RUNS_PER_GAME − awayCurrentState`, run through a win-probability logistic) produces margins that feel off — e.g. a clearly stronger team shown as "favored by 0.24 runs." Audit the home-field constant, the recent-form blend weight, and the logistic slope `k` against actual game outcomes. **Priority: Medium · Lift: High · Impact: High** *(2026-05-30)*

---

## Reliability & Code Health

- **No API error handling on any page**: Every page uses `Promise.all()` with no try/catch. If any one API call fails, the entire page crashes to the error boundary. Should handle partial failures gracefully — show what loaded, surface a soft error for what didn't. **Priority: High · Lift: Medium · Impact: High** *(2026-05-29)*

- **Matchup page 30-second timeout**: `export const maxDuration = 30` on the matchup page is a workaround for slow API calls, not a fix. The 2026-06-11 redesign streamed the Groq narrative behind Suspense and cut hitting-splits fetches 30→2; measure whether the remaining calls still need the 30s ceiling before lowering it. **Priority: Medium · Lift: Medium · Impact: Medium** *(2026-05-29, updated 2026-06-11)*

- **Code duplication — shared utilities missing**: `fmtRate()` formatter is copy-pasted into 4+ components. Color helpers (`qColor`, `hiColor`, `loColor`) are duplicated across `BatterTable`, `StarterTable`, and `LeaderboardTabs`. Date utilities (DAYS/MONTHS arrays) are redefined in multiple files. Should live in `lib/formatters.ts`. (`TEAM_COLORS` extracted to `lib/teamConstants.ts` 2026-06-11.) **Priority: Low · Lift: Medium · Impact: Medium** *(2026-05-29)*

- **Magic numbers scattered across codebase**: Thresholds like star player rank (20), notable win/loss streak (3/4 games), leaderboard display limit (50), quality gap threshold (15), Pythagorean exponent (1.83) are hardcoded inline throughout components with no explanation. Should all be named constants in `lib/constants.ts`. **Priority: Low · Lift: Medium · Impact: Medium** *(2026-05-29)*

---

## UX & Design

- **Loading states — remaining pages**: Games and matchup now have skeleton loading screens (2026-06-11); rankings, team, divisions, and leaderboard `loading.tsx` files still show plain text. The `.skeleton` CSS in `globals.css` is ready to reuse. **Priority: Low · Lift: Low · Impact: Medium** *(2026-05-29, narrowed 2026-06-11)*

- **Leaderboard tab not persisted on refresh**: Leaderboard tab (batters vs. pitchers) resets on page refresh. Games sort persistence shipped 2026-06-11 (`gamesSort` in localStorage) — follow the same pattern. **Priority: Low · Lift: Low · Impact: Low** *(2026-05-29, narrowed 2026-06-11)*

- **Hardcoded hex colors in components**: `LineupGrid.tsx` hardcodes `#4a7fb5` and `#c8432d` for handedness borders (plus the matching `.legend-swatch-l/-s` rules in `globals.css`). `ThemeToggle.tsx` hardcodes `rgba(255,255,255,0.12)` for the slider. Violates the design system rule: always use CSS custom properties, never hardcode hex. (LinescoreTable `#ccc` and division nav-pill `#fff` fixed 2026-06-11.) **Priority: Low · Lift: Low · Impact: Low** *(2026-05-29)*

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
