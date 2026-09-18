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
- No win-probability/garbage-time filter or schedule-strength adjustment.
- Offensive EPA/play = sum EPA / eligible offensive plays. Defensive EPA/play
  is the opponent's EPA, so lower is better. Net = offense minus defense.
- Success rate = share of eligible plays with EPA > 0; zero is unsuccessful.
- Aggregate over plays, not an unweighted average of game averages.
- ESPN aliases LAR/WSH map to nflverse LA/WAS. Other current codes match.
- Zero-play teams are unranked. Out-of-season snapshots are not used.
- The UI reports included games, most recent game date, latest week (which may
  be partial), and per-team EPA game/play counts. ESPN records may be newer.

## Reliability

Missing schema, duplicate plays, invalid EPA, unknown team codes, or no completed
games fail without writing. Updates that lose previously covered games are also
rejected. Valid data is written atomically. Unchanged data does not create a new
commit or misleading new timestamp. `generatedAt` is the aggregation time, not
an upstream publication timestamp. Historical source corrections are accepted
when game coverage remains intact.

## Scheduled refresh

`.github/workflows/nfl-epa.yml` runs daily at 11:23 UTC and supports manual runs.
It tests, downloads, validates, then commits only changed `data/nfl-epa.json` to
the default branch. Failed downloads retain the checked-in last good snapshot.
GitHub Actions failure notifications provide the failure signal.

Activation requires committing/pushing the workflow and data to the default
branch, enabling Actions, and allowing its contents-write permission under branch
protection. This has not been activated in the current local checkout. The first
bot commit's Vercel deployment must be verified; private-repository/team deployment
policies may restrict bot-authored commits. No deployment credentials were added.

## Team colors

`data/nfl-colors.json` contains ESPN's primary/alternate colors for all 32 NFL
teams, fetched September 16, 2026. Two-color stripes decorate team names while
text uses the shared readable foreground colors. Green/red remain metric signals.
