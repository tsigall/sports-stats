"""Fit NFL team power ratings for win probabilities and playoff odds.

Python 3.9+, no external dependencies. Reads the nflverse schedule file
(scores, closing point spreads, posted spreads for the coming week) and writes
data/nfl-ratings.json. See NFL_PREDICTIONS.md and docs/nfl-playoff-odds-model.md.

The model, in points of scoring margin:
    team rating r ~ Normal(0, PRIOR_SD^2)
    final margin of a game  ~ Normal(r_home - r_away + home field, MARGIN_SD^2)
    point spread of a game  ~ Normal(r_home - r_away + home field, LINE_SD^2)
Old games count less: a result loses half its weight every MARGIN_HALF_LIFE
weeks and a spread every LINE_HALF_LIFE weeks. Home field is fitted with the
ratings and is zero at neutral sites. The answer is the exact posterior mean
and standard deviation of each rating (one 33 x 33 linear solve).

The constants were chosen on the 2011-2018 seasons only and tested on
2019-2025 (scripts/nfl_backtest.py). Do not tune them on recent seasons.
"""
import argparse
import csv
import io
import json
import math
import os
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import urlopen
from zoneinfo import ZoneInfo

SOURCE = 'https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv'
TEAMS = sorted('ARI ATL BAL BUF CAR CHI CIN CLE DAL DEN DET GB HOU IND JAX KC LA LAC LV MIA MIN NE NO NYG NYJ PHI PIT SEA SF TB TEN WAS'.split())
ALIASES = {'OAK': 'LV', 'SD': 'LAC', 'STL': 'LA'}
REQUIRED = set('game_id season game_type week away_team home_team away_score home_score location spread_line'.split())

MODEL_VERSION = 'ratings-v1'
PRIOR_SD = 8.0            # spread of true team strength before seeing any game
MARGIN_SD = 13.5          # game-to-game noise of the final margin
LINE_SD = 4.5             # how far a point spread can be from the rating difference
MARGIN_HALF_LIFE = 16.0   # weeks
LINE_HALF_LIFE = 2.0      # weeks
SEASON_WEEKS = 39         # 23 weeks of games plus a 16-week off-season, for ageing old games
WINDOW_HALF_LIVES = 8     # observations older than this many half-lives are dropped


def parse_games(rows):
    """Validated games from nflverse rows. Scores and spreads are None when absent."""
    def number(value):
        if value in ('', 'NA', None):
            return None
        result = float(value)
        return result if math.isfinite(result) else None

    games, seen = [], set()
    for row in rows:
        home, away = ALIASES.get(row['home_team'], row['home_team']), ALIASES.get(row['away_team'], row['away_team'])
        if home not in TEAMS or away not in TEAMS:
            continue  # seasons before the current 32 clubs
        if row['game_id'] in seen:
            raise ValueError(f'Duplicate game: {row["game_id"]}')
        seen.add(row['game_id'])
        home_score, away_score = number(row['home_score']), number(row['away_score'])
        if (home_score is None) != (away_score is None):
            raise ValueError(f'Half a score: {row["game_id"]}')
        games.append({'id': row['game_id'], 'season': int(row['season']), 'week': int(row['week']),
                      'regular': row['game_type'] == 'REG', 'home': home, 'away': away,
                      'neutral': row['location'] == 'Neutral',
                      'margin': None if home_score is None else home_score - away_score,
                      'line': number(row['spread_line'])})
    return games


def solve(matrix, vector):
    """Inverse of a symmetric positive-definite matrix and the solution, by Gauss-Jordan elimination."""
    n = len(matrix)
    work = [row[:] + [1.0 if i == j else 0.0 for j in range(n)] for i, row in enumerate(matrix)]
    for col in range(n):
        pivot = max(range(col, n), key=lambda r: abs(work[r][col]))
        if abs(work[pivot][col]) < 1e-12:
            raise ValueError('Rating system is singular')
        work[col], work[pivot] = work[pivot], work[col]
        scale = work[col][col]
        work[col] = [value / scale for value in work[col]]
        for r in range(n):
            if r != col and work[r][col]:
                factor = work[r][col]
                work[r] = [value - factor * base for value, base in zip(work[r], work[col])]
    inverse = [row[n:] for row in work]
    return inverse, [math.fsum(inverse[i][j] * vector[j] for j in range(n)) for i in range(n)]


def fit_ratings(games, season, week, use_lines=True):
    """Ratings as they stand before `week` of `season`.

    Uses the final margin of every game played before that week (earlier
    seasons and playoffs included), the spread of those games, and the posted
    spread of the games of that week. Nothing later is read, so the same
    function serves the backtest and the live refresh.
    Returns {'homeField', 'teams': {team: (rating, sd)}, 'results', 'lines'}.
    """
    index = {team: i for i, team in enumerate(TEAMS)}
    n = len(TEAMS)
    matrix = [[0.0] * (n + 1) for _ in range(n + 1)]
    vector = [0.0] * (n + 1)
    for i in range(n):
        matrix[i][i] = 1 / PRIOR_SD ** 2
    matrix[n][n] = 1e-9  # keeps the system solvable when every game is at a neutral site
    counts = {'results': 0, 'lines': 0}

    def observe(game, value, weight):
        h, a, home = index[game['home']], index[game['away']], 0.0 if game['neutral'] else 1.0
        for i, x in ((h, 1.0), (a, -1.0), (n, home)):
            vector[i] += weight * x * value
            for j, z in ((h, 1.0), (a, -1.0), (n, home)):
                matrix[i][j] += weight * x * z

    for game in games:
        age = (season - game['season']) * SEASON_WEEKS + week - game['week']
        before = game['season'] < season or (game['season'] == season and game['regular'] and game['week'] < week)
        if before and game['margin'] is not None:
            if age <= WINDOW_HALF_LIVES * MARGIN_HALF_LIFE:
                observe(game, game['margin'], 0.5 ** (age / MARGIN_HALF_LIFE) / MARGIN_SD ** 2)
                counts['results'] += 1
            if use_lines and game['line'] is not None and age <= WINDOW_HALF_LIVES * LINE_HALF_LIFE:
                observe(game, game['line'], 0.5 ** (age / LINE_HALF_LIFE) / LINE_SD ** 2)
                counts['lines'] += 1
        elif (use_lines and game['line'] is not None and game['margin'] is None
              and game['season'] == season and game['regular'] and game['week'] == week):
            observe(game, game['line'], 1 / LINE_SD ** 2)
            counts['lines'] += 1
    inverse, solution = solve(matrix, vector)
    return {'homeField': solution[n], **counts,
            'teams': {team: (solution[i], math.sqrt(inverse[i][i])) for team, i in index.items()}}


def expected_margin(fit, home, away, neutral):
    return fit['teams'][home][0] - fit['teams'][away][0] + (0.0 if neutral else fit['homeField'])


def home_win_probability(fit, home, away, neutral):
    """Chance the home team wins: game noise plus the uncertainty of both ratings."""
    sd = math.sqrt(MARGIN_SD ** 2 + fit['teams'][home][1] ** 2 + fit['teams'][away][1] ** 2)
    return 0.5 * (1 + math.erf(expected_margin(fit, home, away, neutral) / sd / math.sqrt(2)))


def build_snapshot(games, season):
    regular = [g for g in games if g['season'] == season and g['regular']]
    if not regular:
        raise ValueError(f'No {season} regular-season schedule')
    unplayed = [g['week'] for g in regular if g['margin'] is None]
    played = [g['week'] for g in regular if g['margin'] is not None]
    # Ratings are for the first week that still has a game to play.
    week = min(unplayed) if unplayed else max(played) + 1
    fit = fit_ratings(games, season, week)
    return {'version': 1, 'modelVersion': MODEL_VERSION, 'season': season, 'week': week,
            'completedGames': len(played), 'results': fit['results'], 'lines': fit['lines'],
            'homeFieldPoints': round(fit['homeField'], 4), 'marginSd': MARGIN_SD,
            'teams': [{'team': team, 'rating': round(fit['teams'][team][0], 4), 'sd': round(fit['teams'][team][1], 4)} for team in TEAMS]}


def save_snapshot(snapshot, output):
    if output.exists():
        previous = json.loads(output.read_text())
        if previous.get('season') == snapshot['season'] and previous.get('completedGames', 0) > snapshot['completedGames']:
            raise ValueError('Source lost previously included games; preserving last good snapshot')
        if {k: v for k, v in previous.items() if k != 'generatedAt'} == snapshot:
            return False
    snapshot['generatedAt'] = datetime.now(timezone.utc).isoformat()
    output.parent.mkdir(parents=True, exist_ok=True)
    temp = output.with_suffix('.tmp')
    temp.write_text(json.dumps(snapshot, indent=2, allow_nan=False) + '\n')
    os.replace(temp, output)
    return True


def read_games(text):
    reader = csv.DictReader(io.StringIO(text))
    missing = REQUIRED - set(reader.fieldnames or [])
    if missing:
        raise ValueError(f'Missing required fields: {sorted(missing)}')
    return parse_games(reader)


def main():
    now = datetime.now(ZoneInfo('America/New_York'))
    parser = argparse.ArgumentParser()
    parser.add_argument('--season', type=int, default=now.year if now.month >= 8 else now.year - 1)
    parser.add_argument('--input', type=Path, help='Local nflverse games.csv for reproducible runs')
    parser.add_argument('--output', type=Path, default=Path('data/nfl-ratings.json'))
    args = parser.parse_args()
    if args.input:
        text = args.input.read_text(encoding='utf-8-sig')
    else:
        with urlopen(SOURCE, timeout=120) as response:
            text = response.read().decode('utf-8-sig')
    snapshot = build_snapshot(read_games(text), args.season)
    snapshot['source'] = SOURCE
    changed = save_snapshot(snapshot, args.output)
    print(f'{"Updated" if changed else "Unchanged"}: week {snapshot["week"]}, {snapshot["completedGames"]} completed games, '
          f'{snapshot["lines"]} spreads, home field {snapshot["homeFieldPoints"]:.2f}')


if __name__ == '__main__':
    main()
