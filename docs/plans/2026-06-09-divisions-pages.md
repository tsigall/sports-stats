# Divisions Pages — Design + UX Improvement Plan

*Planned 2026-06-09. Scope: `/divisions` (index) and `/divisions/[division]` (detail). Quality bar: the rankings page (`app/page.tsx` + `components/SortableTable.tsx`) and team pages (`app/teams/[team]/page.tsx`). Page job: "Who's winning the race, by how much, with what trajectory?" — standings as race narrative, not a data dump.*

---

## 1. Current-State Critique

### 1a. Divisions index (`app/divisions/page.tsx`)

Walking top to bottom:

**Heading.** A bare `page-heading` ("2026 MLB Divisions") with no subtitle, no callouts. The rankings page opens with a full `hero-strip` — serif title, an 11px explainer sentence, and division-leader callout cards on the right. The divisions index, which is *literally the race page*, has no race summary at all. There is nothing telling me "the AL East is a 1.5-game dogfight" or "the NL West is over." The page that most deserves editorial framing has the least.

**Division cards.** Six small tables, three per league row. Per card: Team | W-L | GB | AdjRM/G + rank | Today.

- **No trajectory signal.** The single most important race question after "who leads, by how much" is "who's hot." The rankings page has an L15 column with hot/cold arrows; the team page has a streak pill and L10 record; `components/FormSparkline.tsx` exists (W/L pills + summary) and is currently **unused by any page** — orphaned. The divisions index has none of this. You can see the Red Sox are 2.0 back but not that they've won 8 of 10.
- **Leader is not visually distinguished.** Every row is styled identically except a tiny 9px "DIV"/"WC" text tag. The detail page uses `playoff-row` tinting and `cutline-row`; the index uses neither. The eye gets no "this is the team to beat" anchor.
- **Team names are plain links.** The rankings table renders team names in 14px serif with a team-color pip (`TEAM_COLORS` in SortableTable) — that's a big part of why it "looks great." The index uses generic 12px sans `td-primary`. Side by side, the divisions page reads as the unloved sibling.
- **Rank badge disconnect (backlog item).** `AdjRM/G` value and its national rank sit in two separate `<td>`s (`td-metric-value` + `rank-badge`), creating a phantom column with its own alignment. The rankings page solved this: rank is a 9px mono muted `<span>` *inside* the value cell. The two pages render the same datum in two different patterns.
- **"Today" column** is low-value at card width (240px min). It costs horizontal space that GB/form needs, duplicates the Games page, and is empty ("—") on off days.
- **No wild-card picture at all.** The "WC" tags appear with zero context — no WC standings, no games-back-from-cut. For the playoff picture, a fan must click into a division detail page, which is unintuitive (wild card is a *league* concept).

**Playoff status logic is duplicated** (`computePlayoffStatus` exists verbatim in both files) and is **naive**: wild cards = "next 3 best records," ignoring that the API already supplies `wildCardRank`/`wildCardGamesBack`.

**Error handling:** one `Promise.all` of 4 fetches; any failure crashes to the error boundary. Most fragile dependency is `fetchScheduleForDate` (powers only the low-value "Today" column) — a non-essential fetch can take down core standings.

### 1b. Division detail (`app/divisions/[division]/page.tsx`)

**Heading row.** `"AL East"` + muted `"#2 division · AL"`. Serviceable, but compare the team page: streak pill, meta line, *editorial identity sentence* (`teamIdentityLine()`). The detail page has no race verdict — nothing like "Yankees lead by 2.5 with 68 to play."

**Division nav pills.** Good idea, but hand-rolled with a hardcoded `color: '#fff'` (violates DESIGN.md "never hardcode hex" — should be a token or a class) and a 3px border-radius style not found elsewhere in the system.

**Main standings table.** Team | W-L | Div | GB | AdjRM/G+rk | Off+rk | Pit+rk | RD/G+rk | Today, with a grouped two-row header.

- Same **split rank-badge problem** ×4 metric pairs → 13 effective columns, very wide on mobile despite the sticky team column.
- **RD/G is redundant** — AdjRM/G is the park-adjusted version of the same thing, and the rankings page itself dropped raw RD. It costs two columns.
- **No recent form, no projection.** The rankings table shows L15 and Proj W–L; a race page without either is answering yesterday's question.
- **Cutline misuse:** `cutline-row` (defined as "last playoff spot") is applied under the *division leader*. Defensible, but inconsistent with the WC table on the same page where the same class means the playoff cut — two meanings of one visual on one page.

**Wild Card table.** This is the weakest section and has real correctness problems:

- It's actually a **full 15-team league standings table mislabeled "Wild Card Standings."** Division leaders are mixed into rows 1–6 and the cutline is drawn after row 6 — which is only the playoff cut if all 3 division leaders happen to hold top-6 records. A weak-division leader sitting 7th by record breaks the entire visual.
- The GB column is **dead code feeding a dash**: line 294 computes an elaborate `gbStr` for rows 0–5, then line 319 renders `{i < 6 ? '—' : gbStr}` — so the computed "games ahead of the cut" is never shown. Teams *above* the cut showing their cushion is exactly the KenPom-style signal a fan wants.
- All of this is hand-rolled when `fetchStandingsWithDivisions()`'s underlying API response already contains `wildCardRank`, `wildCardGamesBack`, and `divisionLeader` — the parser (lib/mlb-api.ts:234–259) just doesn't capture them.

**Division Rankings table.** Genuinely good content (division strength via avg AdjRM/G); keep it.

**Cross-cutting:**
- **Timezone bug:** detail page uses `new Date().toISOString().slice(0,10)` (UTC) for "today" while the index uses the correct ET `Intl.DateTimeFormat` — after ~8pm ET the detail page's "Today" column shows tomorrow's slate. Known backlog item; it bites here.
- **Missing race data entirely:** games back trend, recent form, head-to-head/remaining schedule difficulty, projected final standings, odds. The Monte Carlo machinery (`simulateSeason` in lib/metrics.ts:165) exists and is in production on the rankings page, but its output never reaches the race pages — the one place distributional thinking matters most.

---

## 2. Proposed Information Architecture

### 2a. The Playoff Picture decision — recommendation

**Integrate playoff odds into the divisions pages. Do not build a separate page.** Rename the pages' framing from "Divisions" (an org-chart concept) to "Division Races" (a narrative concept).

Rationale:
- The divisions pages' stated job — "who's leading, who's closing, what's the wild-card picture" — *is* the playoff picture. A separate `/playoffs` page would split one question across two destinations and leave the divisions pages as the inferior duplicate. The backlog item's content (projected standings by division + WC race + odds) maps 1:1 onto sections these pages already have.
- It's maximally on-philosophy: KenPom doesn't have a separate "title odds" page; the odds live in the table next to the rating. Inline `Div%` next to a standings row turns "2.5 GB" into "2.5 GB, and that's a 24% race, not a dead one" — the exact signal-over-completeness upgrade.
- It's incremental: columns added to existing tables ship one at a time, versus a new route needing its own IA, nav slot, and loading state.
- The full distribution detail the backlog imagines (seed-by-seed histograms) is cuttable scope; if demand emerges later, a dedicated page can be added *on top of* the shared odds engine without rework.

One consequence to accept: the divisions index becomes the de facto "Playoff Picture," so it must gain a compact per-league wild-card strip (below).

### 2b. Index page (`/divisions`)

| # | Section | Job |
|---|---|---|
| 1 | Hero strip (matches rankings page pattern) | Frame the page: "Division Races." Callouts: tightest race, hottest team. |
| 2 | Per league: section label + 3 division cards | Per race: leader (tinted), margin (GB), trajectory (L10), quality (AdjRM/G+rk), odds (Div%) |
| 3 | Per league: wild-card strip | The cross-division picture: 3 holders + 2 closest chasers, WCGB, PO% |

```
┌──────────────────────────────────────────────────────────────────────┐
│ HERO STRIP                                                           │
│ 2026 Division Races                          TIGHTEST RACE  HOTTEST  │
│ Six races, ranked teams. Div% = share of      AL East       Astros   │
│ 10,000 season sims won. ...                   1.5 GB        8-2 L10  │
├──────────────────────────────────────────────────────────────────────┤
│ AMERICAN LEAGUE                                                      │
│ ┌─ AL East ── Full standings →┐ ┌─ AL Central ─┐ ┌─ AL West ──────┐  │
│ │ TEAM      W-L   GB  L10  ADJRM/G  DIV%│      │ │                │  │
│ │▌Yankees   42-25  —  7-3  +1.41 ²  71  │ ...  │ │ ...            │  │
│ │▌Red Sox   40-28 2.5 8-2  +0.92 ⁶  24  │      │ │                │  │
│ │▌Rays      35-32 7.0 4-6  +0.31 ¹²  4  │      │ │                │  │
│ │ ...                                   │      │ │                │  │
│ └───────────────────────────────────────┘ └────┘ └────────────────┘  │
│ AL WILD CARD                                                         │
│  In: Red Sox (+3.0) · Mariners (+1.5) · Royals (—) ┃ Chasing:        │
│  Rangers 1.0 back · Guardians 2.5 back                               │
├──────────────────────────────────────────────────────────────────────┤
│ NATIONAL LEAGUE  (same structure)                                    │
└──────────────────────────────────────────────────────────────────────┘
```
(`▌` = team-color pip, serif nickname — the SortableTable team-cell pattern. Superscript = national rank inside the same cell. Leader row gets `playoff-row` tint. "Today" column removed.)

### 2c. Detail page (`/divisions/[division]`)

| # | Section | Job |
|---|---|---|
| 1 | Heading row + race verdict line | "AL East · #2 division" + deterministic editorial sentence (team-page `teamIdentityLine` pattern) |
| 2 | Division nav pills (kept, tokenized) | Lateral movement between races |
| 3 | Standings table | The race in full: record, GB, form, quality, projection, odds |
| 4 | Wild card standings (corrected) | League WC race: holders + chasers, true WCGB, PO% |
| 5 | Division rankings (kept as-is) | Context: how strong is this race nationally |

```
┌──────────────────────────────────────────────────────────────────────┐
│ AL East                                      #2 division · AL        │
│ Yankees lead by 2.5 with 68 to play — 71% to win it; three teams     │
│ are live for a wild card.                                            │
│ [AL East][AL Central][AL West][NL East][NL Central][NL West]         │
│                                                                      │
│        ───── RECORD ─────  ── PERFORMANCE (nat. rank) ──  ─ OUTLOOK ─│
│ TEAM      W-L   DIV   GB   L10  ADJRM/G  OFF    PIT    PROJ  DIV% PO%│
│▌Yankees   42-25 15-8   —   7-3  +1.41 ²  5.21³  3.80⁴  95-67  71  96 │ ← tint
│═══════════════════════════════════════════════════════════ cutline ═│
│▌Red Sox   40-28 12-10 2.5  8-2  +0.92 ⁶  4.90⁷  3.98⁸  91-71  24  82 │ ← tint(WC)
│▌Rays      35-32 ...                                                  │
│ ...                                                                  │
│                                                                      │
│ AL WILD CARD STANDINGS          (division leaders listed above cut   │
│  #  TEAM        DIV   W-L   PCT   WCGB   ADJRM/G   PO%               │
│  1 ▌Red Sox     East  40-28 .588  +3.0   +0.92 ⁶    82               │
│  2 ▌Mariners    West  38-29 .567  +1.5   +0.75 ⁸    71               │
│  3 ▌Royals      Cent  37-31 .544    —    +0.40 ¹¹   55               │
│═══════════════════════════════════════════════════════════ cutline ═│
│  4 ▌Rangers     West  36-32 .529   1.0   +0.55 ⁹    44               │
│  5 ▌Guardians   Cent  35-33 .515   2.5   −0.10 ¹⁶   28               │
│  ... (down to ~last team within plausible range, then collapse)      │
│                                                                      │
│ DIVISION RANKINGS  (unchanged)                                       │
└──────────────────────────────────────────────────────────────────────┘
```
Changes vs today: RD/G columns dropped; rank merged into value cells; "Today" column dropped from the standings table (next game already lives on team pages; if kept anywhere, as a muted note, not a column); WC table rebuilt around `wildCardRank`/`wildCardGamesBack` with division leaders excluded and cushion shown for teams above the cut.

---

## 3. Prioritized Work Items

### Phase 1 — Correctness & shared foundation (no visual redesign; small, safe, shippable individually)

1. **`lib/divisions.ts` (new):** move `DIVISION_LABELS`, `SLUG_TO_LABEL`/`DIVISION_SLUGS`, `AL_DIVS`/`NL_DIVS`, `DIVISION_ORDER`, and one shared `computePlayoffStatus()` out of the two page files (currently duplicated verbatim). Pure refactor; both pages import from it.
2. **Capture race fields the standings API already returns:** extend `parseStandingsWithDivisions` logic in `lib/mlb-api.ts` (lines 234–259) and `StandingRecord` in `lib/types.ts` to include `divisionRank`, `wildCardRank`, `wildCardGamesBack`, `divisionLeader`, `streak.streakCode`, and (if present without extra hydration) `clinchIndicator`. Zero new fetches — the data is in the same response being discarded today. Additive type change; verify exact field names against a live response (`curl` the standings endpoint read-only).
3. **Fix the wild-card table on the detail page** using those fields: exclude division leaders, order by `wildCardRank`, show WCGB from the API (cushion as `+x.x` for holders — deleting the dead-ternary bug at lines 291–294/319), cutline after WC3. This is a correctness fix shippable before any restyling.
4. **Timezone fix:** detail page adopts the ET `Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' })` date (ideally a tiny `lib/dates.ts` `todayET()` used by both pages, per the backlog's "one shared utility" note).
5. **Backlog item — merge rank into value cell:** on both pages, replace each `td-metric-value` + `rank-badge` cell *pair* with a single `<td>` containing value + inline rank span, copying SortableTable's pattern (9px, `--font-mono`, `--color-text-muted`, 3px left margin). Add one small CSS utility class (e.g. `.metric-rank`) in `app/globals.css` rather than inline styles so all three pages can converge on it later.
6. **Soft-fail the non-essential fetch:** wrap `fetchScheduleForDate` (and later L10 fetches) in a `.catch(() => [])` on both pages so the "Today"/form data degrades to "—" instead of crashing standings. Note in code that full per-fetch error handling is the site-wide backlog item; this is just removing the dumbest failure mode.

### Phase 2 — Index page becomes "Division Races"

1. **Hero strip** on `app/divisions/page.tsx`, copying the rankings hero structure (classes `hero-strip`, `hero-title`, `hero-subtitle`, `hero-callouts`): title "2026 Division Races", one-sentence explainer, callouts = tightest race (min GB between #1/#2 across divisions) and hottest team (best L10) — both computed from data already on the page. Callouts hidden on mobile via existing `.hero-callouts` rule.
2. **Team cell upgrade:** team-color pip + serif nickname, identical to SortableTable rows. Prerequisite micro-step: move `TEAM_COLORS` from `components/SortableTable.tsx` (and its duplicate in `LeaderboardTabs.tsx`) into `lib/teamConstants.ts` (this is also the existing dedup backlog item — do it here, import everywhere).
3. **Card columns → Team | W-L | GB | L10 | AdjRM/G(rk):** drop "Today"; add L10 W-L from `fetchRecentResults(teamId, 10)` for all 30 teams (`Promise.all`, soft-failed). Note: the underlying fetch URL ignores `count` (lib/mlb-api.ts:807–818), so these are the *same cached requests* the homepage already makes — effectively free.
4. **Leader emphasis:** `playoff-row` tint on row 1 of each card; keep the 9px DIV/WC tags (now driven by API `divisionLeader`/`wildCardRank` instead of the naive computation).
5. **Per-league wild-card strip** under each league's cards: a compact single table (or text strip) of WC1–3 + next 2 chasers with WCGB. Reuses Phase 1 data; ~30 lines of JSX.

### Phase 3 — Playoff odds (the Monte Carlo integration)

1. **Extract a shared projection-input builder** into `lib/projections.ts` (new): the block currently inlined in `app/page.tsx` lines 45–80 (per-team L15 recent margins → `blendRunMargin`, per-team `fetchTeamSchedule` → deduped `RemainingGame[]`, → `ProjectionTeam[]`). Rankings page refactored to call it; divisions pages reuse it so projected records *match across pages* (same inputs, same seed). All fetches are Next-data-cache-shared with the homepage, so the marginal cost at revalidation is computation, not I/O.
2. **`simulatePostseasonOdds()` in `lib/metrics.ts` (new function, alongside — not inside — `simulateSeason`):** important correction to the backlog's framing — `simulateSeason` currently aggregates only *mean wins* (lib/metrics.ts:186–209); it does **not** retain per-sim outcomes, so odds require a new tally loop. Signature: `(teams: ProjectionTeam[], divisionByTeamId: Map<number, string>, remainingGames, sims = SEASON_SIM_COUNT, seed = 0x5eed) → Map<teamId, { divPct, playoffPct, byePct, projWins, projLosses }>`. Per sim: accumulate each team's wins, pick each division's winner (random among ties), take top-3 remaining per league as WC (random among ties), top-2 division winners per league get byes; tally. Reuse `gameWinProb` and the `mulberry32` PRNG (export it or instantiate locally). Cost: same order as the existing 10k-sim loop plus a trivial 30-team sort per sim. **Add unit tests in `__tests__/`** (deterministic via seed: odds sum to 100% per division, 6 playoff teams per league, dominant team → ~100%).
3. **Detail page columns:** add Proj W–L, Div%, PO% to the standings table (the "Outlook" group, with `th-divide`); PO% to the WC table. Formatting: mono font, no decimals, clamp display to `>99` / `<1`, muted color when `<5`. Footnote row (`table-footnote`) explaining methodology, with tooltip text matching the rankings Proj column's.
4. **Index Div% column** on each division card (one odds number per surface keeps cards tight; PO% lives in the WC strip and detail page).
5. **Update `docs/IMPROVEMENTS.md` framing** when shipping: Playoff Picture item is satisfied by integration (move to `DONE.md` with the rationale).

### Phase 4 — Race narrative & polish

1. **Race verdict line** on the detail page heading: a deterministic template function (pattern: `teamIdentityLine()` in the team page), e.g. "Yankees lead by 2.5 with 68 to play — 71% to win it" / "Race effectively over: 98% Dodgers." Inputs all on-page by Phase 3. No AI.
2. **Remaining-schedule signal** (KenPom's remaining-SOS analog): per division team, average opponent AdjRM/G over remaining games, from the `fetchTeamSchedule` data already fetched in Phase 3 — surfaced as a muted "Rem Opp" column or, more minimally, a footnote naming who has the easiest/hardest path. Optionally a "x H2H left" note for teams within ~5 GB of the leader (count remaining games vs. current leader from the same schedule data).
3. **Streak/clinch annotations:** use `streakCode` (e.g. "W4") as a small colored suffix where L10 lives, and `clinchIndicator` to replace odds with "✓ clinched" late-season.
4. **Consider `FormSparkline`** (currently orphaned) as the L10 cell renderer on the *detail* page only (W/L pills with game tooltips); plain "7-3" text on index cards where width is scarce.
5. **Tokenize the division nav pills:** replace hardcoded `#fff` with a CSS class in `globals.css` using existing variables; align radius/transition with `.leaderboard-tab` styling.

**Next.js caution (AGENTS.md):** none of the above requires new Next.js APIs — it's all existing patterns (server components, `fetch` with `next.revalidate`, `generateStaticParams` untouched). If the implementing agent does touch route APIs (e.g. adding `loading.tsx`), it must verify conventions against `node_modules/next/dist/docs/` first.

---

## 4. What NOT to Touch

- **Metric formulas:** `buildTeamMetrics`, `calculateAdjustedRunRates`, `effectiveParkFactor`, `calculateWinPctVsAvg`, park factor constants — read-only consumers.
- **Sim engine internals:** `simulateSeason`, `finalizeProjectedRecords`, `gameWinProb`, the logistic/HFA constants, the `0x5eed` seed, `SEASON_SIM_COUNT`. New odds tallying is a *sibling function*; do not change existing behavior (the rankings Proj column must not move).
- **The rankings page and team pages** beyond the two sanctioned extractions (`TEAM_COLORS` → lib, projection-input block → `lib/projections.ts`), each of which must be a behavior-identical refactor.
- **Design tokens / `DESIGN.md` rules:** no new colors, fonts, or sizes outside the scale; accent red stays non-decorative; no row hover backgrounds; `table-scroll` wrapping rules; 960px column.
- **Naive→API playoff-status swap must be verified, not assumed:** keep `computePlayoffStatus` as fallback until the API fields are confirmed live.

---

## 5. Open Questions / Assumptions

**Assumptions (proceeding on these):**
- Standings API fields (`wildCardRank`, `wildCardGamesBack`, `divisionLeader`, `streak`, `clinchIndicator`) are present in the existing `standingsType=regularSeason` response without extra hydrate params — to be verified with one read-only curl during Phase 1; fall back to computing from records if absent.
- Sim tiebreaks (division/WC seeding within a simulated season) are broken randomly, not via MLB's real H2H tiebreaker rules — standard practice for published odds and invisible at 10k sims.
- Bye odds = top-2 division winners per league (current MLB 12-team format).
- "Today" column is droppable from both pages (next game lives on team pages; tonight lives on Games). If the user misses it, it returns as a muted suffix in the team cell, not a column.
- Div% on index cards uses the same blended-quality inputs as the rankings Proj column, so all projection numbers agree site-wide.

**Genuine user decisions:**
1. **Confirm the integration recommendation** (odds inside divisions pages, no separate Playoff Picture page) — this plan proceeds on it, but it formally closes a logged backlog item.
2. **Nav label:** keep "Divisions" in the nav, or rename to "Races" / "Playoff Picture" once odds ship? (Pure copy decision; everything else is unaffected.)
3. **Odds precision:** whole percents (recommended, KenPom-style signal) vs. one decimal.

---

### Critical Files for Implementation
- `app/divisions/page.tsx`
- `app/divisions/[division]/page.tsx`
- `lib/metrics.ts` (new `simulatePostseasonOdds`, reuse `gameWinProb`/PRNG)
- `lib/mlb-api.ts` (extend `fetchStandingsWithDivisions` parser, lines 234–259)
- `app/page.tsx` (extract projection-input block into `lib/projections.ts`; reference patterns in `components/SortableTable.tsx` and `app/globals.css`)
