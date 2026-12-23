# Done — Shipped Features & Fixes

Items moved here from `IMPROVEMENTS.md` after shipping. Most recent at top.

---

## 2026-12-23 Park factors refreshed

- **Current values for all 30 parks**: `PARK_FACTORS` now holds Statcast three-year run factors (2024–2026) in place of the 2024 FanGraphs figures. The Athletics use the two-year Sacramento value. Every MLB feed code (AZ, ATH, KCR, TBR, WAS, CHA) now has an entry. Refresh each April.

## 2026-06-11 Sub-page redesign — Games, Matchup, Divisions

Three parallel implementation passes from the plans in `docs/plans/2026-06-09-*.md`, merged as one release.

**Games page** (`feat: games page redesign`):
- Hero strip with Best Game + Live Now callouts; probable-pitcher Starters column parsed from data the schedule fetch already hydrated (zero new API calls); live inning state (`● 6–3 · Bot 9`) via `hydrate=linescore`; Live → Upcoming → Final grouping with dividers, finals dimmed; quality as signed value + slate-rank badge, top 3 colored; team records and same-division tags; form arrows.
- **Quality score explained**: footnote below the table + header tooltip. **Sort persisted** to localStorage (`gamesSort`). **Skeleton loading screen** for the slate.
- New `lib/dates.ts` (`todayEastern`/`shiftDate`/`formatDateLabel`) — fixes the UTC-vs-ET date bug in `fetchTeamSchedule` and unifies date handling on games + rankings pages. `matchupQuality()` deduped into `lib/metrics.ts`.

**Matchup page** (`feat: matchup page redesign`):
- Hero (`#12 Red Sox @ #3 Yankees`) with records/streaks and a state-aware verdict strip (preview win% from the existing logistic, live score, or final) — display only, no formula changes.
- Sections regrouped by question: linescore → H2H → Probable Starters (with throwing hand) → What to Watch → Players to Know → Lineups → Bullpens.
- Bug fixes: `starter={null}` kept the "Today's Starter" row from ever rendering; **"What to Watch" now shows rule-based bullets before game day** instead of a bare placeholder; **AI text labeled** (Groq narrative only — rule bullets unlabeled); LinescoreTable `#ccc` hardcodes replaced with tokens; team hitting splits fetched for 2 teams instead of all 30.
- **Groq cache drops 86400→3600 on game day**; narrative streams behind Suspense so the page no longer waits on the LLM; **skeleton loading screen**.

**Divisions pages** (`feat: divisions pages become Division Races`):
- **Playoff Picture shipped here** (integrated rather than a separate page): new `simulatePostseasonOdds()` Monte Carlo tally (same PRNG/seed/sims as `simulateSeason`, deterministic unit tests) feeding Div% / PO% / Proj W–L columns, per-league wild-card strips, race verdict line, streak/clinch annotations, remaining-schedule note.
- Wild Card table fixed: previously full 15-team league standings mislabeled "Wild Card"; now excludes division leaders, sorts by `wildCardRank`, shows `+x.x` cushion. Standings parser extended with `divisionRank`/`wildCardRank`/`wildCardGamesBack`/`divisionLeader`/streak/clinch.
- **Rank merged into stat cell** (`.metric-rank`), hero strip with tightest-race + hottest-team callouts, team-color pips, L10 from the standings response (no extra fetches), FormSparkline on detail pages, nav pills tokenized (no `#fff`).
- `TEAM_COLORS` deduped into `lib/teamConstants.ts`; projection builder extracted to `lib/projections.ts` (rankings output unchanged); `computePlayoffStatus` deduped into `lib/divisions.ts`.

Backlog items shipped by this release: Playoff Picture view, timezone inconsistency, Groq cache on game day, matchup layout refresh, "What to Watch" blank before game day, AI disclosure, quality unexplained, games sort persistence, division rank+stat layout, skeletons (games + matchup).

## 2026-06-09 Injury Adjustment (Phase 3 of metric redesign)

- **Current-state metric now accounts for the IL**: Games and matchup pages subtract each team's injured-list production from its current-state run margin, per the design doc formula `injuryDelta = −Σ(seasonWAR ÷ teamGamesPlayed × runsPerWin)`. IL status comes from the 40-man roster endpoint (status codes D7/D10/D15/D60) — the same URL the app already fetches, so Next's cache dedupes the calls. WAR per IL player: oWAR for batters, FIP WAR for pitchers, both for two-way players; players with no season stats contribute 0 (no established production = no measurable loss), and sub-replacement players nudge the delta slightly positive by design.
- **Transparency footnote on matchup pages**: small muted note under the head-to-head table, e.g. "Proj Adv reflects current IL: NYY −0.45 R/G (out: Aaron Judge, Max Fried +1 more)".
- **Main rankings deliberately untouched**: season-long view stays injury/form-free per the design doc; the Monte Carlo season projection also excludes current IL stints (they shouldn't penalize a team's entire remaining schedule).
- New: `fetchTeamInjuredPlayers` / `parseInjuredRosterEntries` in `lib/mlb-api.ts`, `calculateInjuryDelta` in `lib/metrics.ts`, `InjuredPlayer` in `lib/types.ts`, unit tests for both pure functions.

## 2026-05-30 Team & Divisions migration to AdjRM/G

- **Migrated Team & Divisions pages off the WAR-based fields**: `/teams/[team]`, `/divisions`, and `/divisions/[division]` now display AdjRM/G plus park-adjusted Off/Pit run rates, matching the main rankings, games, and matchup pages. Pit (runs allowed) ranks ascending since lower is better. Removed the dead `netAdjRPerGame` / `offWarPerGame` / `pitWarPerGame` fields and the `calculateNetAdjRPerGame` helper from `lib/metrics.ts` and `lib/types.ts`.
- **Snapshot consistency**: `scripts/save-snapshot.mjs` now ranks teams by AdjRM/G instead of the old WAR-based net, so the main page's week-over-week rank-change arrows compare like-for-like.
- **Mobile rankings density**: Rankings table switched to team nicknames, dropped the Win% vAvg column, and tightened mobile cell padding — rank, record, and AdjRM/G now fit without horizontal scrolling.

## 2026-05-29 Ranking Metric Redesign (Phase 1 + 2)

- **New headline metric — AdjRM/G + Win% vs Avg**: Replaced the WAR-based `Net AdjR` season-win projection with a KenPom-style current-quality metric. `AdjRM/G` = park-adjusted runs scored/game − runs allowed/game; `Win% vAvg` = Pythagorean win% vs a league-average team. Main rankings table now shows AdjRM/G · Win% vAvg · Off (adj runs scored) · Pit (adj runs allowed) · Luck; dropped the Proj W and Playoff-seed columns. Fixed park-factor application to half-game weighting `(1 + rawPF)/2`. (Phase 1)
- **Recent-form blending on games & matchup**: Games and matchup pages now project with a current-state run margin = `0.3 × recent-form margin + 0.7 × season AdjRM/G`, with a recalibrated single-game win-probability logistic. Rank badges stay on the season metric for site-wide consistency. Matchup head-to-head table migrated to AdjRM/G · Off · Pit. (Phase 2)
- Full reasoning and decisions recorded in `docs/decisions/2026-05-29-ranking-metric-redesign.md`. Injuries (Phase 3) remain in the backlog.

## 2026-05-29 Review Session

- **AI-Generated "What to Watch" narratives**: Built using Groq (llama-3.3-70b-versatile, free tier) via `lib/groq.ts`. Replaces rule-based bullets on matchup pages with a 2–3 sentence AI preview. Falls back to bullets if Groq unavailable. Key: `GROQ_API_KEY` in Vercel env vars. *(shipped 2026-04-25)*

## 2026-05-12

- **Performance — reduce batter rank calculations to key stats only**: Dropped HR, RBI, BB from rank API calls and coloring logic; only WAR, AVG, OBP, SLG, OPS, wOBA now fetched.
- **Schedule readability**: Added clear visual separator between completed and upcoming games; section headers distinguish past/future.
- **Color legend / explainer**: Added footnote/legend on batter stat tables explaining green/red = top/bottom quartile among ranked MLB players.
- **League rank badges — expand to matchup pages**: Rank badges now shown on player and team stats on matchup pages.

## 2026-04-24

- **ERA display**: Show actual ERA value + rank. Expanded pitcher leaderboard limit to 200; removed muted styling from ERA cell.
- **Missing rank numbers on stat cards**: Added rank badges inline (HR, AVG, OBP, SLG for batters; K/9 for pitchers).
- **Stat selection review / WAR to front**: Moved oWAR to front of batter stat cards.
- **Day of week in dates**: Dates on team page (Recent Results + Upcoming Schedule) and matchup page now show "Fri Apr 25" format.
- **Lineup table simplification**: Lineup variant on matchup pages now shows fewer columns (PA and RBI removed).

## Pre-2026-04-24

- **Bullpen section (matchup pages)**: Bullpen table with L/R designations.
- **Bullpen table (team pages)**: Consolidated as single table.
