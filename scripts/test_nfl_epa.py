import json
import tempfile
import unittest
from pathlib import Path
from update_nfl_epa import aggregate, aggregate_qbs, save_snapshot


def play(**overrides):
    return dict(dict(season='2026', season_type='REG', game_id='g1', play_id='1',
                     game_date='2026-09-13', week='1', posteam='BUF', defteam='MIA',
                     epa='1', **{'pass': '1', 'rush': '0'}, qb_kneel='0', qb_spike='0',
                     two_point_attempt='0', play_deleted='0', desc='Pass', qb_dropback='1',
                     qb_epa='1', cpoe='', passer_id='00-1', passer='J.Allen'), **overrides)


def end(game_id='g1', week='1'):
    return play(game_id=game_id, week=week, play_id='end', desc='END GAME', qb_dropback='0', **{'pass': '0'})


def round_robin(offense, defense, mean=0.05):
    """One play per offense per game; EPA = mean + offense effect + defense effect."""
    rows, teams = [], sorted(offense)
    for i, home in enumerate(teams):
        for away in teams[i + 1:]:
            game = f'{home}_{away}'
            for off, defense_team in ((home, away), (away, home)):
                rows.append(play(game_id=game, play_id=off, posteam=off, defteam=defense_team,
                                 epa=repr(mean + offense[off] + defense[defense_team])))
            rows.append(end(game))
    return rows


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

    def test_opponent_adjustment_recovers_additive_strengths(self):
        offense = {'BUF': 0.3, 'MIA': -0.1, 'NYJ': -0.2, 'NE': 0.0}
        defense = {'BUF': -0.2, 'MIA': 0.1, 'NYJ': 0.2, 'NE': -0.1}
        teams = {t['team']: t for t in aggregate(round_robin(offense, defense), 2026)['teams']}
        for team in offense:
            self.assertAlmostEqual(teams[team]['adjOffense'], 0.05 + offense[team], places=9)
            self.assertAlmostEqual(teams[team]['adjDefense'], 0.05 + defense[team], places=9)
            self.assertAlmostEqual(teams[team]['adjNet'], offense[team] - defense[team], places=9)
        # BUF faced defenses that were worse than average on balance, so its raw offense flatters it.
        self.assertGreater(teams['BUF']['offense'], teams['BUF']['adjOffense'])
        # NYJ's defense faced the best offense (BUF), so raw EPA allowed overstates how bad it is.
        self.assertGreater(teams['NYJ']['defense'], teams['NYJ']['adjDefense'])
        self.assertIsNone(teams['KC']['adjOffense'])
        self.assertIsNone(teams['KC']['adjNet'])

    def test_adjustment_is_play_weighted_and_league_centered(self):
        rows = round_robin({'BUF': 0.1, 'MIA': 0.0, 'NYJ': -0.1}, {'BUF': 0.0, 'MIA': 0.1, 'NYJ': -0.1})
        rows += [play(game_id='MIA_NYJ', play_id=f'x{i}', posteam='MIA', defteam='NYJ', epa='0.4') for i in range(5)]
        teams = [t for t in aggregate(rows, 2026)['teams'] if t['offPlays']]
        raw = sum(t['offense'] * t['offPlays'] for t in teams) / sum(t['offPlays'] for t in teams)
        adjusted = sum(t['adjOffense'] * t['offPlays'] for t in teams) / sum(t['offPlays'] for t in teams)
        allowed = sum(t['adjDefense'] * t['defPlays'] for t in teams) / sum(t['defPlays'] for t in teams)
        self.assertAlmostEqual(adjusted, raw, places=9)
        self.assertAlmostEqual(allowed, raw, places=9)
        self.assertEqual(aggregate(rows, 2026), aggregate(list(reversed(rows)), 2026))

    def test_qb_dropbacks_threshold_and_team(self):
        rows = [play(play_id=f'a{i}', qb_epa='0.5' if i % 3 else '-0.4', cpoe='10' if i % 2 else 'NA') for i in range(14)]
        rows += [play(game_id='g2', week='2', play_id=f'b{i}', posteam='KC', defteam='MIA', qb_epa='0.2', cpoe='')
                 for i in range(16)]
        rows += [play(play_id='bench', passer_id='00-2', passer='M.Backup'),
                 play(play_id='run', qb_dropback='0', **{'pass': '0', 'rush': '1'}),
                 play(play_id='spike', qb_spike='1', qb_epa='-9'),
                 end(), end('g2', '2')]
        data = aggregate_qbs(rows, aggregate(rows, 2026))
        self.assertEqual(data['minDropbacks'], 30)  # MIA played two games
        self.assertEqual(len(data['qbs']), 1)
        qb = data['qbs'][0]
        self.assertEqual((qb['id'], qb['name'], qb['team'], qb['dropbacks'], qb['games']), ('00-1', 'J.Allen', 'KC', 30, 2))
        self.assertAlmostEqual(qb['epa'], (9 * 0.5 - 5 * 0.4 + 16 * 0.2) / 30)
        self.assertAlmostEqual(qb['success'], 25 / 30)
        self.assertEqual(qb['cpoe'], 10)

    def test_qb_missing_cpoe_is_none_and_bad_epa_fails(self):
        rows = [play(play_id=str(i)) for i in range(15)] + [end()]
        self.assertIsNone(aggregate_qbs(rows, aggregate(rows, 2026))['qbs'][0]['cpoe'])
        bad = rows + [play(play_id='bad', qb_epa='NA')]
        with self.assertRaises(ValueError):
            aggregate_qbs(bad, aggregate(rows, 2026))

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
