# NFL playoff odds

`/nfl/standings` shows current ESPN playoff seeds separately from forward-looking projected odds. The projection is an experiment built from Jev's **game** win probabilities. Jev is never asked to predict a playoff berth directly.

## Inputs and refresh

The protected `/api/nfl/playoff-odds/refresh` cron runs daily at 11:00 UTC, subject to Vercel Hobby's one-hour scheduling window. It retrieves all 18 regular-season ESPN weekly scoreboards, current ESPN standings, and the checked-in nflverse EPA snapshot. It requires 272 unique games, 17 per team, all 32 teams in eight four-team divisions, and completed-game W–L–T totals that reconcile to the standings. An in-progress game, missing final score, missing Jev input, or incomplete schedule prevents publication; the prior snapshot remains stored.

For each unplayed game, the job builds the same `PredictionInput` and uses the same `predictHomeWin` Jev contract as `/nfl/games`. Late-season matchups with ESPN's TBD kickoff label are included using ESPN's placeholder date; the canonical weekly pregame prediction still excludes those until kickoff is confirmed. If a canonical immutable game prediction has identical input and concrete model version, it reuses that probability. Otherwise it calls Jev. One probe call per refresh detects a new concrete model version behind `jev-latest`. A change to completed games, kickoff or opponents, standings and performance inputs, EPA snapshot, requested model, or returned concrete model triggers a new season projection. The page reads the stored result and never runs a simulation per request.

Jev inputs include both teams' record, points for and against, point differential, offensive/defensive/net EPA per play, success rates, EPA sample sizes, kickoff, home field, and EPA snapshot version. Null values mean unavailable. The full input for every remaining game, score of every completed game, model version, timestamp, deterministic input hash, simulation count, and random seed are persisted in an immutable snapshot. The latest pointer is published after the snapshot has been saved. The same input hash, model version, and simulation algorithm give the same production seed and odds; tests may provide a fixed seed directly.

## Simulation and outputs

Each refresh runs **25,000** seeded Monte Carlo seasons. Completed game results remain fixed. Each remaining game draws exactly one winner using its stored Jev home-win probability; the first version does not simulate future ties or point margins. Each run has 14 playoff teams, eight division winners, and one No. 1 seed per conference. Team outputs are mean projected wins and losses plus the frequency of a playoff berth, division title, and No. 1 seed. These are displayed as percentages, not certainty or a calibrated forecast.

## Tiebreakers

The simulation implements available parts of the [NFL's published tiebreaking order](https://www.nfl.com/_amp/nfl-tiebreaking-procedures). Within divisions it uses head-to-head record among tied clubs, division record, common games, conference record, strength of victory, and strength of schedule. For conference wild cards and ranking division winners it first reduces ties to one club per division, then uses applicable two-club head-to-head or multi-club sweep, conference record, common games (minimum four), strength of victory, and strength of schedule. It selects one club at a time and restarts the process for remaining tied clubs.

Later NFL criteria require final point totals, touchdowns, or a coin toss. The simulation has no scores for future games, so those criteria cannot be computed. If all available criteria remain tied, **current net EPA per play** breaks the tie; if still tied, stable team ID order does. This is an explicit approximation and can affect close seed and playoff percentages. Issue #9 owns full current-standings tiebreakers; this projection should reuse that implementation when it becomes available. Current displayed seeds remain ESPN's factual ordering and are never replaced by simulated seed order.

## Evaluation and limitations

The underlying game probabilities are new and have not yet established calibration or superiority to the [transparent EPA baseline](NFL_PREDICTIONS.md). `/api/nfl/predictions/evaluation` reports Brier score, log loss, accuracy, and calibration buckets as completed pregame predictions accumulate. Until then, playoff odds should be read as experimental scenario frequencies. The model does not update team strength after simulated games, correlate related game results, model injuries beyond inputs, simulate ties, or model scoring margins. Percentages have Monte Carlo sampling error as well as model and tiebreak error. With 25,000 runs, sampling standard error peaks near 0.3 percentage points; that does not measure forecast accuracy.

Validation tests enforce schedule completeness, fixed completed results, 17-game records, exactly 14 berths/eight division winners/two No. 1 seeds per run, reproducibility, and odds bounded by 0–100. Repeated immutable snapshots are indexed for comparison. `/api/nfl/playoff-odds/history?season=2026` lists recent timestamps, model versions, and the largest and mean absolute playoff-percentage movement from the prior snapshot. A changed result or EPA snapshot can legitimately move the odds.
