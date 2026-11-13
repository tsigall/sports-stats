import json
import tempfile
import unittest
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
from update_nba_games import (build_game, candidates_from_scoreboard, check_not_shrinking, collect,
                              parse_summary, save_snapshot, season_for, season_months, validate_box)

ET = ZoneInfo('America/New_York')


def event(id='1', home='20', away='28', type_=2, completed=True, period=4, comp_type='STD',
          date='2026-11-13T00:00Z', neutral=False):
    return {'id': id, 'date': date, 'season': {'year': 2027, 'type': type_}, 'competitions': [{
        'type': {'id': '1', 'abbreviation': comp_type}, 'neutralSite': neutral,
        'status': {'period': period, 'type': {'completed': completed}},
        'competitors': [{'homeAway': 'home', 'team': {'id': home, 'abbreviation': 'H'}, 'score': '123'},
                        {'homeAway': 'away', 'team': {'id': away, 'abbreviation': 'A'}, 'score': '112'}]}]}


def stats(fg, fg3, ft, oreb, dreb, turnovers, total):
    return [{'name': 'fieldGoalsMade-fieldGoalsAttempted', 'displayValue': fg},
            {'name': 'threePointFieldGoalsMade-threePointFieldGoalsAttempted', 'displayValue': fg3},
            {'name': 'freeThrowsMade-freeThrowsAttempted', 'displayValue': ft},
            {'name': 'offensiveRebounds', 'displayValue': oreb},
            {'name': 'defensiveRebounds', 'displayValue': dreb},
            {'name': 'turnovers', 'displayValue': turnovers},
            {'name': 'totalTurnovers', 'displayValue': total}]


def summary(home_pts='123', away_pts='112'):
    # home: 2*(44-12) + 3*12 + 23 = 123; away: 2*(40-14) + 3*14 + 18 = 112
    return {'header': {'competitions': [{'competitors': [
                {'team': {'id': '20'}, 'score': home_pts}, {'team': {'id': '28'}, 'score': away_pts}]}]},
            'boxscore': {'teams': [
                {'team': {'id': '28'}, 'homeAway': 'away', 'statistics': stats('40-84', '14-37', '18-24', '6', '30', '3', '12')},
                {'team': {'id': '20'}, 'homeAway': 'home', 'statistics': stats('44-88', '12-30', '23-23', '9', '32', '1', '11')}]}}


class SeasonTests(unittest.TestCase):
    def test_season_for(self):
        self.assertEqual(season_for(datetime(2026, 10, 25, tzinfo=ET)), 2027)
        self.assertEqual(season_for(datetime(2027, 1, 5, tzinfo=ET)), 2027)
        self.assertEqual(season_for(datetime(2027, 7, 1, tzinfo=ET)), 2027)

    def test_months(self):
        self.assertEqual(season_months(datetime(2026, 11, 13, tzinfo=ET)), ['202610', '202611'])
        self.assertEqual(season_months(datetime(2027, 1, 2, tzinfo=ET)), ['202610', '202611', '202612', '202701'])
        self.assertEqual(season_months(datetime(2027, 4, 30, tzinfo=ET))[-1], '202704')
        self.assertEqual(season_months(datetime(2027, 7, 1, tzinfo=ET)), [])


class ScoreboardTests(unittest.TestCase):
    def test_filters(self):
        board = {'events': [
            event('1'),
            event('2', type_=1),
            event('3', completed=False),
            event('4', home='-1', away='-2'),
            event('5', comp_type='CC', neutral=True),
            event('6', comp_type='STD', neutral=True, period=6),
            event('1')]}
        found = candidates_from_scoreboard(board)
        self.assertEqual(sorted(found), ['1', '6'])
        self.assertEqual(found['6']['periods'], 6)
        self.assertTrue(found['6']['neutral'])
        self.assertEqual((found['1']['home'], found['1']['away']), ('20', '28'))

    def test_playoff_excluded(self):
        self.assertEqual(candidates_from_scoreboard({'events': [event('9', type_=3)]}), {})


class SummaryTests(unittest.TestCase):
    def test_parse(self):
        boxes = parse_summary(summary())
        self.assertEqual(boxes['20'], {'id': '20', 'pts': 123, 'fgm': 44, 'fga': 88, 'fg3m': 12, 'fg3a': 30,
                                       'ftm': 23, 'fta': 23, 'oreb': 9, 'dreb': 32, 'tov': 11})
        self.assertEqual(boxes['28']['tov'], 12)  # totalTurnovers (the turnovers stat says 3)
        self.assertEqual(boxes['28']['fg3a'], 37)

    def test_build_game_ot(self):
        candidate = candidates_from_scoreboard({'events': [event('7', period=6)]})['7']
        game = build_game(candidate, summary())
        self.assertEqual(game['periods'], 6)
        self.assertEqual(game['home']['id'], '20')
        self.assertEqual(game['away']['pts'], 112)

    def test_validation(self):
        good = parse_summary(summary())['20']
        self.assertIsNone(validate_box(good))
        self.assertIsNotNone(validate_box(dict(good, pts=124)))
        self.assertIsNotNone(validate_box(dict(good, fgm=90)))
        self.assertIsNotNone(validate_box(dict(good, fg3m=50)))
        self.assertIsNotNone(validate_box(dict(good, ftm=30)))
        self.assertIsNotNone(validate_box(dict(good, oreb=-1)))
        broken = {k: v for k, v in good.items() if k != 'tov'}
        self.assertIsNotNone(validate_box(broken))


class CollectTests(unittest.TestCase):
    NOW = datetime(2026, 11, 13, 10, tzinfo=ET)

    def getter(self, board, summaries, calls):
        def get(url):
            calls.append(url)
            if '/scoreboard' in url:
                return board
            game_id = url.split('event=')[1]
            if game_id not in summaries:
                raise RuntimeError('boom')
            return summaries[game_id]
        return get

    def test_collect_skips_invalid_and_failed(self):
        board = {'events': [event('1'), event('2'), event('3')]}
        calls = []
        snapshot, requests = collect(self.NOW, None, self.getter(board, {'1': summary(), '2': summary('999')}, calls),
                                     pause=lambda s: None)
        self.assertEqual(requests, 3)
        self.assertEqual([g['id'] for g in snapshot['games']], ['1'])
        self.assertEqual(snapshot['skipped'], ['2', '3'])
        self.assertEqual(snapshot['seasonLabel'], '2026-27')
        self.assertEqual(snapshot['lastGameDate'], '2026-11-12')

    def test_incremental_and_unchanged(self):
        board = {'events': [event('1'), event('2')]}
        calls = []
        get = self.getter(board, {'1': summary(), '2': summary()}, calls)
        first, _ = collect(self.NOW, None, get, pause=lambda s: None)
        calls.clear()
        second, requests = collect(self.NOW, first, get, pause=lambda s: None)
        self.assertEqual(requests, 0)
        self.assertFalse([c for c in calls if '/summary' in c])
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'nba-games.json'
            self.assertTrue(save_snapshot(first, path))
            before = path.read_bytes()
            self.assertEqual(json.loads(before.decode())['games'][0]['id'], '1')
            self.assertEqual(before.count(b'\n'), 13)  # 7 header lines, games key, 2 games, 2 closers
            self.assertFalse(save_snapshot(second, path))
            self.assertEqual(path.read_bytes(), before)

    def test_new_season_starts_fresh(self):
        old = {'season': 2026, 'games': [{'id': '99'}]}
        snapshot, requests = collect(self.NOW, old, self.getter({'events': []}, {}, []), pause=lambda s: None)
        self.assertEqual(snapshot['games'], [])

    def test_off_season_is_noop(self):
        snapshot, requests = collect(datetime(2027, 7, 1, tzinfo=ET), None, None)
        self.assertIsNone(snapshot)
        self.assertEqual(requests, 0)

    def test_never_shrink(self):
        stored = {'season': 2027, 'games': [{'id': '1'}, {'id': '2'}]}
        with self.assertRaises(ValueError):
            check_not_shrinking(stored, [{'id': '1'}])
        check_not_shrinking(stored, [{'id': '1'}, {'id': '2'}])
        check_not_shrinking(None, [])

    def test_scoreboard_failure_raises(self):
        def get(url):
            raise RuntimeError('down')
        with self.assertRaises(RuntimeError):
            collect(self.NOW, None, get, pause=lambda s: None)


if __name__ == '__main__':
    unittest.main()
