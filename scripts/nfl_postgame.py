"""Fit postgame win expectancy for NFL games; Python 3.9+, no external dependencies.

Postgame win expectancy is the chance each team had of winning given how the
game was played, with the score left out:
    P(home win) = 1 / (1 + exp(-(home * not_neutral + epaMargin * EPA/play margin)))
The margin is home offense minus away offense, on the eligible plays of
scripts/update_nfl_epa.py (game_summaries). There is no intercept, so the two
teams' chances add to one and a neutral-site game is symmetric.

Success rate margin was tried as a second input. It took a small negative
weight and did not lower the held-out log loss, so it is left out; the script
still prints that comparison.

Fit on completed regular-season games of FIT_SEASONS, checked on HOLDOUT_SEASON,
then refit on all of them for the saved coefficients. Ties are left out.

    python3 scripts/nfl_postgame.py --pbp-dir DIR [--output data/nfl-postgame-model.json]

DIR holds nflverse play_by_play_<season>.csv.gz files for 2019-2025
(https://github.com/nflverse/nflverse-data/releases/tag/pbp).
"""
import argparse
import json
import math
from pathlib import Path

import update_nfl_epa as epa

FIT_SEASONS = range(2019, 2025)
HOLDOUT_SEASON = 2025
FEATURES = ('home', 'epaMargin')
WITH_SUCCESS = FEATURES + ('successMargin',)


def features(game, names=FEATURES):
    """Model inputs for a game summary from update_nfl_epa.game_summaries."""
    values = {'home': 0.0 if game['neutral'] else 1.0, 'epaMargin': game['homeEpa'] - game['awayEpa'],
              'successMargin': game['homeSuccess'] - game['awaySuccess']}
    return tuple(values[name] for name in names)


def home_win_probability(coefficients, game):
    names = tuple(coefficients)
    z = sum(coefficients[name] * value for name, value in zip(names, features(game, names)))
    return 1 / (1 + math.exp(-z))


def fit(games, names=FEATURES, iterations=50, tolerance=1e-10):
    """Maximum-likelihood logistic regression by Newton's method; games are (summary, home won 0/1)."""
    n = len(names)
    beta = [0.0] * n
    for _ in range(iterations):
        gradient = [0.0] * n
        hessian = [[0.0] * n for _ in range(n)]
        for game, won in games:
            x = features(game, names)
            p = 1 / (1 + math.exp(-sum(b * v for b, v in zip(beta, x))))
            for i in range(n):
                gradient[i] += (won - p) * x[i]
                for j in range(n):
                    hessian[i][j] += p * (1 - p) * x[i] * x[j]
        step = solve(hessian, gradient)
        beta = [b + s for b, s in zip(beta, step)]
        if max(abs(s) for s in step) < tolerance:
            return dict(zip(names, beta))
    raise ValueError('Logistic fit did not converge')


def solve(matrix, vector):
    """Gaussian elimination with partial pivoting for a small dense system."""
    n = len(vector)
    rows = [list(matrix[i]) + [vector[i]] for i in range(n)]
    for col in range(n):
        pivot = max(range(col, n), key=lambda r: abs(rows[r][col]))
        if abs(rows[pivot][col]) < 1e-12:
            raise ValueError('Singular system')
        rows[col], rows[pivot] = rows[pivot], rows[col]
        for r in range(n):
            if r != col:
                factor = rows[r][col] / rows[col][col]
                rows[r] = [a - factor * b for a, b in zip(rows[r], rows[col])]
    return [rows[i][n] / rows[i][i] for i in range(n)]


def score(coefficients, games):
    """Log loss, Brier score, share of winners picked, and a 10-bin calibration table for the home side."""
    forecasts = [(home_win_probability(coefficients, game), won) for game, won in games]
    log_loss = -math.fsum(math.log(p if won else 1 - p) for p, won in forecasts) / len(forecasts)
    brier = math.fsum((p - won) ** 2 for p, won in forecasts) / len(forecasts)
    picked = sum((p > 0.5) == bool(won) for p, won in forecasts) / len(forecasts)
    bins = []
    for i in range(10):
        members = [(p, won) for p, won in forecasts if min(9, int(p * 10)) == i]
        if members:
            bins.append({'bin': f'{i / 10:.1f}-{(i + 1) / 10:.1f}', 'games': len(members),
                         'meanForecast': round(math.fsum(p for p, _ in members) / len(members), 3),
                         'homeWon': round(sum(won for _, won in members) / len(members), 3)})
    return {'games': len(forecasts), 'logLoss': round(log_loss, 4), 'brier': round(brier, 4),
            'winnerPicked': round(picked, 3), 'calibration': bins}


def labeled_games(rows, season):
    """(game summary, home won) for each completed regular-season game without a tie."""
    summaries = epa.aggregate(rows, season)['games']
    finals = {}
    for row in rows:
        if row['season_type'] == 'REG' and int(row['season']) == season and row['game_id'] in summaries:
            finals.setdefault(row['game_id'], (int(row['home_score']), int(row['away_score'])))
    return [(summaries[game], 1.0 if home > away else 0.0) for game, (home, away) in sorted(finals.items()) if home != away]


def load_season(directory, season):
    payload = (directory / f'play_by_play_{season}.csv.gz').read_bytes()
    rows = epa.read_rows(payload, epa.REQUIRED | {'home_score', 'away_score'})
    # Old files have a few eligible plays without EPA (two in 2019); the live refresh fails on them, training drops them.
    kept = [row for row in rows if row['epa'] not in ('', 'NA') or epa.skipped(row) or (row['pass'] != '1' and row['rush'] != '1')]
    if len(kept) < len(rows):
        print(f'{season}: dropped {len(rows) - len(kept)} eligible plays without EPA')
    return labeled_games(kept, season)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--pbp-dir', type=Path, required=True)
    parser.add_argument('--output', type=Path, default=Path('data/nfl-postgame-model.json'))
    args = parser.parse_args()
    by_season = {season: load_season(args.pbp_dir, season) for season in [*FIT_SEASONS, HOLDOUT_SEASON]}
    train = [g for season in FIT_SEASONS for g in by_season[season]]
    holdout = by_season[HOLDOUT_SEASON]
    checked = fit(train)
    check = score(checked, holdout)
    home_games = [won for game, won in train if not game['neutral']]
    home_rate = sum(home_games) / len(home_games)
    baseline = score({'home': math.log(home_rate / (1 - home_rate))}, holdout)
    with_success = score(fit(train, WITH_SUCCESS), holdout)
    final = fit(train + holdout)
    print(f'Fit {FIT_SEASONS.start}-{FIT_SEASONS.stop - 1}: {checked}')
    print(f'Holdout {HOLDOUT_SEASON}: {json.dumps(check)}')
    print(f'Holdout {HOLDOUT_SEASON}, home field only: log loss {baseline["logLoss"]}, Brier {baseline["brier"]}')
    print(f'Holdout {HOLDOUT_SEASON}, adding success rate margin: log loss {with_success["logLoss"]}, Brier {with_success["brier"]}')
    print(f'Final fit {FIT_SEASONS.start}-{HOLDOUT_SEASON}: {final}')
    model = {'version': 1,
             'description': 'Postgame win expectancy: logistic model of the home win on EPA/play margin and home field (scripts/nfl_postgame.py).',
             'trainedOn': f'{FIT_SEASONS.start}-{HOLDOUT_SEASON} regular seasons, {len(train) + len(holdout)} games',
             'coefficients': {name: round(value, 6) for name, value in final.items()},
             'check': {'fitOn': f'{FIT_SEASONS.start}-{FIT_SEASONS.stop - 1}', 'heldOut': HOLDOUT_SEASON,
                       'coefficients': {name: round(value, 6) for name, value in checked.items()},
                       **check, 'homeFieldOnly': {'logLoss': baseline['logLoss'], 'brier': baseline['brier']},
                       'addingSuccessRate': {'logLoss': with_success['logLoss'], 'brier': with_success['brier']}}}
    args.output.write_text(json.dumps(model, indent=2) + '\n')
    print(f'Wrote {args.output}')


if __name__ == '__main__':
    main()
