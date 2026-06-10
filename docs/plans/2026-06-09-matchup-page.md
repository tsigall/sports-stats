# Matchup Page — Design + UX Improvement Plan

*Planned 2026-06-09. Scope: `/matchup/[gameId]` layout, hierarchy, content, loading states, and load-time performance. Quality bar: the rankings page (`app/page.tsx`) and team page (`app/teams/[team]/page.tsx`). Philosophy: KenPom-for-baseball — a knowledgeable-but-busy fan opens this page and needs, in order: who's playing and how good are they, who's favored, who's pitching, who should I watch, and what's the shape of each lineup. Signal over completeness.*

---

## 1. Current-State Critique (top to bottom)

### 1.1 The header doesn't orient

The page opens with a plain `page-heading-row`: full team names linked, and a single accent-red string "`NYY favored by +0.62 R`" floated right, then a tiny muted date line. Compare to what the team page does in the same vertical space: heading + streak pill, division/rank meta line, identity sentence, then three stat boxes with `#n/30` ranks. The matchup header gives the fan **none** of the orientation cues this site is built on:

- **No team ranks.** The site's whole identity is "#4 Yankees vs #12 Red Sox" framing — the Tonight's banner on the rankings page even renders `#{rank}` next to abbreviations — yet the matchup heading omits ranks entirely. The H2H ranks only appear as 10px badges buried in the table below.
- **No records, no form, no streak** at the header level.
- **No win probability.** The games page shows a `%` for the favored team (`projWinPct` in `GamesTable.tsx`); the matchup page — the *detail* page for that exact projection — shows only the raw run margin, which the backlog itself notes "feels off" as a standalone number ("favored by 0.24 runs" reads as noise). A percentage is the intuitive read; the margin is the supporting detail.
- **Accent misuse.** DESIGN.md: accent is "reserved for active/selected states and top-performing metrics — do not use it decoratively." A static favored-by string in 13px bold accent red is decorative use, and it's also the only visually loud element on the page, so the eye lands on the least-explained number first.

### 1.2 Section ordering is roughly right at the top, wrong at the bottom

Current order: heading → linescore (live/final) → H2H table → Probable Starters → What to Watch → **Away team block** (Key Players, Bullpen, Lineup) → **Home team block** (same). Problems:

- **Grouped by team, not by question.** The fan's question is comparative ("how do these lineups stack up?"), but the home team's lineup is 3–4 screens below the away team's lineup, separated by a bullpen table and key-players block. The two things you want to compare are maximally far apart. The H2H table at the top gets this right — two rows, same columns; the bottom half abandons the principle.
- **Bullpen before lineup inside each team block.** The lineup is the single most watchable artifact of a baseball game (it's who you'll actually see bat 1 through 9); the bullpen matters from the 7th inning on. Inverted priority.
- **Key Players is silently broken on this page.** `page.tsx:509` passes `starter={null}` into `KeyPlayers`. Because `KeyPlayers.tsx:68` checks `starter !== undefined`, an explicit `null` suppresses the pitcher row entirely — so the matchup's Key Players blocks show only 2 batters + the fireman, with no starting pitcher, on the one page where "Today's Starter" is the most relevant role label the component supports. (The component literally has a `"Today's Starter"` role string for this case that never fires.) Meanwhile `splitPitchers()` computes a `rotation` that is otherwise unused on this page.
- **Section hierarchy is inconsistent with the team page.** Team page: `section-group` (serif, ruled) for top-level groups, `section-label` (small caps) for subsections. Matchup page: team names get `section-group`, but "Probable Starters" — arguably the most important section — is a mere `section-label` floating at top level, and there's no group structure tying the bottom half together.

### 1.3 Density and polish gaps vs. the quality bar

- **No hero/stat-box layer.** Rankings has a hero strip with division-leader callouts; team page has `stat-boxes`. The matchup page jumps straight from a one-line heading into a table — it feels like an interior page of a different, plainer site.
- **Hardcoded colors.** `LinescoreTable` uses `#ccc` twice (border + em-dash color) — a direct DESIGN.md violation, and broken in dark mode.
- **Inline styles everywhere.** The favored string, injury footnote, date line, and rank badges are all inline styles; the team page does this less and leans on `globals.css` classes (`team-meta`, `streak-pill`, `stat-box-*`). Fine to keep some, but recurring patterns (10px rank badge next to a metric value appears ~8 times) should be a class.
- **The Proj Adv column + favored string + (proposed) win prob all express the same fact.** That's acceptable redundancy (headline vs. table detail) but the current page presents margin twice with no probability, which is the wrong two of the three.
- **What to Watch placement is fine, content has gaps** (see §3, Phase 3): for future games it renders only "AI overview available on gameday" *after computing a full set of rule-based bullets and throwing them away* (`WhatToWatch.tsx:148–154` returns the placeholder before ever using `bullets`). The backlog's "AI disclosure" item is actually already shipped (the "AI Generated" label at `WhatToWatch.tsx:138–142`) — only minor polish remains.
- **Loading state:** `loading.tsx` is one line of centered text, for a page that takes multiple seconds. The single cheapest perceived-performance win available.

### 1.4 Live/Final games

When a linescore exists, it renders above the H2H table — correct instinct (result first) — but the "favored by" string still sits in the header as if the game hasn't happened, and the verdict for a Final game ("NYY won 5–3") is never stated in words. Minor, but the header should acknowledge game state.

---

## 2. Proposed Information Architecture

Section order and the job each section does:

| # | Section | Job | State-dependence |
|---|---|---|---|
| 1 | **Matchup hero** | Orient in 3 seconds: `#12 BOS @ #3 NYY`, date/time/status, records + streaks, verdict (favored team, win %, margin) | Verdict line for previews; "Final — NYY 5, BOS 3" / "Live — Top 7" for started games |
| 2 | **Linescore** | The result, inning by inning | Live/Final only |
| 3 | **Head-to-Head** (existing table + IL footnote) | "How good are these teams right now" — AdjRM/G, Off, Pit with ranks, W-L, Form, Proj Adv | Always |
| 4 | **Probable Starters** | The marquee individual matchup; promote to `section-group` weight, add throwing hand | Always (TBD rows when unannounced) |
| 5 | **What to Watch** | Editorial lede: AI narrative on game day, rule-based bullets before | Always renders something |
| 6 | **Players to Know** | "Who are the watchable players" — KeyPlayers for both teams, with today's starter row fixed | Always |
| 7 | **Lineups** (`section-group`) | Both batting orders, adjacent, posted/likely status | Always |
| 8 | **Bullpens** (`section-group`) | Late-game arms, both teams adjacent | Always |

ASCII wireframe (desktop, 960px column):

```
+------------------------------------------------------------------+
|  #12 Red Sox  @  #3 Yankees              Tue Jun 9 · 7:05 PM ET  |
|  38-27 · W3       45-20 · L1                                      |
|  ----------------------------------------------------------------|
|  NYY favored · 64% · +0.62 R/G edge          (verdict strip)     |
+------------------------------------------------------------------+
|  [Linescore table — Live/Final only]                              |
+------------------------------------------------------------------+
|  HEAD TO HEAD                                                     |
|  Team        AdjRM/G    Off      Pit      W-L    Form   Proj Adv |
|  Red Sox     +0.41 #12  4.61 #9  4.20 #14 38-27  3-2 W3  -0.62   |
|  Yankees(h)  +1.02 #3   5.02 #2  4.00 #8  45-20  4-1 L1  +0.62   |
|  ~ Proj Adv reflects current IL: NYY −0.21 R/G (out: ...) ~      |
+------------------------------------------------------------------+
|  PROBABLE STARTERS                                                |
|  Pitcher        Team  T   WAR  FIP   IP    K/9     BB/9  ERA     |
|  G. Crochet     BOS   L   2.9  2.61  81.2  11.2 #3  2.1  2.41 #5 |
|  M. Fried       NYY   L   2.2  3.10  78.0   8.9    2.4  2.90 #11 |
+------------------------------------------------------------------+
|  ▌WHAT TO WATCH                                    AI GENERATED  |
|  ▌ One-line dynamic. • bullet • bullet • bullet • bullet         |
+------------------------------------------------------------------+
|  PLAYERS TO KNOW                                                  |
|   BOS ─ Complete Hitter  R. Devers  3B   2.1 oWAR · 14 HR · ...  |
|         Today's Starter  G. Crochet SP   2.9 WAR · 2.61 FIP ...  |
|   NYY ─ Power            A. Judge   RF   3.4 oWAR · 21 HR · ...  |
|         ...                                                       |
+------------------------------------------------------------------+
|  LINEUPS                                          (section-group) |
|   RED SOX · posted                                (section-label) |
|   [ # | Player | Pos | B | HR | AVG | OBP | SLG | OPS ]           |
|   YANKEES · likely — top 9 by PA                                  |
|   [ same table ]                                                  |
+------------------------------------------------------------------+
|  BULLPENS                                         (section-group) |
|   RED SOX   [ bullpen table ]                                     |
|   YANKEES   [ bullpen table ]                                     |
+------------------------------------------------------------------+
```

Rationale for the order: 1–3 answer "who's good / who wins" (the site's job #1), 4–6 answer "who do I watch" (job #2), 7–8 are reference depth. Everything comparative is adjacent. Mobile keeps the same vertical order (hero callouts may collapse per the existing `.hero-callouts` pattern).

---

## 3. Prioritized Work Items

Small shippable phases; each leaves the page working.

### Phase 1 — Matchup hero + verdict (the highest-leverage visual change)

**Files:** `app/matchup/[gameId]/page.tsx`, `app/globals.css`

1. Compute `homeNetRank`/`awayNetRank` *before* the header render (they're already computed; just hoist the JSX usage). Render heading as `#12 Red Sox @ #3 Yankees` — rank in muted 10–11px sans before each serif name (mirror `.tonight-rank` styling). Keep team-page links.
2. Add a meta row under the heading using the existing `team-meta` pattern: each team's `W-L · streak` (reuse the logic already in `FormCell`; consider extracting a small helper). Date/time/status stays on this line, right-aligned.
3. Replace the accent "favored by" string with a **verdict strip**: favored team abbreviation, win probability, and margin — e.g. `NYY favored · 64% · +0.62 R/G edge`. Win probability comes from the existing logistic — import `WIN_PROB_LOGISTIC_K` from `lib/constants.ts` and reuse the exact `1 / (1 + e^(−k·|projRd|))` form the games page uses (`app/games/page.tsx:93–95`), or call `gameWinProb` from `lib/metrics.ts`. **This is a display addition, not a formula change** — same inputs as today's `projRdPerGame`. Style: the percentage may use `--color-metric-pos`-style weight, not the accent; new classes (`.matchup-verdict`, etc.) in `globals.css`, all via CSS variables.
4. State-aware verdict: `Final — NYY 5, BOS 3` for finals; `Live — Top 7 · NYY 3, BOS 2` for live (data already available from `linescore` + `game`); the projection verdict only for previews. Keep the linescore table where it is.
5. Fix the two hardcoded `#ccc` values in `LinescoreTable` → `var(--color-border)` / `var(--color-text-muted)`.

### Phase 2 — Section regrouping (the core backlog item)

**Files:** `app/matchup/[gameId]/page.tsx` only (components reused as-is)

1. Promote "Probable Starters" to a `section-group` ("Starting Pitchers" or keep the name) and add a throwing-hand column (`pitchHand` is already on `StarterStats`).
2. Insert a **"Players to Know"** `section-group` after What to Watch. Render `KeyPlayers` once per team with a per-team `label` prop (the component supports it), and **fix the starter bug**: pass `starter={awayStarter}` / `starter={homeStarter}` when announced so the "Today's Starter" role row finally renders; pass `undefined` (not `null`) when unannounced so it falls back to the rotation ace. (`splitPitchers().rotation` then earns its keep.)
3. Replace the two per-team blocks with content-grouped sections:
   - `section-group` **Lineups** → `section-label` per team carrying the posted/likely status inline (e.g. `RED SOX · POSTED` / `YANKEES · LIKELY — TOP 9 BY PA`), each followed by `BatterTable variant="lineup"`. This deletes the separate 10px status div.
   - `section-group` **Bullpens** → `section-label` per team + the existing bullpen table markup (consider extracting that inline table into the existing `StarterTable variant="bullpen"`, which renders nearly identical columns — one less bespoke table to maintain; verify column parity: `StarterTable` lacks L/R and G columns, so either extend it with an optional prop or keep the inline table — extending `StarterTable` is preferred since the team page benefits too).
4. Create a `.rank-inline`-style shared class for the repeated 10px `#n` badges in the H2H and starters tables (a `rank-inline` class already exists for KeyPlayers — reuse it) and remove the ad-hoc inline spans.

### Phase 3 — What to Watch content fixes

**Files:** `components/WhatToWatch.tsx`, optionally `lib/groq.ts`

1. **Future games:** stop discarding the computed rule-based bullets. When `upcomingGame`, render the bullets (they're built from season stats that exist pre-gameday) with a muted footer line: *"AI preview available on game day."* If zero bullets qualify, keep the current placeholder. This closes the "blank before game day" backlog item with ~5 lines of change.
2. **AI disclosure:** already shipped ("AI Generated" label). Polish only: add a `title` tooltip ("Generated by an AI model from the stats on this page") and ensure the label also appears in the rule-based case as "Auto-generated from season stats" — or leave rule-based unlabeled; flag as a one-line decision for the user. No structural work.
3. *(Optional, from backlog, low lift)*: in `lib/groq.ts`, drop `revalidate` from 86400 to ~3600 when the game date is today, so a narrative generated at noon isn't stale mid-game. Keep tags as-is.

### Phase 4 — Loading skeleton

**Files:** `app/matchup/[gameId]/loading.tsx`, `app/globals.css`

1. Replace the centered text with a skeleton mirroring the Phase-1/2 layout: heading bar, meta line, verdict strip, an H2H-shaped block (2 rows), a starters block, a What-to-Watch box outline, and 2 lineup-shaped blocks. Use a `.skeleton` class — `background: var(--color-row-alt)`, fixed heights matching the type scale, and at most a subtle opacity pulse (DESIGN.md: subtle/fast transitions; no shimmer gradients with hardcoded colors).
2. The `loading.tsx` convention is unchanged in this Next version (verified against `node_modules/next/dist/docs/`); no API risk.
3. Once the pattern exists, the same classes can later upgrade `app/teams/[team]/loading.tsx` and `app/games/loading.tsx` (out of scope here, but design the CSS classes to be reusable).

### Phase 5 — Performance (see §4 for the audit; this is the implementation sequencing)

1. **P5a (biggest win, small diff):** make the Groq narrative non-blocking via Suspense (details in §4.3).
2. **P5b:** add `fetchTeamHittingSplits(teamId)` to `lib/mlb-api.ts` and call it twice instead of `fetchAllTeamHittingSplits()` (30 calls → 2). The all-teams variant has no other callers (verified by grep) — it can be refactored or kept for future use.
3. **P5c:** skeleton from Phase 4 covers perceived latency for the rest.
4. **P5d (optional, larger):** roster-hydration consolidation (§4.4). Do last, measure first.
5. Keep `maxDuration = 30` until P5a/b ship and cold-load is measured; then try lowering to 15 with a comment.

---

## 4. Performance Fixes

### 4.1 What's actually slow (from reading `lib/mlb-api.ts` and the page)

The page is a single blocking server component with a **three-stage waterfall**, all of which must finish before one byte of UI streams:

- **Stage A** (`page.tsx:160–165`): `fetchGameById` (1 call) + `fetchAllTeamBattingStats` (30 stat + 30 team-meta calls) + `fetchAllTeamPitchingStats` (30) + `fetchStandings` (1) ≈ **92 upstream calls cold**.
- **Stage B** (`page.tsx:184–205`): probable pitchers (1 + up to 4 per-pitcher calls), linescore, boxscore lineups, `fetchTeamBatters`×2 (~1 roster + 1 bulk-people + ~20 per-batter stat calls each), `fetchTeamPitchers`×2 (~1 roster + **2 calls per pitcher** × ~20 each — the per-pitcher `people/{id}` call for pitch hand is half of these), `fetchRecentResults`×2 (full-season schedule payloads), `fetchLeaguePlayerRanks` (2 calls but `limit=5000` league-wide payloads — likely the slowest *individual* requests), **`fetchAllTeamHittingSplits` (30 calls, of which 2 are used — pure waste)**, injured×2 (mostly deduped by URL with the roster/stat calls). ≈ **160+ calls cold**.
- **Stage C** (`page.tsx:271`): `generateGameNarrative` — a **sequential Groq LLM round-trip (typically 2–6s on a cold `unstable_cache`)** that blocks the entire page render even though only the What-to-Watch box needs it.

Warm-cache behavior is decent — every MLB fetch uses `next: { revalidate: 600–86400 }` and the route has no request-time APIs, so the data cache absorbs repeat loads — but **the first visitor to any game (or any visitor after the 1h windows lapse) eats the full waterfall + LLM call**. Cached `fetch` with `next.revalidate` remains the correct pattern in this Next version (verified against `node_modules/next/dist/docs/01-app/02-guides/caching-without-cache-components.md`; `cacheComponents` is *not* enabled in `next.config.ts`, so do **not** propose `'use cache'`/`cacheLife`).

### 4.2 Fix 1 — Cut the wasted calls (low risk)

- `fetchAllTeamHittingSplits()` → new `fetchTeamHittingSplits(teamId)` called for the two teams. −28 requests, no behavior change (the data only feeds the Groq prompt).
- Confirm the injured-player fetches stay `.catch`-wrapped (they are) — they're free when warm because they hit the same URLs as the roster/stat fetches.

### 4.3 Fix 2 — Stream the narrative with Suspense (high impact, contained diff)

Move the narrative generation + `<WhatToWatch>` into a small async server component defined in (or next to) `page.tsx`:

```
async function WhatToWatchSection(props: {...allCurrentProps, gameId, isFutureGame}) {
  const narrative = props.isFutureGame ? null : await generateGameNarrative(...)
  return <WhatToWatch ... narrative={narrative} />
}
```

and render it inside `<Suspense fallback={<WhatToWatch ... narrative={null} />}>`. This is the elegant version: **the synchronous rule-based bullets render instantly as the fallback, and the AI narrative streams in and replaces them** when Groq responds. Suspense streaming inside a page is the documented pattern for exactly this ("Streaming uncached data", `node_modules/next/dist/docs/01-app/01-getting-started/08-caching.md`). All inputs to the section are already resolved by Stage B, so this removes Stage C from the critical path entirely. One caveat to verify during implementation: the swap must not jarringly change box height — the skeleton/fallback box already has real content, so it won't.

If a second streaming boundary is wanted later, the **Lineups/Bullpens** groups are the natural candidate (they depend on the slowest per-player fan-out), but that requires restructuring which fetches happen where — defer until P5a/b are measured.

### 4.4 Fix 3 (optional, biggest cold-start win, larger lift) — Roster hydration

`fetchTeamBatters`/`fetchTeamPitchers` make ~40–60 calls per team (roster, then per-player stats, plus per-pitcher person calls). The MLB Stats API supports hydrating rosters with person + season stats in **one request per team**, e.g. `.../roster?rosterType=40Man&hydrate=person(stats(type=season,season=2026,group=hitting,pitching))`. Rewriting the two functions to parse a hydrated response would collapse ~120 calls into 2 and would speed up the **team pages and leaderboards too** (they share these functions). Risks: hydrated response shape must be verified against the live API (run the dev server / curl read-only during implementation), and `parseInningsPitched`/wOBA/oWAR computation must produce identical numbers — the existing unit tests in `__tests__` should be consulted. Ship behind its own commit; everything else in this plan must not depend on it.

### 4.5 Explicitly not proposed

- No `cacheComponents`/`'use cache'` migration (config change with site-wide blast radius).
- No change to any `revalidate` window except the optional game-day narrative tweak (Phase 3.3).
- No pre-warming cron (could be a future idea: hit tonight's top matchups after the rankings page builds — note for backlog, don't build now).

---

## 5. What NOT to Touch

- **Metric formulas.** `blendRunMargin` weights, `HOME_FIELD_ADVANTAGE_RUNS_PER_GAME`, `WIN_PROB_LOGISTIC_K`, `calculateInjuryDelta`, park factors. The "miscalibrated prediction" backlog item is a separate metrics audit — this plan only *re-presents* existing numbers (the win % uses the exact logistic the games page already ships).
- **The injury footnote semantics.** Shipped 2026-06-09. Its wording pattern ("Proj Adv reflects current IL: …"), the 0.005 threshold, the top-3-names + "+N more" format, and `injuryNote()` stay as-is. It may move with the table it annotates, but the content is frozen.
- **The Groq prompt** in `lib/groq.ts` (a separate "AI overview improvement" backlog item exists).
- **Rankings page, team pages, games page** — they're the quality bar. Shared components (`BatterTable`, `StarterTable`, `KeyPlayers`) may only change **additively** (new optional props/variants); zero visual change on the pages that already look great.
- **Design tokens.** No new hex values anywhere; new CSS classes use existing custom properties. New type sizes only from the DESIGN.md scale.
- **`maxDuration = 30`** stays until performance phases are measured.
- The H2H table's columns and the lineup "posted vs likely — top 9 by PA" fallback logic (correct and well-commented).

---

## 6. Open Questions / Assumptions

**Assumptions (proceeding on these):**
1. Heading flips from "Away **vs** Home" to "Away **@** Home" — matches baseball convention and the games page/Tonight banner. (Trivial to revert.)
2. Win probability **should** appear on the matchup page, displayed for the favored team, matching the games table's `%` presentation — consistency, not new modeling.
3. Lineups remain stacked vertically (not side-by-side columns): two 9-column tables can't share 960px without a stripped-down variant, and the mobile sticky-column pattern wouldn't survive it. A future "compact lineup" variant (Player/Pos/B/OPS+rank) could enable side-by-side; not in this pass.
4. For Final games, the full preview content (lineups, bullpens, What to Watch narrative) remains below the linescore — the page doubles as a post-game reference.
5. The bullpen table extraction into `StarterTable variant="bullpen"` happens only if column parity is achievable with an optional prop; otherwise the inline table stays (cosmetic either way).

**Genuine user decisions (flag, don't block):**
1. **Players to Know vs. lineup bolding:** `BatterTable` already bolds star hitters. Is a dedicated KeyPlayers section per team worth the vertical space on this page, or should "Players to Know" be a single merged strip (best ~4 across both teams)? Plan assumes per-team blocks (matches team page); a merged strip is the denser alternative.
2. **Rule-based bullets labeling:** should non-AI bullets carry a small "auto-generated" label, or only the LLM text? (One line either way.)
3. **Phase ordering:** plan ships layout (1–3) before performance (5). If the 10s+ cold loads are the bigger daily pain, P5a/P5b are independent and can jump the queue.

### Critical Files for Implementation

- `app/matchup/[gameId]/page.tsx`
- `components/WhatToWatch.tsx`
- `lib/mlb-api.ts`
- `app/globals.css`
- `app/matchup/[gameId]/loading.tsx`
