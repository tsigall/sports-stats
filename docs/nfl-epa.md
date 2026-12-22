# NFL EPA rankings

## Local refresh

Python 3.9+; no R, API key, or pip packages required:

```sh
python3 scripts/update_nfl_epa.py
python3 -m unittest discover -s scripts -p 'test_*.py'
```

Use `--season 2026` to select a season, `--input /path/to/play_by_play_2026.csv.gz`
to process a downloaded file, or `--output /tmp/nfl-epa.json` for a trial run.
The application imports `data/nfl-epa.json`; rebuild/redeploy after updating it.

## Definitions

- Source: https://github.com/nflverse/nflverse-data/releases/tag/pbp
- Use nflfastR's precomputed `epa`, not `qb_epa` or a newly estimated model.
- Regular season only; require an `END GAME` marker before including a game.
- Eligible plays: `pass == 1` or `rush == 1`. Include sacks, scrambles, and
  penalties with a pass/run classification. Exclude unclassified dead-ball penalties.
- Exclude kneels, spikes, two-point attempts, and deleted plays. Special teams
  have neither pass nor rush classification and are excluded.
- No win-probability/garbage-time filter.
- Offensive EPA/play = sum EPA / eligible offensive plays. Defensive EPA/play
  is the opponent's EPA, so lower is better. Net = offense minus defense.
- The site shows and ranks on opponent-adjusted EPA only (`adjOffense`, `adjDefense`,
  `adjNet`; see `opponent_adjust` in `scripts/update_nfl_epa.py`). The raw `offense`,
  `defense`, and `net` values stay in the snapshot but are not displayed.
- `enteringRanks` holds each team's Adj Net rank before each week, from games in earlier
  weeks and the starting ratings. Team schedules show it as Rk for games played.
- Starting ratings: team Adj EPA starts from 45% of last season's offense and 30% of last
  season's defense (as differences from the league mean). The start counts as 1,000 plays
  and fades linearly to zero over the team's first ten games. It does not apply to the
  quarterback, pass or rush fits. `data/nfl-epa-prior.json` holds last season's final
  ratings; the script rebuilds it when a new season starts.
  Settings were chosen on 2011-2018 and checked on 2019-2025, predicting each game's net
  EPA/play from earlier weeks. Winner by EPA: week 1 63% (54% with no start), weeks 2-3
  67% (58%), weeks 4-8 63% (59%). A fade over all 17 games scored slightly better late in
  the season but keeps last season in late ranks, so it was not used.
- Success rate = share of eligible plays with EPA > 0; zero is unsuccessful.
- Aggregate over plays, not an unweighted average of game averages.
- ESPN aliases LAR/WSH map to nflverse LA/WAS. Other current codes match.
- Zero-play teams are unranked. Out-of-season snapshots are not used.
- Team rows show current ESPN records and eligible offensive/defensive play
  counts. EPA game counts are not repeated beside each team. ESPN records may
  be newer than the EPA snapshot; missing metrics and play counts appear as —.

## Team pages

- `data/nfl-scouting.json` holds the scouting report. Adj EPA/Pass and Adj EPA/Rush use the
  same opponent fit on pass and run plays (null until it links every team). Other rates are
  unadjusted. Drive points are touchdowns, conversions and field goals; kneel-only drives
  do not count. Definitions: `aggregate_scouting` in `scripts/update_nfl_epa.py`.
- Projected margin and win chance: the saved pregame prediction, else the current power
  ratings. Projected total: league average plus each team's scoring lean (points for +
  against, versus average) divided by games + 16. The 16 was chosen on 2011–2018. Mean
  absolute error on 2019–2025, weeks 2+: 10.80 points, against 10.95 for the league average
  alone and 10.37 for the closing betting total.
- A and B games use the opponent's current Adj Net rank and the location
  (`tierLimits` in `lib/nfl-team-schedule.ts`).

## Postgame win expectancy

- Completed games on `/nfl/games` show Post %: the chance each team had of winning given how
  the game was played, with the score left out. `games` in `data/nfl-epa.json` holds each
  completed game's EPA/play, success rate and plays per side (`game_summaries`), on the same
  eligible plays as the team ratings. The scheduled refresh fills it.
- Model: P(home win) = logistic(home x not neutral + b x EPA/play margin). No intercept, so the
  two sides add to one; neutral sites get no home term. Coefficients and the check live in
  `data/nfl-postgame-model.json`, written by `scripts/nfl_postgame.py` from nflverse 2019-2025.
- Check: fit on 2019-2024, scored on 2025 (271 games): log loss 0.296, Brier 0.095, winner
  picked 88%; home field alone 0.690. Leaving out each season in turn, 2019-2025 pooled,
  forecasts are calibrated within a few points in every bin (log loss 0.228).
- Success rate margin was tried and left out: it took a small negative weight and did not
  lower held-out log loss (0.2964 against 0.2960). Turnover and fumble-recovery luck are
  possible later inputs.
- Luck on `/nfl` is actual wins minus the sum of a team's Post % (`nflLuck` in
  `lib/nfl-postgame.ts`). Wins come from the final scores stored in `games`, not live ESPN
  records, so both sides cover the same games. It is display only: over 2026 weeks 1-15,
  early luck did not predict later luck (correlation 0.05), and summed Post % repeats Adj Net
  (0.94), so neither feeds the rank.
- Refit (not part of the scheduled refresh): download `play_by_play_2019.csv.gz` to
  `play_by_play_2025.csv.gz` into a folder, then
  `python3 scripts/nfl_postgame.py --pbp-dir FOLDER`.

## Reliability

Missing schema, duplicate plays, invalid EPA, unknown team codes, or no completed
games fail without writing. Updates that lose previously covered games are also
rejected. Valid data is written atomically. Unchanged data does not create a new
commit or misleading new timestamp. `generatedAt` is the aggregation time, not
an upstream publication timestamp. Historical source corrections are accepted
when game coverage remains intact.

## Scheduled refresh

`.github/workflows/nfl-epa.yml` runs every three hours at minute 23 and supports manual runs.
It tests, downloads, validates, then commits only changed NFL data files to
the default branch. Failed downloads retain the checked-in last good snapshot.
GitHub Actions failure notifications provide the failure signal.

The schedule is active: the September 21, 2026 run successfully checked a snapshot
covering 31 completed games. Records and scoreboard requests use a 60-second
revalidation interval; EPA updates depend on nflverse publishing completed-game
data and a deployment of the updated snapshot. GitHub scheduling and upstream
publication can add delays. No deployment credentials were added.

## Team colors

`data/nfl-colors.json` contains ESPN's primary/alternate colors for all 32 NFL
teams, fetched September 16, 2026. Two-color stripes decorate team names while
text uses the shared readable foreground colors. Green/red remain metric signals.
