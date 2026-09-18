import json
import tempfile
import unittest
from pathlib import Path
from update_nfl_epa import aggregate, save_snapshot


def play(**overrides):
    return dict(dict(season='2026', season_type='REG', game_id='g1', play_id='1',
                     game_date='2026-09-13', week='1', posteam='BUF', defteam='MIA',
                     epa='1', **{'pass': '1', 'rush': '0'}, qb_kneel='0', qb_spike='0',
                     two_point_attempt='0', play_deleted='0', desc='Pass'), **overrides)


def end():
    return play(play_id='end', desc='END GAME', **{'pass': '0'})


class EpaTests(unittest.TestCase):
    def test_weighting_sign_and_success(self):
        rows = [play(), play(play_id='2', epa='-1'), play(play_id='3', epa='0'),
                play(play_id='4', posteam='MIA', defteam='BUF', epa='-0.5'), end()]
        teams = {t['team']: t for t in aggregate(rows, 2026)['teams']}
        self.assertEqual(teams['BUF']['offense'], 0)
        self.assertEqual(teams['BUF']['defense'], -0.5)
        self.assertEqual(teams['BUF']['net'], 0.5)
        self.assertAlmostEqual(teams['BUF']['offSuccess'], 1 / 3)
        self.assertIsNone(teams['KC']['net'])

    def test_filters_and_unfinished_games(self):
        rows = [play(), end()]
        for i, overrides in enumerate([{'qb_kneel': '1'}, {'qb_spike': '1'},
                                      {'two_point_attempt': '1'}, {'play_deleted': '1'},
                                      {'pass': '0', 'rush': '0'}, {'season_type': 'POST'},
                                      {'game_id': 'unfinished'}]):
            rows.append(play(**dict(overrides, play_id=str(i + 2))))
        team = next(t for t in aggregate(rows, 2026)['teams'] if t['team'] == 'BUF')
        self.assertEqual(team['offPlays'], 1)

    def test_sacks_scrambles_penalties_use_classification(self):
        rows = [play(desc='Sack'), play(play_id='2', desc='Scramble'),
                play(play_id='3', desc='Defensive pass interference'), end()]
        self.assertEqual(next(t for t in aggregate(rows, 2026)['teams'] if t['team'] == 'BUF')['offPlays'], 3)

    def test_bad_data_fails_closed(self):
        for rows in ([play()], [play(), play(), end()], [play(epa='NaN'), end()], [play(posteam='UNKNOWN'), end()]):
            with self.assertRaises(ValueError):
                aggregate(rows, 2026)

    def test_last_good_snapshot_and_unchanged_run(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / 'epa.json'
            data = aggregate([play(), end()], 2026)
            self.assertTrue(save_snapshot(dict(data), output))
            before = output.read_bytes()
            self.assertFalse(save_snapshot(dict(data), output))
            self.assertEqual(before, output.read_bytes())
            with self.assertRaises(ValueError):
                save_snapshot(dict(data, gameIds=[]), output)
            self.assertEqual(before, output.read_bytes())
            self.assertTrue(json.loads(before)['generatedAt'])


if __name__ == '__main__':
    unittest.main()
