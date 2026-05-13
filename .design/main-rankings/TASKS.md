# Build Tasks: Main Rankings Page

Generated from: `.design/main-rankings/DESIGN_BRIEF.md`  
Date: 2026-05-13

---

## Foundation

- [ ] **Playoff badge CSS classes**: Add `.playoff-badge`, `.playoff-badge-div`, `.playoff-badge-wc`, `.playoff-badge-out` to `globals.css`. Each is a small pill using the new `--color-badge-*` tokens — ~10px sans, uppercase, tight letter-spacing, 2px border-radius, `2px 5px` padding. _Modifies: `globals.css`. Uses: new `--color-badge-*` tokens already added._

---

## Core UI

- [ ] **Luck rank badge in `SortableTable`**: Add a paired rank-badge cell next to the Luck column, matching the pattern already used for Net AdjR / Off WAR / Pit WAR. Luck ranks are already computed in the `ranks` map — this is display-only. _Modifies: `SortableTable.tsx`. Reuses: existing `rank-badge` / `td-metric-value` pattern._

- [ ] **Proj W column in `SortableTable`**: Add a "Proj W" column showing Pythagorean wins extrapolated to 162 games: `Math.round(pythWins / gamesPlayed * 162)`. Display as an integer (e.g. `97`). Place it after the W% column, before Net AdjR, with a left-border divider. Add to sortable keys. _Modifies: `SortableTable.tsx`. New column — no existing pattern to reuse for the formula, but display follows existing column structure._

- [ ] **Playoff projection column in `SortableTable`**: Add a "Playoff" column showing a badge per team: D1/D2/D3 (division winner seeds), WC1/WC2/WC3 (wild card), or Out. Logic: for each league (AL/NL, derived from divisionMap values starting with "AL"/"NL"), group teams by division, find the top Proj W team per division (that's Dx — seeded 1–3 by Proj W), then rank remaining teams by Proj W for WC1–WC3. Column is not sortable — it's a derived label, not a raw metric. Place it directly after Proj W. _Modifies: `SortableTable.tsx`. Uses: `.playoff-badge-*` classes from Foundation task. Depends on: Proj W task (uses the same pythWins extrapolation)._

- [ ] **Division leader cards — switch to wins sort**: In `page.tsx`, change the `divisionLeaderMap` logic from `team.netAdjRPerGame` to `team.wins` (with `team.losses` as tiebreaker — fewer losses wins). Add a small "Division Leaders" section label above the cards. Change the record display in cards to show W-L only (remove the Net AdjR value that currently shows in accent color). _Modifies: `app/page.tsx`. Reuses: existing `.hero-division-card` CSS classes._

- [ ] **Hero metric explainer**: In `page.tsx`, add a second subtitle line below the existing "Click any column to sort · Updated hourly · 30 teams" line. Text: `Net AdjR = park-adjusted offense + pitching WAR, projected to 162 games`. Style: same 9px sans uppercase muted as the existing subtitle. _Modifies: `app/page.tsx`. Reuses: existing `hero-subtitle` inline style._

- [ ] **Tonight's games banner — new component**: Create `components/TonightsBanner.tsx`. Accepts `games: TonightGame[]` where each item has `{ gameId, homeAbbrev, awayAbbrev, homeRank, awayRank, gameTime }`. Renders a slim strip (`--color-tonight-bg` background, `--color-tonight-border` bottom border, `12px 0` vertical margin) with a "Top Games Tonight" label and up to 3 game rows. Each row: `#[rank] ABBREV @ #[rank] ABBREV · 7:10 PM` — all linked to `/matchup/[gameId]`. If `games` is empty, renders nothing. _New component. Uses: new `--color-tonight-*` tokens, existing `--color-text-muted` / `--color-accent` / `--font-sans`._

- [ ] **Wire TonightsBanner into `page.tsx`**: In `page.tsx`, fetch today's schedule using `fetchScheduleForDate` (already imported in `app/games/page.tsx` — confirm it's available in the lib). Build the top-3 games list by quality score (`(homeNet + awayNet) / 2 - 0.5 * Math.abs(homeNet - awayNet)` — same formula as games page). Pass `homeRank` / `awayRank` from the existing `netAdjRPerGame` sort. Render `<TonightsBanner>` above the hero strip. _Modifies: `app/page.tsx`. Depends on: TonightsBanner component task._

---

## Responsive & Polish

- [ ] **Mobile check — new columns**: Verify Proj W and Playoff columns scroll correctly on mobile (375px). Playoff badge text (max 3 chars) must not cause column to be too wide. Tonight's banner must be readable at 375px — if it wraps badly, constrain to 1 game or hide on mobile using a media query. _Modifies: `globals.css` if any fixes needed._

- [ ] **Accessibility pass**: Ensure tonight's banner game links have descriptive `aria-label` (e.g. `"NYY vs BOS matchup"`). Confirm playoff badge contrast passes in both light and dark mode. Verify new sort column (Proj W) has a `title` tooltip. _Modifies: `SortableTable.tsx`, `TonightsBanner.tsx`._

---

## Review

- [ ] **Design review**: Run `/design-review` — screenshot the updated page at desktop (1280px), tablet (768px), and mobile (375px). Check against brief: metric explainer visible, division cards show W-L leaders, Proj W and Playoff columns present, tonight's banner shows top 3 games, Luck has rank badge.
