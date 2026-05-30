# Ranking Metric Redesign — Reasoning & Decisions

**Date:** 2026-05-29
**Status:** Design agreed; implementation in progress (Phase 1 + 2)
**Context:** A working session reasoning through *why* the site's headline team-ranking metric needs to change, and what to replace it with.

This document captures the **thinking**, not just the conclusion — so the logic can be reviewed by someone who knows baseball well.

---

## 1. The starting point: the current metric

The homepage ranks all 30 MLB teams by a headline number called **Net AdjR** (originally "Net AdjR/162").

How it's currently built (`lib/metrics.ts`):

- **Off WAR/game** = park-adjusted batting runs above average (from team wOBA vs. league average), converted toward a WAR scale, then divided by games played.
- **Pit WAR/game** = FIP-based pitching wins above replacement, park-adjusted, per game.
- **Net AdjR** = (Off WAR/game + Pit WAR/game), then **multiplied by 162** to express it on a full-season scale.
- A separate **Proj W** column extrapolates Pythagorean wins to 162 games, and a **Playoff** column assigns projected seeds (D1–D3, WC1–WC3, Out) from Proj W.

In short: the current system is **WAR-based** and oriented around **projecting a full-season record**.

---

## 2. Why it feels wrong (the diagnosis)

Two complaints, both correct:

### (a) It doesn't work as a win projection
WAR is measured against **replacement level** — roughly a 47–48 win team over a full season. But a season win *projection* has to be measured against **.500** (81 wins). Those two baselines don't reconcile. When you scale WAR out to a full season and try to read it as "projected wins," the numbers can't sum to 2,430 (81 × 30), because you're really measuring "wins above a replacement team," not "wins, period." Layering a full-season extrapolation on top of partial-season data compounds the error.

So the instinct that "the projected wins don't add up and don't make sense" is **mathematically right**, not just a feeling.

### (b) Projecting a whole season is the wrong *goal*
The site's north star is the KenPom model: a knowledgeable-but-busy fan wants to know **how good teams are right now**, not a speculative season-end record. KenPom deliberately does *not* lead with "projected record." It leads with a **current-quality rate stat**. We'd drifted away from that.

---

## 3. What KenPom actually does — and why MLB is easier

KenPom's headline is **AdjEM (Adjusted Efficiency Margin)**: the number of points a team would outscore the **average** Division-I team by, per 100 possessions, on a neutral floor.

- It's built as **AdjO − AdjD** (adjusted offensive efficiency minus adjusted defensive efficiency).
- It is a **rate stat about current quality** — *not* a season projection.
- It is heavily **opponent-adjusted**.

**The key insight for baseball:** KenPom leans so hard on opponent adjustment because college basketball has **360+ teams on wildly unbalanced schedules** — you genuinely cannot compare two teams that share no common opponents without it. **MLB has 30 teams on a near-balanced schedule.** So the strength-of-schedule machinery that defines KenPom is *mostly unnecessary* for us. The adjustment that actually matters in baseball is **park factor**, not opponent. That's a simplification in our favor — we can build something cleaner than KenPom and still be faithful to its spirit.

---

## 4. The proposed metric

### Headline: AdjRM/G — Adjusted Run Margin per game

```
adjRS/G  = (actual runs scored per game)  ÷ effectivePF
adjRA/G  = (actual runs allowed per game) ÷ effectivePF
AdjRM/G  = adjRS/G − adjRA/G
```

**Interpretation:** *"This team would outscore a league-average team by X runs per game, at a neutral park."* This is the direct baseball translation of AdjEM — runs instead of points, per game instead of per 100 possessions. The scale lands naturally around −2.0 to +2.0 (elite ≈ +1.5, average ≈ 0, poor ≈ −1.5).

`adjRS/G` and `adjRA/G` are themselves displayed as the **offense rating** and **pitching/defense rating** — the baseball equivalents of KenPom's AdjO and AdjD. (For the pitching rating, **lower is better**.)

### Companion: Win% vs Avg

```
Win% vs Avg = adjRS^1.83 ÷ (adjRS^1.83 + adjRA^1.83)
```

This runs the two adjusted rates through the Pythagorean win formula (exponent 1.83, already used elsewhere in the codebase). It gives the intuitive "how good are they" read — e.g. **.620 = would beat a league-average team about 62% of the time**.

**Why this fixes the win-projection problem:** because it is explicitly *"vs. a hypothetical average team,"* it makes **no claim about the team's real schedule**. It is a statement of quality, not a record prediction — so the "wins don't sum to 2,430" problem simply disappears. It also ranks teams identically to AdjRM/G, so the two columns always agree.

---

## 5. The park-factor correction

A subtle fix worth recording: a team only plays **about half its games in its home park**, so the effective season-long factor is **`(1 + rawPF) / 2`**, not the raw park factor applied at full strength.

- Example: Coors Field raw PF ≈ 1.15 → effective ≈ `(1 + 1.15)/2 = 1.075`.
- We then divide both runs scored and runs allowed by this factor (a hitter's park inflates *both* teams' scoring there).
- Net effect: a +1.0 raw run margin at Coors adjusts down to ≈ +0.93; the same margin at a pitcher's park (e.g. Petco, PF ≈ 0.95 → effective 0.975) adjusts *up* to ≈ +1.03. Surviving a pitcher's park means your raw margin slightly *understates* you.

The current code applies the raw factor directly, which **over-corrects**. (Separately: the park factors themselves are still 2024 values and need a refresh — already logged in the improvements backlog.)

A useful data note discovered while reviewing the code: the team pitching parser already stores **total runs allowed per game** (despite a misleadingly named field), so we have real runs-scored and runs-allowed for every team **with no new API calls**.

---

## 6. Injuries and recent form (the "blend")

The base metric measures what a team **has done**. But two things make a team's *current* quality differ from its season totals: **injuries** and **recent form**. These are applied as **adjustment layers on top of** the clean base, rather than baked into its definition.

### Injury delta

Each injured player's cost is their established production spread across the team's games. Because WAR is already "above replacement" and a replacement fills the roster spot, the **full WAR is what's lost**:

```
injuryDelta (runs/game) = − Σ [ injuredPlayer.seasonWAR ÷ teamGamesPlayed × runsPerWin ]
currentStateRM/G        = AdjRM/G + injuryDelta
```

This elegantly self-handles the "1 of 5 starters" problem: a starting pitcher's season WAR is **already spread across all team games**, so dividing by team games naturally dilutes his per-game impact to ~20%, while an everyday hitter's stays high. No special-casing needed.

*(Injuries are the largest lift — they require pulling IL status from the MLB API — so they are deferred to a later phase.)*

### Recent form

The same base rating, computed over a **trailing window** of recent games (run margins from box scores, park-adjusted by each game's home park), blended with the season number:

```
blendedRM/G = 0.30 × recentRM/G + 0.70 × seasonRM/G   (starting weights; tunable by feel)
```

---

## 7. Where each version lives

- **Main rankings page** → season-long **AdjRM/G + Win% vs Avg**. Pure "who's the best team," no injury/form noise.
- **Games & Matchup pages** → **current-state** RM/G (injury + recent-form adjusted). This is what actually predicts tonight, so current-state accuracy matters there.

This split matches an earlier note in the project's own improvements backlog.

---

## 8. Decisions made this session

| Decision | Choice |
|---|---|
| What feeds the offense/pitching ratings | **Blend** — actual park-adjusted run margin as the base, injuries/form as delta layers |
| How the headline is expressed | **Run margin (AdjRM/G) + Win% vs Avg** companion column |
| The old Proj W / Playoff columns | **Drop both** — they embody the season-projection model we're leaving |
| Where injury/form adjustments appear | **Main page = season; Games/Matchup = current-state adjusted** |
| Scope for this session | **Phase 1 + Phase 2** |

---

## 9. Implementation phasing

1. **Phase 1 (core metric, main page):** New `AdjRM/G` + `Win% vs Avg`, correct park weighting, offense/pitching ratings as columns, drop Proj W / Playoff. Update tests. Self-contained and testable against FanGraphs.
2. **Phase 2 (recent form):** Compute trailing-window run margin from box scores and blend it for the Games and Matchup pages' current-state metric.
3. **Phase 3 (injuries — later session):** Pull IL status from the MLB API and apply the injury delta. Biggest lift; deferred.

*Follow-up flagged:* the Team and Divisions pages still read the old WAR-based fields. They keep working for now (the old fields remain computed), but should be migrated to the new metric in a later pass for consistency.

---

## 10. Open questions / things to validate

- **Calibrate against FanGraphs:** once built, sanity-check a handful of teams' AdjRM/G and Win% vs Avg against known-good references.
- **Pythagorean exponent:** we're using a fixed 1.83. "Pythagenpat" (a run-environment-sensitive exponent) is marginally more accurate; not worth it yet, but noted.
- **Recent-form window & weight:** starting at last-N games and 30% weight, to be tuned by feel once we can see it on real data.
- **Opponent/strength-of-schedule adjustment:** intentionally skipped in v1 (small effect in MLB's balanced schedule). Could revisit, especially for early-season when schedule imbalance is largest.
