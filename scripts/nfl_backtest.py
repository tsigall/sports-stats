"""Walk-forward backtest of the NFL win-probability and playoff-odds models.

Python 3.9+, no external dependencies. See docs/nfl-playoff-odds-model.md.

Step 1, game level (also writes the inputs for step 2):
    python3 scripts/nfl_backtest.py games --games games.csv --out DIR [--epa team_game_epa.csv]
Step 2, simulate each past season with the site's own simulator:
    NFL_BACKTEST_DIR=DIR npx vitest run __tests__/nfl-playoff-odds-backtest.test.ts
Step 3, score the simulated odds against what happened:
    python3 scripts/nfl_backtest.py seasons --games games.csv --out DIR

Rule that everything here follows: a prediction made before week W of a season
uses only games played before week W. `snapshot_games` enforces it by removing
every later result and every later betting line before a model sees the data.
"""
import argparse
import csv
import json
import math
import random
from pathlib import Path

import update_nfl_ratings as ratings

SPLITS = {'tune 2011-18': range(2011, 2019), 'test 2019-24': range(2019, 2025), 'holdout 2025': range(2025, 2026)}
DIVISIONS = {'AFC East': 'BUF MIA NE NYJ', 'AFC North': 'BAL CIN CLE PIT', 'AFC South': 'HOU IND JAX TEN', 'AFC West': 'DEN KC LV LAC',
             'NFC East': 'DAL NYG PHI WAS', 'NFC North': 'CHI DET GB MIN', 'NFC South': 'ATL CAR NO TB', 'NFC West': 'ARI LA SF SEA'}
# Two clubs per conference had a bye before 2020, so the No. 1 seed cannot be read from the bracket.
ONE_SEEDS_BEFORE_2020 = {2019: {'BAL', 'SF'}}
SEASON_CHECKPOINTS = (2, 4, 6, 8, 10, 12, 14, 16)


# ------------------------------------------------------------------ data
def load_games(path):
    """nflverse rows as model games, plus the fields only the backtest needs."""
    with open(path, encoding='utf-8-sig', newline='') as stream:
        rows = list(csv.DictReader(stream))
    games = ratings.parse_games(rows)
    by_id = {row['game_id']: row for row in rows}
    for game in games:
        game['type'] = by_id[game['id']]['game_type']
    return games


def snapshot_games(games, season, week):
    """What is known before `week` of `season`: no later result, and betting lines only up to that week."""
    known = []
    for game in games:
        past = game['season'] < season or (game['season'] == season and game['regular'] and game['week'] < week)
        if past:
            known.append(game)
        elif game['season'] == season and game['regular']:
            known.append({**game, 'margin': None, 'line': game['line'] if game['week'] == week else None})
    return known


def remaining(known, season, week):
    return [g for g in known if g['season'] == season and g['regular'] and g['week'] >= week]


def weeks_in(games, season):
    return max(g['week'] for g in games if g['season'] == season and g['regular'])


# ------------------------------------------------------------------ models: known games -> {game id: P(home win)}
def normal_cdf(x):
    return 0.5 * (1 + math.erf(x / math.sqrt(2)))


def model_coin(known, season, week, extra=None):
    return {g['id']: 0.5 for g in remaining(known, season, week)}


def model_home(known, season, week, extra=None):
    """Home-win rate of the previous five seasons."""
    past = [g for g in known if g['margin'] is not None and g['regular'] and not g['neutral'] and g['season'] >= season - 5]
    rate = sum(g['margin'] > 0 for g in past) / len(past)
    return {g['id']: 0.5 if g['neutral'] else rate for g in remaining(known, season, week)}


def model_market(known, season, week, extra=None):
    """The posted point spread itself. Exists for the coming week only: a reference, not a season model."""
    return {g['id']: normal_cdf(g['line'] / ratings.MARGIN_SD) for g in remaining(known, season, week) if g['line'] is not None}


def model_ratings(use_lines):
    def model(known, season, week, extra=None):
        fit = ratings.fit_ratings(known, season, week, use_lines)
        if extra is not None:
            extra['fit'] = fit
        return {g['id']: ratings.home_win_probability(fit, g['home'], g['away'], g['neutral']) for g in remaining(known, season, week)}
    return model


def model_epa_baseline(epa):
    """The model this work replaced: sigmoid(0.17 + 4 x net EPA/play difference), raw season-to-date EPA."""
    def model(known, season, week, extra=None):
        totals = {}
        for g in known:
            if g['season'] == season and g['regular'] and g['margin'] is not None:
                for team in (g['home'], g['away']):
                    row = epa.get((g['id'], team))
                    if row:
                        total = totals.setdefault(team, [0.0, 0.0, 0.0, 0.0])
                        for i, value in enumerate(row):
                            total[i] += value
        net = {team: t[0] / t[1] - t[2] / t[3] for team, t in totals.items() if t[1] and t[3]}
        return {g['id']: 1 / (1 + math.exp(-(0.17 + 4 * (net[g['home']] - net[g['away']]))))
                for g in remaining(known, season, week) if g['home'] in net and g['away'] in net}
    return model


def load_epa(path):
    with open(path, newline='') as stream:
        return {(row['game_id'], row['team']): (float(row['off_epa']), float(row['off_plays']), float(row['def_epa']), float(row['def_plays']))
                for row in csv.DictReader(stream)}


# ------------------------------------------------------------------ walk-forward and scoring
def walk_forward(games, model, seasons, on_snapshot=None):
    """One row per (season, week of the forecast, remaining game) with the forecast and the real outcome."""
    outcome = {g['id']: g['margin'] for g in games}
    rows = []
    for season in seasons:
        for week in range(1, weeks_in(games, season) + 1):
            known = snapshot_games(games, season, week)
            extra = {}
            forecast = model(known, season, week, extra)
            if on_snapshot:
                on_snapshot(season, week, known, forecast, extra)
            for game in remaining(known, season, week):
                margin = outcome[game['id']]
                if game['id'] in forecast and margin is not None and margin != 0:  # ties and unplayed games are not scored
                    rows.append({'season': season, 'asof': week, 'week': game['week'], 'id': game['id'],
                                 'p': forecast[game['id']], 'y': 1.0 if margin > 0 else 0.0})
    return rows


def brier(rows):
    return sum((r['p'] - r['y']) ** 2 for r in rows) / len(rows)


def log_loss(rows, floor=1e-6):
    total = 0.0
    for r in rows:
        p = min(1 - floor, max(floor, r['p']))
        total -= math.log(p) if r['y'] else math.log(1 - p)
    return total / len(rows)


def calibration(rows, bins=10):
    """(bin label, games, mean forecast, share the home team won) for each non-empty bin."""
    table = []
    for i in range(bins):
        members = [r for r in rows if min(bins - 1, int(r['p'] * bins)) == i]
        if members:
            table.append((f'{i / bins:.1f}-{(i + 1) / bins:.1f}', len(members),
                          sum(r['p'] for r in members) / len(members), sum(r['y'] for r in members) / len(members)))
    return table


def paired_difference(rows_a, rows_b, cluster, loss=lambda r: (r['p'] - r['y']) ** 2, draws=2000, seed=0):
    """Mean loss of A minus B on the forecasts both made, with a 95% bootstrap range.

    Whole clusters are resampled (a week of games, or a season of teams), because
    forecasts inside a cluster share the same news and are not independent.
    Negative means A is better. Returns None when there is nothing in common.
    """
    key = lambda r: (r['season'], r['asof'], r['id'])
    b = {key(r): r for r in rows_b}
    groups = {}
    for r in rows_a:
        if key(r) in b:
            total = groups.setdefault(cluster(r), [0.0, 0])
            total[0] += loss(r) - loss(b[key(r)])
            total[1] += 1
    if not groups:
        return None
    clusters = list(groups.values())
    mean = sum(c[0] for c in clusters) / sum(c[1] for c in clusters)
    rng = random.Random(seed)
    means = []
    for _ in range(draws):
        sample = [clusters[rng.randrange(len(clusters))] for _ in clusters]
        means.append(sum(c[0] for c in sample) / sum(c[1] for c in sample))
    means.sort()
    return {'n': sum(c[1] for c in clusters), 'diff': mean, 'low': means[int(0.025 * draws)], 'high': means[int(0.975 * draws) - 1]}


def horizon(row):
    ahead = row['week'] - row['asof']
    return 'next week' if ahead == 0 else '1-3 weeks' if ahead <= 3 else '4-8 weeks' if ahead <= 8 else '9+ weeks'


# ------------------------------------------------------------------ season truth
def season_truth(games, season):
    """Real playoff teams, division winners and No. 1 seeds, read from the playoff bracket."""
    post = [g for g in games if g['season'] == season and not g['regular'] and g['margin'] is not None]
    wild, divisional = [g for g in post if g['type'] == 'WC'], [g for g in post if g['type'] == 'DIV']
    if len(divisional) != 4:
        raise ValueError(f'No complete {season} playoff bracket')
    playoff = {t for g in post for t in (g['home'], g['away'])}
    byes = {t for g in divisional for t in (g['home'], g['away'])} - {t for g in wild for t in (g['home'], g['away'])}
    one_seeds = byes if len(byes) == 2 else ONE_SEEDS_BEFORE_2020[season]
    return {'playoff': playoff, 'division': byes | {g['home'] for g in wild}, 'oneSeed': one_seeds}


def teams_json(sd):
    return [{'id': team, 'abbreviation': team, 'conference': division[:3], 'division': division, 'ratingSd': sd.get(team, 0)}
            for division, members in DIVISIONS.items() for team in members.split()]


# ------------------------------------------------------------------ commands
def command_games(args):
    games = load_games(args.games)
    seasons = range(2011, 2026)
    models = {'coin flip': model_coin, 'home team base rate': model_home, 'point spread (next week only)': model_market,
              'ratings, scores only': model_ratings(False), 'ratings, scores + spreads': model_ratings(True)}
    if args.epa:
        models['old EPA model'] = model_epa_baseline(load_epa(args.epa))
    season_inputs = []
    with open(args.games, encoding='utf-8-sig', newline='') as stream:
        scores = {row['game_id']: (int(float(row['home_score'])), int(float(row['away_score'])))
                  for row in csv.DictReader(stream) if row['home_score'] not in ('', 'NA')}

    def collect(label):
        def on_snapshot(season, week, known, forecast, extra):
            if season < 2019 or week not in SEASON_CHECKPOINTS:
                return
            left = remaining(known, season, week)
            if any(g['id'] not in forecast for g in left):
                return
            fit = extra.get('fit')
            if fit:
                margin = {g['id']: ratings.expected_margin(fit, g['home'], g['away'], g['neutral']) for g in left}
                variants = [(label, {t: v[1] for t, v in fit['teams'].items()})]
                if label == 'ratings, scores + spreads':
                    variants.append((label + ', strength fixed', {}))
            else:  # a probability-only model: the margin that gives the same probability, strength taken as known
                margin = {g['id']: ratings.MARGIN_SD * inverse_normal_cdf(forecast[g['id']]) for g in left}
                variants = [(label, {})]
            rows = []
            for g in games:
                done = g['week'] < week
                if g['season'] != season or not g['regular'] or (done and g['id'] not in scores):
                    continue  # a cancelled game has no score and is not part of the season
                home_score, away_score = scores[g['id']] if done else (None, None)
                rows.append({'id': g['id'], 'homeId': g['home'], 'awayId': g['away'], 'completed': done,
                             'homeScore': home_score, 'awayScore': away_score,
                             'expectedHomeMargin': None if done else margin[g['id']]})
            for name, sd in variants:
                season_inputs.append({'model': name, 'season': season, 'asof': week, 'playoffTeams': 6 if season < 2020 else 7,
                                      'teams': teams_json(sd), 'games': rows})
        return on_snapshot

    results = {}
    for label, model in models.items():
        wants_season = label in ('coin flip', 'ratings, scores only', 'ratings, scores + spreads', 'old EPA model')
        results[label] = walk_forward(games, model, seasons, collect(label) if wants_season else None)
    baseline = results.get('old EPA model') or results['coin flip']
    base_name = 'old EPA model' if args.epa else 'coin flip'
    week_of = lambda r: (r['season'], r['week'])
    for split, years in SPLITS.items():
        print(f'\n== {split}: Brier score (lower is better). Difference is against the {base_name} on the same games, with a 95% range.')
        print(f'{"model":34s} {"next week":>9s} {"all left":>9s} {"log loss":>9s}   next-week difference          all-remaining difference')
        for label, rows in results.items():
            part = [r for r in rows if r['season'] in years]
            near = [r for r in part if r['week'] == r['asof']]
            base = [r for r in baseline if r['season'] in years]
            d0 = paired_difference(near, [r for r in base if r['week'] == r['asof']], week_of)
            d1 = paired_difference(part, base, week_of)
            text = lambda d: f'{d["diff"]:+.4f} [{d["low"]:+.4f}, {d["high"]:+.4f}]' if d else ''
            print(f'{label:34s} {brier(near):9.4f} {brier(part):9.4f} {log_loss(near):9.4f}   {text(d0):28s} {text(d1)}')
    for label in ('ratings, scores + spreads', 'ratings, scores only'):
        for scope in ('next week', 'all'):
            part = [r for r in results[label] if r['season'] in SPLITS['test 2019-24'] and (scope == 'all' or r['week'] == r['asof'])]
            print(f'\n== calibration, {label}, test 2019-24, {scope} games: forecast bin, games, mean forecast, home team won')
            for name, n, mean, won in calibration(part):
                print(f'   {name}  {n:6d}  {mean:.3f}  {won:.3f}')
    print('\n== Brier by how far ahead the game is, test 2019-24')
    for label, rows in results.items():
        part = [r for r in rows if r['season'] in SPLITS['test 2019-24']]
        cells = []
        for name in ('next week', '1-3 weeks', '4-8 weeks', '9+ weeks'):
            members = [r for r in part if horizon(r) == name]
            cells.append(f'{name} {brier(members):.4f}' if members else f'{name}   n/a ')
        print(f'   {label:34s} ' + '   '.join(cells))
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    (out / 'season-inputs.json').write_text(json.dumps(season_inputs))
    print(f'\nWrote {len(season_inputs)} season inputs to {out / "season-inputs.json"}')


def inverse_normal_cdf(p):
    """Bisection is plenty: this only converts a baseline probability to a margin."""
    low, high = -10.0, 10.0
    for _ in range(60):
        mid = (low + high) / 2
        low, high = (mid, high) if normal_cdf(mid) < p else (low, mid)
    return (low + high) / 2


def season_rows(odds, truth):
    """One row per (forecast, team, target) with the forecast probability and whether it happened."""
    rows = []
    for item in odds:
        real = truth[item['season']]
        for team in item['odds']:
            for target, field in (('playoff', 'playoffPct'), ('division', 'divisionPct'), ('oneSeed', 'oneSeedPct')):
                rows.append({'model': item['model'], 'season': item['season'], 'asof': item['asof'], 'id': f'{team["teamId"]}:{target}',
                             'target': target, 'p': team[field] / 100, 'y': 1.0 if team['teamId'] in real[target] else 0.0})
    return rows


def command_seasons(args):
    games = load_games(args.games)
    odds = json.loads((Path(args.out) / 'season-odds.json').read_text())
    truth = {season: season_truth(games, season) for season in sorted({item['season'] for item in odds})}
    rows = season_rows(odds, truth)
    models = sorted({r['model'] for r in rows})
    base_name = 'old EPA model' if 'old EPA model' in models else 'coin flip'
    clipped = lambda r: -math.log(min(0.999, max(0.001, r['p'] if r['y'] else 1 - r['p'])))
    for split, years in (('test 2019-24', range(2019, 2025)), ('holdout 2025', range(2025, 2026))):
        print(f'\n== {split}. Difference is log loss against the {base_name}; the 95% range resamples whole seasons.')
        for target in ('playoff', 'division', 'oneSeed'):
            print(f'  {target}')
            base = [r for r in rows if r['model'] == base_name and r['target'] == target and r['season'] in years]
            for model in models:
                part = [r for r in rows if r['model'] == model and r['target'] == target and r['season'] in years]
                if not part:
                    continue
                d = paired_difference(part, base, lambda r: r['season'], clipped)
                print(f'    {model:42s} Brier {brier(part):.4f}  log loss {sum(map(clipped, part)) / len(part):.4f}  '
                      f'diff {d["diff"]:+.4f} [{d["low"]:+.4f}, {d["high"]:+.4f}]  n={len(part)}')
    for model in models:
        part = [r for r in rows if r['model'] == model and r['target'] == 'playoff' and r['season'] in range(2019, 2025)]
        print(f'\n== playoff calibration, {model}, test 2019-24: forecast bin, team-weeks, mean forecast, made the playoffs')
        for name, n, mean, happened in calibration(part):
            print(f'   {name}  {n:5d}  {mean:.3f}  {happened:.3f}')


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('command', choices=['games', 'seasons'])
    parser.add_argument('--games', required=True, help='nflverse games.csv')
    parser.add_argument('--out', required=True, help='Working folder outside the repository')
    parser.add_argument('--epa', help='Optional per team-game EPA table (game_id, team, off_epa, off_plays, def_epa, def_plays) to score the old model')
    args = parser.parse_args()
    (command_games if args.command == 'games' else command_seasons)(args)


if __name__ == '__main__':
    main()
