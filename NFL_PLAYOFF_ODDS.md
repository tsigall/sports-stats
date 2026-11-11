# NFL playoff odds

`/nfl/standings` shows current playoff seeds separately from forward-looking projected odds. The projection simulates the rest of the season from the team-ratings model's **game** expectations (see [NFL_PREDICTIONS.md](NFL_PREDICTIONS.md)). The model never predicts a playoff berth directly. How the method was chosen and how it scored on past seasons is in [docs/nfl-playoff-odds-model.md](docs/nfl-playoff-odds-model.md).

## Inputs and refresh

The protected `/api/nfl/playoff-odds/refresh` cron runs daily at 11:00 UTC, subject to Vercel Hobby's one-hour scheduling window. It retrieves all 18 regular-season ESPN weekly scoreboards, current ESPN standings, and the checked-in team ratings (`data/nfl-ratings.json`). It requires ratings for all 32 teams from the current model version, 272 unique games, 17 per team, eight four-team divisions, and completed-game W–L–T totals that reconcile to the standings. An in-progress game, missing final score, missing rating, or incomplete schedule prevents publication; the prior snapshot remains stored.

For each unplayed game, the job builds the same `PredictionInput` and applies the same formula as `/nfl/games`, so identical inputs give identical probabilities. ESPN's neutral-site flag removes home field. Late-season matchups with ESPN's TBD kickoff label are included using ESPN's placeholder date. A change to completed games, kickoff, opponents or site, standings, ratings, or model version triggers a new season projection. The page reads the stored result and never runs a simulation per request. Stored snapshots from another snapshot version (now 2) or another model version (now `ratings-v1`) are ignored.

The full input for every remaining game, its expected margin and probability, the score of every completed game, model version, ratings timestamp, deterministic input hash, simulation count, and random seed are persisted in an immutable snapshot. The latest pointer is published after the snapshot has been saved. The same input hash, model version, and simulation algorithm give the same seed and odds; tests may provide a fixed seed directly.

## Simulation and outputs

Each refresh runs **25,000** seeded Monte Carlo seasons (`simulatePlayoffOdds` in `lib/nfl-playoff-odds.ts`). Completed results stay fixed. In each run:

1. every team's true strength is drawn once around its rating, using the rating's uncertainty, so a team's remaining games rise and fall together;
2. each remaining game's home margin is drawn around its expected margin with 13.5 points of game noise, rounded to a whole number; a level game is settled by a field goal nine times in ten and stays a tie otherwise;
3. a total is drawn so that both teams have a final score;
4. seeds come from `computeNflPlayoffStandings` in `lib/nfl-tiebreakers.ts`, the same full tiebreak procedure that orders the standings page.

Each run has 14 playoff teams, eight division winners, and one No. 1 seed per conference. Team outputs are mean projected wins and losses plus the frequency of a playoff berth, division title, and No. 1 seed. 25,000 runs take about 6 seconds on one core, far inside the route's 300-second limit.

## Tiebreakers

The simulator has no tiebreak code of its own. Because simulated games have scores, the points-based steps (points rank, net points) are real. Net touchdowns and the coin toss are not simulated; a tie that reaches them is settled in the engine's fixed club order. The engine reproduces the real playoff field of every season from 2010 to 2025.

## Evaluation and limitations

Backtest on 2019–2024, forecasts made before weeks 2 to 16: playoff log loss 0.375 (earlier model 0.422, coin-flip games 0.410), division 0.305 (0.406), No. 1 seed 0.132 (0.165). The gain over the earlier model comes from forecasts made early in the season; from week 6 on playoff odds are a statistical tie. Ranges are wide because seasons are few; see the report. In the 2025 holdout season the coin-flip simulation beat every model, including this one.

Team strength is drawn once per simulated season and does not drift week to week. Injuries and quarterback changes are seen only through the coming week's betting spread. Simulated scores are simple (normal margin and total) and only matter for deep tiebreak steps. Percentages have Monte Carlo sampling error: with 25,000 runs, the standard error peaks near 0.3 percentage points; that does not measure forecast accuracy.

Validation tests enforce schedule completeness, fixed completed results, exactly 14 berths/eight division winners/two No. 1 seeds per run, reproducibility for a seed, and odds bounded by 0–100. Repeated immutable snapshots are indexed for comparison. `/api/nfl/playoff-odds/history?season=2026` lists recent timestamps, model versions, and the largest and mean absolute playoff-percentage movement from the prior snapshot. A changed result or rating can legitimately move the odds.
