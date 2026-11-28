import math
import random
import unittest
from nfl_postgame import fit, home_win_probability, labeled_games, score
from test_nfl_epa import end, play


def summary(margin, neutral=False):
    return {'neutral': neutral, 'homeEpa': margin, 'awayEpa': 0.0, 'homeSuccess': 0.5, 'awaySuccess': 0.5}


class PostgameTests(unittest.TestCase):
    def test_fit_recovers_known_coefficients(self):
        rng = random.Random(1)
        truth = {'home': 0.4, 'epaMargin': 20.0}
        games = []
        for _ in range(4000):
            game = summary(rng.gauss(0, 0.15), neutral=rng.random() < 0.1)
            games.append((game, 1.0 if rng.random() < home_win_probability(truth, game) else 0.0))
        fitted = fit(games)
        self.assertAlmostEqual(fitted['home'], 0.4, delta=0.15)
        self.assertAlmostEqual(fitted['epaMargin'], 20.0, delta=2.0)

    def test_neutral_site_is_symmetric_and_home_field_counts_elsewhere(self):
        model = {'home': 0.85, 'epaMargin': 25.0}
        self.assertAlmostEqual(home_win_probability(model, summary(0.0, neutral=True)), 0.5)
        self.assertAlmostEqual(home_win_probability(model, summary(0.1, neutral=True))
                               + home_win_probability(model, summary(-0.1, neutral=True)), 1.0)
        self.assertAlmostEqual(home_win_probability(model, summary(0.0)), 1 / (1 + math.exp(-0.85)))

    def test_labels_come_from_the_final_score_and_ties_are_dropped(self):
        def game(game_id, home_score, away_score):
            scores = {'home_score': home_score, 'away_score': away_score}
            return [play(game_id=game_id, **scores), play(game_id=game_id, play_id='2', posteam='MIA', defteam='BUF', **scores),
                    {**end(game_id), **scores}]
        labeled = labeled_games(game('win', '24', '20') + game('loss', '10', '13') + game('tie', '17', '17'), 2026)
        self.assertEqual([won for _, won in labeled], [0.0, 1.0])  # sorted by game id: loss, win

    def test_score_reports_calibration(self):
        model = {'home': 0.0, 'epaMargin': 10.0}
        result = score(model, [(summary(0.3), 1.0), (summary(-0.3), 0.0)])
        self.assertEqual(result['games'], 2)
        self.assertEqual(result['winnerPicked'], 1.0)
        self.assertEqual([b['games'] for b in result['calibration']], [1, 1])


if __name__ == '__main__':
    unittest.main()
