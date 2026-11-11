# NFL playoff odds: how the model was chosen (November 2026)

This is the record of the work that replaced the first playoff-odds model. It lists every method that was tried, how each scored on real seasons, what was shipped, and what is still weak. The short version:

- The old odds were overconfident and, at season level, no better than pretending every game is a coin flip.
- The new odds are clearly better on six test seasons and are close to calibrated.
- Almost all of the gain comes from better **game** probabilities. The simulation changes matter much less.
- At season level the gain over the old model is an **early-season** gain (forecasts made before weeks 2 and 4). From week 6 on, playoff odds from the two models are a statistical tie.
- Seven seasons is a small sample. Read every number with its range.

## How things were measured

**Data.** nflverse `games.csv` (schedule, final scores, closing point spreads, 1999–2026) and nflverse play-by-play (EPA, 2010–2026). ESPN was not reachable from the build sandbox, so history came from nflverse, which has the same games.

**Walk-forward rule.** A forecast made before week W uses only games played before week W. Before each week the model forecasts every remaining game of the season, because that is what the playoff simulation consumes. `scripts/nfl_backtest.py` enforces the rule by deleting later results and later spreads before a model sees the data; unit tests check it.

**Splits.** Settings were chosen on **2011–2018** only. Methods were compared on **2019–2024**. **2025** was scored once, at the end.

**Scores.** Brier score and log loss (lower is better; 0.2500 Brier is a coin flip). "Next week" is the usual test. "All remaining" scores every remaining game at every week, which is what the simulation needs. Ranges are 95% bootstrap ranges that resample whole weeks (games) or whole seasons (season odds).

**Season level.** For forecasts made before weeks 2, 4, …, 16 of each season, the site's own simulator produced playoff, division and No. 1 seed probabilities, which were compared with what happened.

Reproduce:

    python3 scripts/nfl_backtest.py games --games games.csv --out DIR [--epa team_game_epa.csv]
    NFL_BACKTEST_DIR=DIR npx vitest run __tests__/nfl-playoff-odds-backtest.test.ts
    python3 scripts/nfl_backtest.py seasons --games games.csv --out DIR

(`--epa` is a per team-game EPA table built from play-by-play with the same play filter as `scripts/update_nfl_epa.py`; it is only needed to score the old model.)

## Where the old error came from

Measured on 2019–2024, playoff log loss:

| Step | Playoff log loss | Change |
|---|---|---|
| Old game model, old simulator (what the site ran) | 0.423 | |
| Every game a coin flip (trivial baseline) | 0.410 | |
| Old game model, new simulator (scores + full tiebreaks) | 0.422 | −0.001 |
| New game model, team strength fixed | 0.377 | −0.045 |
| New game model, team strength drawn per simulated season (shipped) | 0.375 | −0.002 |

So: **game probabilities were the problem.** The old formula used raw season-to-date EPA with no shrinkage, so after two or three games it treated small samples as truth. Teams it gave 10–20% made the playoffs 24% of the time; teams it gave 60–80% made it 52–60% of the time. Tiebreak detail and score simulation make the odds more correct in principle but do not move the scores. Drawing team strength helped a little in 2019–2024 and a lot in 2025 (0.528 → 0.499).

## Every game model that was tried

Brier scores. "Tune" is 2011–2018 (used to pick settings), "Test" is 2019–2024.

| Method | Tune, next week | Tune, all remaining | Test, next week | Test, all remaining | Verdict |
|---|---|---|---|---|---|
| Coin flip | 0.2500 | 0.2500 | 0.2500 | 0.2500 | baseline |
| Home team base rate | 0.2444 | 0.2450 | 0.2498 | 0.2488 | baseline; home edge has shrunk |
| **Old model**: sigmoid(0.17 + 4 × net EPA/play) | 0.2298 | 0.2387 | 0.2351 | 0.2396 | replaced |
| Elo, wins only | 0.2222 | 0.2295 | 0.2288 | 0.2320 | loses to margin-based |
| Elo with margin of victory, off-season carry-over | 0.2169 | 0.2247 | 0.2237 | 0.2280 | good; same as ridge within noise |
| Ridge ratings on point margin, time-decayed | 0.2151 | 0.2231 | 0.2241 | 0.2286 | good |
| Same, margin capped at 21 | 0.2153 | 0.2237 | 0.2225 | 0.2276 | not better on tune years; not used |
| Ridge ratings on game EPA margin only | 0.2238 | 0.2307 | 0.2257 | 0.2317 | worse than scores |
| Ridge on 75% score margin + 25% EPA margin | 0.2157 | 0.2240 | 0.2236 | 0.2288 | EPA adds nothing over scores |
| Ratings from past point spreads only | 0.2172 | 0.2243 | 0.2210 | 0.2287 | about equal to scores |
| Ratings from past spreads + coming week's spreads | 0.2102 | 0.2223 | 0.2110 | 0.2265 | best next week |
| 50/50 blend of score ratings and spread ratings | 0.2109 | 0.2208 | 0.2148 | 0.2251 | best all-remaining |
| **Shipped**: one Bayesian fit on scores + spreads | 0.2128 | 0.2209 | 0.2158 | 0.2247 | chosen |
| Same fit, scores only (fallback if spreads vanish) | 0.2156 | 0.2228 | 0.2238 | 0.2281 | fallback |
| Closing point spread itself (exists for next week only) | 0.2111 | n/a | 0.2109 | n/a | the practical ceiling |

Other things tested and **not** adopted:

- **Shrinking forecasts for far-away games**: at most 0.001 Brier on tune years. The strength draw in the simulation covers the same ground.
- **Rest, bye week, division game**: a bye-week edge of +0.7 points on tune years and −0.5 on test years (standard error about 1); division games −0.8 and +0.2 (standard error 0.6). Not distinguishable from zero. Games where only one team is on a short week are too few to measure.
- **Rescaling probabilities (one-parameter Platt scaling)**: at most 0.0015 Brier on tune years, with a different best value for next-week and all-remaining games. Not worth a second moving part.
- **Fixed versus fitted home field**: no difference beyond noise; fitted follows the real decline of home advantage since 2019.

### Why this one

All the serious candidates sit within about 0.004 Brier of each other, and the ranges overlap. The choice was made on simplicity and on robustness:

- It is one model with a plain meaning: a rating per team, and two kinds of evidence with different trust and different memory.
- It gives an uncertainty for each rating for free, which the simulation needs.
- It needs no tuning at request time and is one small linear solve in standard-library Python.
- If spreads are missing it becomes the scores-only model by itself.
- Results barely move when the constants are changed (prior sd 6–12, margin half-life 12–20 weeks, spread sd 3–7 all within 0.001 on tune years).

### Measured improvement over the old model

Brier difference, new minus old, on the same games (negative is better):

| | Next week | All remaining |
|---|---|---|
| Tune 2011–2018 | −0.0175 [−0.0235, −0.0120] | −0.0186 [−0.0232, −0.0143] |
| Test 2019–2024 | −0.0199 [−0.0270, −0.0130], better in 6 of 6 seasons | −0.0157 [−0.0218, −0.0099], better in 6 of 6 |
| Holdout 2025 | −0.0111 [−0.0225, +0.0005] | −0.0104 [−0.0209, −0.0009] |
| Test, scores-only fallback | −0.0112 [−0.0182, −0.0043] | −0.0124 [−0.0181, −0.0065] |

Season odds, test 2019–2024 (1,536 team-weeks). Log loss difference is against the old game model, ranges resample the six seasons:

| Target | Old Brier / log loss | New Brier / log loss | Log loss difference | Coin-flip games |
|---|---|---|---|---|
| Playoffs | 0.1321 / 0.422 | 0.1247 / 0.375 | −0.047 [−0.099, −0.012] | 0.1360 / 0.410 |
| Division | 0.1221 / 0.406 | 0.0986 / 0.305 | −0.101 [−0.195, −0.014] | 0.1185 / 0.363 |
| No. 1 seed | 0.0449 / 0.165 | 0.0399 / 0.132 | −0.033 [−0.071, −0.002] | 0.0426 / 0.146 |

**Where the season-level gain sits.** Split by when the forecast was made (2019–2024, playoff log loss):

| Forecast made before | Old | New | Difference | Seasons new is better |
|---|---|---|---|---|
| Weeks 2 and 4 | 0.736 | 0.520 | −0.217 | 6 of 6 |
| Weeks 6 to 16 | 0.317 | 0.326 | +0.009 [−0.008, +0.025] | 2 of 6 |

Early in the season the old model was badly overconfident, and that is where the new one wins. From week 6 on, playoff odds are a tie (the old model is nominally ahead); the new model keeps a gain for the No. 1 seed (−0.016 [−0.029, −0.002]) and a nominal one for the division. The firmest season-level statement is against the coin-flip baseline: −0.036 [−0.048, −0.024] over all weeks, better in 6 of 6 seasons, and still −0.028 from week 6 on. At season level, spreads add nothing measurable over scores alone (−0.007 [−0.021, +0.008]); their value is in next-week game probabilities. Log loss here clips probabilities at 0.1%, which flatters the old model (unclipped it scores 0.438, not 0.422).

Holdout 2025 (one season, so no range): playoff log loss old 0.572, new 0.499, **coin flip 0.425**. In 2025 the coin flip beat every model at season level: several teams rated strong early finished out of the playoffs. The new model was still better than the old one, and the strength draw is what limited the damage. One season does not overturn six, but it shows how large season-level noise is.

### Calibration

Game probabilities, test 2019–2024, all remaining games (14,907 forecasts):

| Forecast | Games | Mean forecast | Home team won |
|---|---|---|---|
| 20–30% | 576 | 26% | 25% |
| 30–40% | 1,773 | 36% | 33% |
| 40–50% | 3,268 | 45% | 42% |
| 50–60% | 3,965 | 55% | 56% |
| 60–70% | 3,097 | 65% | 68% |
| 70–80% | 1,695 | 74% | 75% |
| 80–90% | 399 | 83% | 87% |

For next-week games alone the model is measurably too cautious: favourites forecast at 70% or more (mean 76%) won 80.5%, and a recalibration slope of 1.32 [1.15, 1.53] is clearly above 1 (it was 1.39 on the tune years, so this was known and left alone: fixing it gains about 0.002 Brier and needs a second setting). For all remaining games the slope is 1.10 [0.93, 1.31], not distinguishable from 1. So "close to calibrated" holds for games weeks ahead and for season odds; next-week Win % understates strong favourites by a few points. In 2025 the long-range forecasts erred the other way (75% favourites won 69%).

Playoff odds, test 2019–2024:

| Forecast | Team-weeks | Mean forecast | Made playoffs (new) | Old model at the same forecast |
|---|---|---|---|---|
| 0–10% | 407 | 3% | 2% | 5% |
| 10–20% | 149 | 15% | 20% | 24% |
| 20–30% | 131 | 25% | 23% | 36% |
| 40–50% | 91 | 45% | 45% | 49% |
| 60–70% | 109 | 65% | 58% | 52% |
| 70–80% | 86 | 74% | 72% | 60% |
| 90–100% | 232 | 97% | 98% | 93% |

This is why the site copy no longer says "uncalibrated". It now says the model was backtested and was close to what happened, which is what the tables show. It does not claim a guarantee.

## The simulation

- **Team strength is drawn once per simulated season** from the rating and its uncertainty. A multiplier on that uncertainty was tested (0, 0.5, 1, 1.5) on 2011–2018: 1.0 and 1.5 were best and equal within noise, so the model's own uncertainty is used with no extra knob.
- **Scores are simulated**, so the points-based tiebreak steps are real. This did not change any score beyond noise.
- **The simulator now calls `lib/nfl-tiebreakers.ts`** instead of its own simplified copy. Speed is not a problem: 25,000 seasons take about 6 seconds on one core (the old win/loss-only simulator took about 1 second; the route limit is 300 seconds). No fast path was needed, so there is one source of truth for the rules. The engine also reproduces the real playoff field for all sixteen seasons 2010–2025.
- **Run count stays at 25,000.** Sampling error is at most 0.3 points, far below the model error. Fewer runs would be fine; more would not help.
- **Determinism**: same inputs and seed give identical output (seeded generator, Box–Muller normals from the same stream). A unit test checks it.

## Betting spreads: source and cautions

- **Source**: the `spread_line` column of nflverse `games.csv` (github.com/nflverse/nfldata, compiled by Lee Sharpe), the same open-data project the EPA snapshot already uses. It is free and public. It holds the closing spread of every past game and the posted spread for roughly the next two weeks.
- **How it is fetched**: `scripts/update_nfl_ratings.py`, run by the existing GitHub Action every three hours. No key is needed.
- **If it disappears or goes stale**: ratings are still produced from scores (the fallback row above). Nothing breaks.
- **Caution 1**: the backtest used closing spreads for the coming week. The live site sees whatever spread is posted when the job runs, which is earlier and a little less informed. With the coming week's spread removed entirely, next-week Brier is 0.2210 instead of 0.2158 (still −0.0142 [−0.0218, −0.0071] against the old model), all-remaining is 0.2262 instead of 0.2247, and playoff log loss is 0.377 instead of 0.375. So expect live next-week accuracy of about 0.216 to 0.221.
- **The model does not beat the market.** It is worse than the closing spread itself by 0.0049 Brier [0.0027, 0.0069]. It should never be described as market-beating.
- **Caution 2**: the project's own licence terms for the spread data were not verified from the sandbox. The site shows probabilities derived from many inputs, not the spreads themselves.
- **Not available for free**: preseason win totals and futures prices, which would be the best early-season prior. One would have to record them by hand each August or pay for an odds feed.

## Related issues

- **#35 neutral-site games**: fixed. ESPN's `neutralSite` flag is parsed and removes home field in both the Win % model and the simulation; the rating fit also ignores home field at neutral sites.
- **#20 starting quarterbacks**: partly addressed, not closed. A quarterback change now reaches the model through the coming week's spread: on 2019–2024 next-week games where a team's starter differed from its previous game, the new model scored 0.2147 against 0.2161 for all other games, so those games are no longer a weak spot. There is still no explicit quarterback input, nothing for games more than a week or two away, and no "starter" display.
- **#21 odds hidden on game days**: not changed.

## Independent review

A separate reviewer tried to break these results. It found no look-ahead leakage (scrambling every later result and spread left forecasts bit-identical at 11 cut-offs), confirmed the old-model baseline reproduces the site's own EPA numbers, confirmed the season truth for 2019–2025, and found the results insensitive to every constant except the margin noise (±50% on the others moves Brier by 0.002 or less). The settings follow the tune years, not the test years. Its corrections are the caveats written into this report: the early-season concentration of the season-level gain, the under-confident next-week probabilities, the closing-line dependence, and 2025.

## Known limits

1. Six test seasons. The season-level ranges are wide, and 2025 went against every model.
2. No injury or quarterback knowledge beyond what the next spread carries.
3. Strength does not drift inside a simulated season, and simulated results do not update ratings.
4. Live spreads are earlier than the closing spreads used in the test.
5. Simulated scores are simple. They only matter for deep tiebreak steps.
6. Net touchdowns and the coin toss are not simulated.
7. The stored Win % is written once, early in the week, and is not refreshed when the spread moves.
8. After a Thursday game, that one result waits for the rest of the week before it enters the ratings (the shift is about 0.005 points).
9. Team strength draws are independent across teams, and home-field uncertainty is ignored.

## Ideas not finished

- An explicit quarterback adjustment (per-quarterback EPA with heavy shrinkage) for games beyond the posted spreads.
- Preseason priors from win totals.
- Week-to-week strength drift (a Kalman filter) and "hot" simulations that update ratings as a simulated season unfolds.
- Refreshing the stored Win % once close to kickoff, to use a later spread.
- Stacking several models; isotonic calibration once more seasons exist.
- Antithetic sampling to cut the run count (not needed at 6 seconds).
