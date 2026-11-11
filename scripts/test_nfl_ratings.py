import json
import math
import tempfile
import unittest
from pathlib import Path

import nfl_backtest as backtest
import update_nfl_ratings as ratings
from update_nfl_ratings import TEAMS, fit_ratings, home_win_probability, parse_games, save_snapshot, solve


def game(season, week, home, away, margin=None, line=None, neutral=False, regular=True, game_id=None):
    return {'id': game_id or f'{season}_{week}_{away}_{home}', 'season': season, 'week': week, 'regular': regular,
            'home': home, 'away': away, 'neutral': neutral, 'margin': margin, 'line': line, 'type': 'REG' if regular else 'WC'}


def round_robin(season, strength, home_field=2.0, weeks=31):
    """Every pair meets once, hosts alternate; the margin is exactly the strength difference plus home field."""
    games, teams = [], sorted(strength)
    for i, first in enumerate(teams):
        for j, second in enumerate(teams):
            if i < j:
                week = 1 + (i + j) % weeks
                home, away = (first, second) if (i + j) % 2 else (second, first)
                games.append(game(season, week, home, away, strength[home] - strength[away] + home_field))
    return games


class RatingsTest(unittest.TestCase):
    def test_solve_inverts_a_small_system(self):
        inverse, solution = solve([[4.0, 1.0], [1.0, 3.0]], [1.0, 2.0])
        self.assertAlmostEqual(solution[0], 1 / 11)
        self.assertAlmostEqual(solution[1], 7 / 11)
        self.assertAlmostEqual(inverse[0][0], 3 / 11)
        with self.assertRaises(ValueError):
            solve([[1.0, 1.0], [1.0, 1.0]], [1.0, 1.0])

    def test_recovers_planted_strength_and_home_field(self):
        strength = {team: (i - 15.5) / 2 for i, team in enumerate(TEAMS)}
        fit = fit_ratings(round_robin(2024, strength), 2024, 32, use_lines=False)
        self.assertAlmostEqual(fit['homeField'], 2.0, delta=0.3)
        # Ratings are pulled a little toward zero by the prior, and keep the order.
        for team in ('ARI', 'DAL', 'WAS'):
            self.assertAlmostEqual(fit['teams'][team][0], strength[team], delta=1.5)
        ordered = sorted(TEAMS, key=lambda team: fit['teams'][team][0])
        self.assertEqual(ordered, sorted(TEAMS, key=lambda team: strength[team]))
        self.assertEqual(fit['results'], 496)
        self.assertEqual(fit['lines'], 0)

    def test_never_reads_the_forecast_week_or_later(self):
        strength = {team: (i % 7) - 3.0 for i, team in enumerate(TEAMS)}
        games = round_robin(2024, strength)
        before = fit_ratings(games, 2024, 10)
        changed = [dict(g, margin=-99.0, line=40.0) if g['week'] > 10 else dict(g, margin=-99.0) if g['week'] == 10 else g for g in games]
        changed.append(game(2024, 20, 'BUF', 'KC', 50.0, 20.0, regular=False))  # a playoff game of the same season
        changed.append(game(2025, 1, 'BUF', 'KC', 50.0, 20.0))
        self.assertEqual(fit_ratings(changed, 2024, 10), before)

    def test_coming_week_spread_counts_only_before_the_game_is_played(self):
        games = [game(2024, 1, 'BUF', 'KC', 3.0), game(2024, 2, 'BUF', 'MIA', None, 10.0)]
        with_line = fit_ratings(games, 2024, 2)
        without = fit_ratings(games, 2024, 2, use_lines=False)
        self.assertEqual((with_line['lines'], without['lines']), (1, 0))
        self.assertGreater(with_line['teams']['BUF'][0], without['teams']['BUF'][0])
        self.assertLess(with_line['teams']['MIA'][0], 0)
        # A spread two weeks ahead is not visible yet.
        self.assertEqual(fit_ratings(games, 2024, 1)['lines'], 0)

    def test_uncertainty_shrinks_with_evidence_and_starts_at_the_prior(self):
        empty = fit_ratings([], 2024, 1)
        self.assertAlmostEqual(empty['teams']['BUF'][1], ratings.PRIOR_SD)
        self.assertAlmostEqual(empty['teams']['BUF'][0], 0.0)
        games = round_robin(2024, {team: 0.0 for team in TEAMS})
        self.assertLess(fit_ratings(games, 2024, 32)['teams']['BUF'][1], fit_ratings(games, 2024, 5)['teams']['BUF'][1])

    def test_old_games_count_less_and_neutral_sites_have_no_home_field(self):
        recent = fit_ratings([game(2024, 9, 'BUF', 'KC', 14.0)], 2024, 10, use_lines=False)['teams']['BUF'][0]
        last_year = fit_ratings([game(2023, 9, 'BUF', 'KC', 14.0)], 2024, 10, use_lines=False)['teams']['BUF'][0]
        self.assertGreater(recent, last_year)
        self.assertGreater(last_year, 0)
        long_ago = fit_ratings([game(2019, 9, 'BUF', 'KC', 14.0)], 2024, 10, use_lines=False)
        self.assertEqual(long_ago['results'], 0)
        neutral = fit_ratings([game(2024, w, 'BUF', 'KC', 7.0, neutral=True) for w in range(1, 6)], 2024, 6, use_lines=False)
        self.assertAlmostEqual(neutral['homeField'], 0.0, places=6)
        fit = fit_ratings(round_robin(2024, {team: 0.0 for team in TEAMS}), 2024, 32, use_lines=False)
        self.assertGreater(home_win_probability(fit, 'BUF', 'KC', False), 0.5)
        self.assertAlmostEqual(home_win_probability(fit, 'BUF', 'KC', True), 0.5, places=6)

    def test_parse_games_maps_old_codes_and_keeps_missing_values_missing(self):
        row = dict(game_id='g1', season='2019', game_type='REG', week='3', away_team='OAK', home_team='SD',
                   away_score='', home_score='', location='Neutral', spread_line='NA')
        parsed = parse_games([row, dict(row, game_id='g2', away_score='10', home_score='17', spread_line='-2.5', location='Home')])
        self.assertEqual((parsed[0]['home'], parsed[0]['away'], parsed[0]['margin'], parsed[0]['line'], parsed[0]['neutral']), ('LAC', 'LV', None, None, True))
        self.assertEqual((parsed[1]['margin'], parsed[1]['line'], parsed[1]['neutral']), (7.0, -2.5, False))
        with self.assertRaises(ValueError):
            parse_games([row, row])
        with self.assertRaises(ValueError):
            parse_games([dict(row, home_score='7')])

    def test_snapshot_is_for_the_first_unplayed_week_and_is_not_rewritten_when_unchanged(self):
        games = [game(2024, 1, 'BUF', 'KC', 3.0), game(2024, 2, 'BUF', 'MIA', None, 4.0), game(2024, 3, 'KC', 'MIA')]
        snapshot = ratings.build_snapshot(games, 2024)
        self.assertEqual((snapshot['week'], snapshot['completedGames'], snapshot['lines']), (2, 1, 1))
        self.assertEqual(len(snapshot['teams']), 32)
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'ratings.json'
            self.assertTrue(save_snapshot(dict(snapshot), path))
            stamp = json.loads(path.read_text())['generatedAt']
            self.assertFalse(save_snapshot(dict(snapshot), path))
            self.assertEqual(json.loads(path.read_text())['generatedAt'], stamp)
            with self.assertRaises(ValueError):
                save_snapshot(dict(snapshot, completedGames=0), path)
        with self.assertRaises(ValueError):
            ratings.build_snapshot(games, 2030)


class BacktestTest(unittest.TestCase):
    def test_snapshot_hides_later_results_and_lines(self):
        games = [game(2023, 18, 'BUF', 'KC', 3.0, 1.0), game(2024, 1, 'BUF', 'KC', 3.0, 1.0), game(2024, 2, 'BUF', 'MIA', 7.0, 4.0),
                 game(2024, 3, 'KC', 'MIA', -3.0, 2.0), game(2024, 19, 'KC', 'MIA', 1.0, 2.0, regular=False), game(2025, 1, 'KC', 'MIA', 1.0, 2.0)]
        known = {g['id']: g for g in backtest.snapshot_games(games, 2024, 2)}
        self.assertEqual(len(known), 4)  # the same season's playoff game and the next season are gone
        self.assertEqual((known['2024_1_KC_BUF']['margin'], known['2024_1_KC_BUF']['line']), (3.0, 1.0))
        self.assertEqual((known['2024_2_MIA_BUF']['margin'], known['2024_2_MIA_BUF']['line']), (None, 4.0))
        self.assertEqual((known['2024_3_MIA_KC']['margin'], known['2024_3_MIA_KC']['line']), (None, None))
        self.assertEqual(games[2]['margin'], 7.0)  # the source is not changed

    def test_walk_forward_scores_each_remaining_game_and_skips_ties(self):
        games = [game(2024, 1, 'BUF', 'KC', 3.0), game(2024, 2, 'BUF', 'MIA', -7.0), game(2024, 2, 'KC', 'NE', 0.0)]
        seen = []

        def model(known, season, week, extra=None):
            seen.append([g['margin'] for g in known if g['week'] >= week])
            return {g['id']: 0.8 for g in backtest.remaining(known, season, week)}

        rows = backtest.walk_forward(games, model, [2024])
        self.assertTrue(all(value is None for snapshot in seen for value in snapshot))
        self.assertEqual([(r['asof'], r['week'], r['y']) for r in rows], [(1, 1, 1.0), (1, 2, 0.0), (2, 2, 0.0)])
        self.assertAlmostEqual(backtest.brier(rows), (0.04 + 0.64 + 0.64) / 3)
        self.assertAlmostEqual(backtest.log_loss(rows), -(math.log(0.8) + 2 * math.log(0.2)) / 3)
        self.assertEqual(backtest.horizon(rows[1]), '1-3 weeks')

    def test_calibration_and_paired_difference(self):
        rows = [{'season': 2024, 'asof': 1, 'week': 1, 'id': str(i), 'p': 0.75, 'y': float(i < 3)} for i in range(4)]
        self.assertEqual(backtest.calibration(rows), [('0.7-0.8', 4, 0.75, 0.75)])
        coin = [dict(r, p=0.5) for r in rows] + [dict(rows[0], id='only-in-b')]
        result = backtest.paired_difference(rows, coin, lambda r: r['id'])
        self.assertEqual(result['n'], 4)
        self.assertAlmostEqual(result['diff'], (3 * 0.0625 + 0.5625) / 4 - 0.25)
        self.assertLessEqual(result['low'], result['diff'])
        self.assertGreaterEqual(result['high'], result['diff'])
        self.assertEqual(backtest.paired_difference(rows, coin, lambda r: r['id']), result)  # seeded
        self.assertIsNone(backtest.paired_difference(rows, [], lambda r: r['id']))

    def test_reference_models_and_inverse_normal(self):
        known = [game(2023, 1, 'BUF', 'KC', 3.0), game(2023, 2, 'KC', 'BUF', -3.0), game(2024, 1, 'BUF', 'KC', None, 6.75), game(2024, 1, 'MIA', 'NE', None, None, neutral=True)]
        self.assertEqual(backtest.model_coin(known, 2024, 1), {'2024_1_KC_BUF': 0.5, '2024_1_NE_MIA': 0.5})
        self.assertEqual(backtest.model_home(known, 2024, 1), {'2024_1_KC_BUF': 0.5, '2024_1_NE_MIA': 0.5})
        self.assertEqual(list(backtest.model_market(known, 2024, 1)), ['2024_1_KC_BUF'])
        self.assertAlmostEqual(backtest.model_market(known, 2024, 1)['2024_1_KC_BUF'], backtest.normal_cdf(0.5))
        self.assertAlmostEqual(backtest.inverse_normal_cdf(backtest.normal_cdf(0.7)), 0.7, places=6)
        epa = backtest.model_epa_baseline({('2024_1_KC_BUF', 'BUF'): (10.0, 50.0, -5.0, 50.0), ('2024_1_KC_BUF', 'KC'): (-5.0, 50.0, 10.0, 50.0)})
        played = [game(2024, 1, 'BUF', 'KC', 7.0), game(2024, 2, 'BUF', 'KC'), game(2024, 2, 'MIA', 'NE')]
        self.assertEqual(list(epa(played, 2024, 2)), ['2024_2_KC_BUF'])  # no forecast for teams that have not played
        self.assertAlmostEqual(epa(played, 2024, 2)['2024_2_KC_BUF'], 1 / (1 + math.exp(-(0.17 + 4 * 0.6))))

    def test_season_truth_from_the_bracket(self):
        def post(kind, home, away):
            return dict(game(2024, 19, home, away, 3.0, regular=False, game_id=f'{kind}{home}{away}'), type=kind)
        afc = ['KC', 'BUF', 'BAL', 'HOU', 'LAC', 'PIT', 'DEN']
        nfc = ['DET', 'PHI', 'TB', 'LA', 'MIN', 'WAS', 'GB']
        games = []
        for seeds in (afc, nfc):
            games += [post('WC', seeds[1], seeds[6]), post('WC', seeds[2], seeds[5]), post('WC', seeds[3], seeds[4]),
                      post('DIV', seeds[0], seeds[3]), post('DIV', seeds[1], seeds[2])]
        truth = backtest.season_truth(games, 2024)
        self.assertEqual(truth['oneSeed'], {'KC', 'DET'})
        self.assertEqual(truth['division'], {'KC', 'BUF', 'BAL', 'HOU', 'DET', 'PHI', 'TB', 'LA'})
        self.assertEqual(len(truth['playoff']), 14)
        rows = backtest.season_rows([{'model': 'm', 'season': 2024, 'asof': 4, 'odds': [
            {'teamId': 'KC', 'playoffPct': 90, 'divisionPct': 80, 'oneSeedPct': 40}, {'teamId': 'NYJ', 'playoffPct': 10, 'divisionPct': 5, 'oneSeedPct': 0}]}], {2024: truth})
        self.assertEqual([(r['p'], r['y']) for r in rows], [(0.9, 1.0), (0.8, 1.0), (0.4, 1.0), (0.1, 0.0), (0.05, 0.0), (0.0, 0.0)])
        with self.assertRaises(ValueError):
            backtest.season_truth(games[:3], 2024)


if __name__ == '__main__':
    unittest.main()
