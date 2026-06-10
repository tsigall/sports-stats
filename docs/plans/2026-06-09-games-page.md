# Games Page Improvement Plan — "Which game should I watch tonight, and why?"

*Planned 2026-06-09. Scope: `/games` (today's slate). Quality bar: the rankings page (`app/page.tsx`) and team pages (`app/teams/[team]/page.tsx`).*

---

## 1. Current-State Critique

Walking `app/games/page.tsx` + `components/GamesTable.tsx` top to bottom, judged against the page's job and against the rankings/team page quality bar:

### 1.1 No page identity — missing the hero treatment
The rankings page opens with a full-bleed `hero-strip`: serif title, a one-line subtitle that *defines the headline metric in plain English* ("runs better than an average team, per game"), and right-side callouts (division leaders). The team page opens with a heading row, streak pill, meta line, an editorial identity sentence, and `stat-box` tiles. The games page opens with… a small date-nav flexbox and a raw table. It reads like an admin screen, not part of the same publication. There is nowhere that says what this page is *for*.

### 1.2 The page does not actually answer its own question
The page's job is "what good game is on tonight?" — but the answer is hidden behind a click. Default sort is chronological; the best game of the slate is buried mid-table at its time slot. The only guidance is an instructional sentence ("Click **Quality ↕** to sort…") which is UI documentation, not signal. Compare: the *rankings* page proactively surfaces "Top Games Tonight" via `TonightsBanner` — the games page itself, the dedicated destination, does less to answer the question than the homepage banner does.

### 1.3 "Quality" is an unexplained, unreadable number
`qualityScore = (homeNet + awayNet)/2 − 0.5·|homeNet − awayNet|` renders as a bare `0.3` / `-1.1`:
- Never defined for users (confirmed backlog item). The rankings page sets the standard: every metric column has a `title` tooltip with a full plain-English definition, and the hero subtitle explains the headline stat.
- The scale is opaque (it inherits AdjRM/G's roughly −2..+2 range, but users can't know that). No rank-within-slate, no color, no tiering. On the rankings page, top metrics get rank badges and color; here the slate's best matchup looks identical to its 9th-best.

### 1.4 Zero "why" — the reasons a game is watchable are absent
A knowledgeable-but-busy fan picks a game for: a marquee pitching matchup, two good teams, stakes (division race), a hot team. The table gives only rank badges + abbreviations. Specifically missing:
- **Probable pitchers** — the single biggest "why watch." Critically, `fetchScheduleForDate()` already requests `hydrate=probablePitcher` (lib/mlb-api.ts line ~262) but `parseSchedule()` (line ~132) **throws the data away**. Pitcher names are available for free, today, with zero new API calls.
- **Records / streaks / stakes** — `fetchStandings()` is already fetched on this page but only used inside `buildTeamMetrics`; records never display. Division-matchup context (e.g. "AL East, 2.0 GB") is available via the existing `fetchStandingsWithDivisions()`.
- **Form** — the page already fetches last-15 results per team for the current-state margin, but none of that surfaces visually. The rankings page shows L15 with ↑/↓ arrows; the games page computes the same data and shows nothing.

### 1.5 Game states are flattened, not designed
- **Live** games show `● 3–2` with no inning ("is this worth flipping to right now?" needs *Top 7*, not just a score). The MLB schedule endpoint supports `hydrate=linescore` on the same call — inning info is one query-param away.
- **Final** games keep full visual weight and a now-useless Projected "—" cell, competing with games you can still actually watch. The team page handles this well: played games dimmed, an "Upcoming" divider row (`schedule-divider-row`), the next game highlighted (`schedule-next-row`). None of that pattern is reused here.
- The "Time / Score" column mixes two semantics under one sortable header.

### 1.6 Mechanical/quality gaps (confirmed backlog)
- **Sort resets on refresh** — `useState<SortKey>('time')` in GamesTable; theme toggle already shows the localStorage pattern (`components/ThemeToggle.tsx`).
- **loading.tsx is plain text** ("Loading games…") for a page that does ~30+ upstream fetches. No skeleton CSS exists anywhere in `globals.css` yet.
- **Timezone drift** — this page does Eastern-time "today" correctly (`Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' })`), but `fetchTeamSchedule()` in lib/mlb-api.ts uses `new Date().toISOString().slice(0, 10)` (UTC). Near midnight ET these disagree; the date-driven games page is the most exposed surface. Also `shiftDate`/`formatDateLabel` are defined locally here while team/matchup pages define their own DAYS/MONTHS formatters.
- **Duplicated quality formula** — the exact expression appears in both `app/page.tsx` (line 91) and `app/games/page.tsx` (line 126). It will drift.

---

## 2. Proposed Information Architecture

Section order, top to bottom, each with one job:

1. **Hero strip** (matches `app/page.tsx` pattern) — *orient + define*. Serif title "Games", date as subtitle context, one sentence defining Quality and the projection. Right-side `hero-callouts` (hidden on mobile, as on rankings): **Best Game** (top-quality matchup + time), **Live Now** count or slate size.
2. **Date navigation row** — *move between slates*. Keep existing `date-nav-link` buttons; add muted "15 games" count.
3. **Games table** — *scan and choose*, grouped by state when in time sort: **Live** (with inning) → **Upcoming** (time order, best game flagged) → **Final** (dimmed). Quality sort = one flat list, finals dimmed.
4. **Footnote** — *explain the numbers* (Quality definition, projection definition), replacing the instructional paragraph above the table.

### Wireframe (desktop, 960px)

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ HERO (full-bleed, serif)                                                     │
│  Games — Tuesday, June 9                          BEST GAME        LIVE NOW  │
│  15 games · Quality rates each matchup by         #2 NYY @ #1 LAD     3      │
│  how good and how even the two teams are.          10:10 PM ET               │
├──────────────────────────────────────────────────────────────────────────────┤
│  [← Prev]   Today — Tue, Jun 9, 2026   [Next →]              15 games        │
├───────────────────────┬────────────────────┬─────────────┬────────┬──────────┤
│ MATCHUP               │ STARTERS           │ TIME/SCORE ▼│ QUAL ↕ │ PROJ │   │
├───────────────────────┴────────────────────┴─────────────┴────────┴──────────┤
│ LIVE ──────────────────────────────────────────────────────────── (divider)  │
│ #4 BOS (38-26) @ #7 HOU│ Crochet v Valdez  │ ● 3–2 · Top 7│ +0.8 ²│  —  │Box→│
│ UPCOMING ─────────────────────────────────────────────────────────────────── │
│ #12 SEA @ #5 TEX       │ Gilbert v Eovaldi │ 7:10 PM     │ +0.4 ⁵ │TEX 61%│M→│
│ #2 NYY @ #1 LAD   ★    │ Cole v Yamamoto   │ 10:10 PM    │ +1.6 ¹ │LAD 54%│M→│
│ FINAL (dimmed) ───────────────────────────────────────────────────────────── │
│ #20 MIA @ #18 WSH      │ —                 │ 2–6 F       │ −0.9   │  —  │Box→│
└───────────────────────┴────────────────────┴─────────────┴────────┴──────────┘
  Quality — average of both teams' AdjRM/G minus half the gap between them:
  rewards two strong, evenly matched teams. Proj — favored team's single-game
  win probability from current-state strength (season + recent form + injuries)
  plus home field.
```

Element jobs:
- **Matchup cell** (sticky on mobile, unchanged): rank badges + abbrev links remain; ★/accent marker on the slate's best non-final game (accent is allowed here — "top metrics" per DESIGN.md).
- **Starters column**: muted sans, "LastName v LastName", `—` when TBD; the per-game "why watch" at zero API cost.
- **Quality cell**: signed value (`+1.6` — matches how AdjRM/G renders everywhere else) + small slate-rank badge using the existing `rank-badge` pattern; top-3 in slate colored `--color-metric-pos` (or accent for #1).
- **Divider rows**: reuse the team-page `schedule-divider-row` look ("Live", "Upcoming", "Final") — shown only in time sort.
- **Mobile**: Starters column is the first casualty — hide under 768px (or fold into a second muted line in the sticky matchup cell); everything else already works via `col-sticky` + `table-scroll`.

---

## 3. Prioritized Work Items

Small shippable steps; each phase leaves the page strictly better.

### Phase 1 — Correctness & explanation (small, low-risk, all confirmed backlog)

**1.1 Shared date utility (`lib/dates.ts` — new file)**
- Export `todayEastern(): string` (the `Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' })` pattern), `shiftDate()`, `formatDateLabel()` (move from `app/games/page.tsx` lines 8–24).
- Migrate callers: `app/games/page.tsx` (both `generateMetadata` and the page body), `app/page.tsx` line 20, and fix `fetchTeamSchedule()` in `lib/mlb-api.ts` to use `todayEastern()` instead of `toISOString().slice(0,10)` (the actual near-midnight bug).
- Add a small vitest in `__tests__/` for `shiftDate` month/year boundaries.

**1.2 Explain Quality (footnote + tooltip)**
- Replace the instructional `<p>` in `app/games/page.tsx` (lines 152–154) with a footnote *below* the table using the existing `.table-footnote` style: "Quality — average of both teams' AdjRM/G minus half the gap between them; rewards two strong, evenly matched teams. Proj — favored team's win probability from current-state strength (season blended with last-15 form, minus injured production) plus home field."
- Expand the `title` tooltip on the Quality `<th>` in `GamesTable.tsx` to the full definition, matching the tooltip depth of `SortableTable.tsx`'s `METRICS` array.

**1.3 Persist sort state**
- In `GamesTable.tsx`: keep `useState<SortKey>('time')`, read `localStorage.getItem('gamesSort')` in a `useEffect` after mount (ThemeToggle pattern — avoids SSR hydration mismatch), write on change. Validate the stored value against the `SortKey` union.

**1.4 Skeleton loading state**
- Verify conventions in `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/loading.md` first (per AGENTS.md; the file convention itself is already in use here, so risk is low).
- Add `.skeleton` / `.skeleton-row` CSS to `app/globals.css` using only existing custom properties (`--color-row-alt` base, subtle shimmer; respect the 0.15s-class restraint — a slow opacity pulse, no spring).
- Rewrite `app/games/loading.tsx` to mirror the real layout: date-nav row placeholder + table header + ~12 skeleton rows with the same column widths. Apply the identical pattern to `app/teams/[team]/loading.tsx` and `app/matchup/[gameId]/loading.tsx` as a follow-up (same CSS, near-zero marginal cost).

**1.5 De-duplicate the quality formula**
- Add `matchupQuality(homeNet, awayNet)` to `lib/metrics.ts`; call from both `app/page.tsx` and `app/games/page.tsx`. Tiny vitest.

### Phase 2 — Make the page answer its question (the visible redesign)

**2.1 Hero strip**
- In `app/games/page.tsx`, add the hero-strip block modeled directly on `app/page.tsx` lines 125–191: serif title "Games", subtitle = slate size + one-line Quality definition; `hero-callouts` right side with Best Game (top quality among non-final games, matchup + time, links to `/matchup/[gameId]`) and Live Now count. Reuse `tonight-rank`-style rank badges. Keep the date-nav row directly below the hero.

**2.2 Probable pitcher names (zero new API calls)**
- Extend `ScheduleGame` in `lib/types.ts` with optional `homeProbablePitcher?: { id: number; name: string }` / `awayProbablePitcher?`.
- In `parseSchedule()` (`lib/mlb-api.ts`), read `game.teams.home.probablePitcher` / `away.probablePitcher` (already present in the hydrated response) — harmless `undefined` for callers whose fetch doesn't hydrate.
- Pass names through `GameRow` and render a "Starters" column in `GamesTable.tsx`: muted 11px sans, last names, "v" separator, `—` for TBD/finals. Hide below 768px via a CSS class.

**2.3 Live-game inning + state grouping**
- Add `linescore` to the hydrate param of `fetchScheduleForDate` (`hydrate=probablePitcher,linescore`) and parse optional `currentInning`/`inningState` into `ScheduleGame`. Verify the response shape against the live slate (read-only curl of the MLB API is fine).
- Live rows render `● 3–2 · Top 7`.
- In `GamesTable.tsx`, when sorted by time, partition rows Live → Upcoming → Final with divider rows styled like the team page's `schedule-divider-row`; finals get reduced-opacity text (muted color shift, not a hover background, per DESIGN.md). When sorted by quality, render flat (finals still dimmed).

**2.4 Quality presentation**
- Format quality signed (`+1.6`, matching `fmtSigned` conventions) in mono/tabular figures.
- Compute slate quality rank server-side; render with the existing `rank-badge` pattern next to the value.
- Color the top-3 non-final quality values `--color-metric-pos`; mark the #1 non-final game's matchup cell with a small accent indicator (★ or "Best" micro-label, 9px uppercase). Accent usage is legitimate here — it flags the top metric.

### Phase 3 — Stakes & depth (each independently shippable)

**3.1 Records + division context** — swap `fetchStandings()` for the already-existing `fetchStandingsWithDivisions()`; show `(38-26)` muted next to each team (desktop only), and a 9px uppercase tag on same-division matchups ("AL EAST"). Adds stakes at no new endpoint cost.

**3.2 Form arrows** — the page already fetches last-15 results per slate team. Reuse the rankings-page convention (`FORM_ARROW_THRESHOLD = 0.5`, ↑/↓ in `--color-metric-pos/neg`) next to a hot/cold team's abbrev. Extract the threshold to `lib/constants.ts` so both pages share it.

**3.3 Starter quality (ERA/FIP) — optional, flagged** — showing "Cole 2.81 v Yamamoto 2.55" requires ~2 `fetchPitcherStats` calls per game (~30 cached fetches/slate, the same pattern that made the matchup page need `maxDuration = 30`). Only attempt after measuring page latency; names alone (2.2) deliver most of the value.

**3.4 Empty/edge states** — style "No games scheduled" (All-Star break, off-days) with a serif callout instead of a bare muted `<p>`; sanity-check doubleheader rendering (two rows, same teams — already works since rows key on `gameId`).

---

## 4. What NOT to Touch

- **Metric math** — `currentStateMargin()`, `blendRunMargin` weights (0.30/0.70), `calculateInjuryDelta`, the quality formula's coefficients, `buildTeamMetrics`. Presentation pass only; the math shipped 2026-06-09 per the decision doc.
- **Win-probability formula** — `WIN_PROB_LOGISTIC_K = 0.28` and `HOME_FIELD_ADVANTAGE_RUNS_PER_GAME = 0.1`. Calibration is a separate, explicitly-logged backlog item ("Matchup prediction formula seems miscalibrated") — do not tune it as a side effect of a UX pass.
- **Quality's input choice** — it deliberately uses *season* AdjRM/G so it agrees with the rank badges and main-page ranking; projection uses current-state. Keep that split (it's the documented design in section 7 of the decision doc).
- **The rankings page and team pages** — they're the quality bar; only additive, shared-utility refactors (`lib/dates.ts`, `matchupQuality`) touch them, with zero visual change.
- **Design tokens** — no new colors, no hardcoded hex, no new font sizes outside the DESIGN.md scale, no row-hover backgrounds, all transitions 0.15s ease.
- **Fetch caching** — leave the existing `revalidate` values alone except for the additive hydrate params.

## 5. Open Questions / Assumptions

**Assumptions (proceeding on these):**
- Quality stays a signed number with slate-rank badge + color — no letter grades/tiers; numbers-with-rank-badges is the established house style.
- State divider rows appear only in time sort; quality sort is a flat ranked list (dividers would fight the ranking).
- Hiding the Starters column on mobile is acceptable (matchup, time, quality, proj are the mobile essentials; hero callouts are already hidden on mobile by precedent).
- The `hydrate=linescore` response shape matches what `fetchLinescore()` already parses (`currentInning`, `inningState`) — verify with one read-only API call during implementation.
- Skeletons roll out to team/matchup loading files too once the CSS exists.

**Genuine user decisions:**
1. **Starter ERA/FIP on the slate (3.3):** worth ~30 extra cached API calls per slate and possible slower first paint, or are names enough?
2. **Hero "Best Game" callout vs. in-table ★ only:** the plan includes both (callout answers instantly; ★ confirms while scanning). If that feels like saying it twice, which one wins?
3. **Should finals collapse** (e.g., shown but heavily dimmed — current plan) **or move behind a "show finals" toggle** late at night when most of the slate is final? Plan assumes always-visible-but-dimmed for simplicity.

### Critical Files for Implementation
- `app/games/page.tsx` — page layout, hero, data assembly, footnote
- `components/GamesTable.tsx` — columns, grouping, quality presentation, sort persistence
- `lib/mlb-api.ts` — `parseSchedule` probable-pitcher/linescore parsing, `fetchScheduleForDate` hydrate params, `fetchTeamSchedule` date fix
- `app/globals.css` — skeleton styles, starters-column mobile rule, divider/dimmed-final styles
- `app/games/loading.tsx` — skeleton rewrite (plus new `lib/dates.ts`)
