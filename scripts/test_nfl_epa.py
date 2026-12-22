import json
import tempfile
import unittest
from pathlib import Path
from update_nfl_epa import TEAMS, aggregate, aggregate_qbs, aggregate_scouting, load_prior, prior_from, save_snapshot


def play(**overrides):
    return dict(dict(season='2026', season_type='REG', game_id='g1', play_id='1',
                     game_date='2026-09-13', week='1', posteam='BUF', defteam='MIA',
                     epa='1', **{'pass': '1', 'rush': '0'}, qb_kneel='0', qb_spike='0',
                     two_point_attempt='0', play_deleted='0', desc='Pass', qb_dropback='1',
                     qb_epa='1', cpoe='', passer_id='00-1', passer='J.Allen', rusher_id='', air_yards='',
                     yards_gained='0', passing_yards='', pass_attempt='1', sack='0', interception='0',
                     pass_touchdown='0', home_team='BUF', away_team='MIA', location='Home', home_score='24', away_score='17'), **overrides)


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

    def test_game_summaries_use_eligible_plays_by_side(self):
        rows = [play(), play(play_id='2', epa='-1'), play(play_id='3', qb_kneel='1', epa='-5'),
                play(play_id='4', posteam='MIA', defteam='BUF', epa='0.5'), end(),
                play(game_id='g2', posteam='KC', defteam='BUF', home_team='KC', away_team='BUF', location='Neutral'),
                play(game_id='g2', play_id='2', posteam='BUF', defteam='KC', home_team='KC', away_team='BUF', location='Neutral'),
                end('g2'), play(game_id='g3', home_team='NYJ', away_team='NE', posteam='NYJ', defteam='NE'), end('g3'),
                play(game_id='live')]
        games = aggregate(rows, 2026)['games']
        self.assertEqual(sorted(games), ['g1', 'g2'])  # g3: the away team has no eligible play; live: unfinished
        self.assertEqual(games['g1'], {'week': 1, 'home': 'BUF', 'away': 'MIA', 'neutral': False, 'homeScore': 24, 'awayScore': 17,
                                       'homeEpa': 0.0, 'homeSuccess': 0.5, 'homePlays': 2,
                                       'awayEpa': 0.5, 'awaySuccess': 1.0, 'awayPlays': 1})
        self.assertTrue(games['g2']['neutral'])
        self.assertEqual((games['g2']['home'], games['g2']['homePlays']), ('KC', 1))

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

    def test_entering_ranks_use_earlier_weeks_once_teams_are_linked(self):
        order = sorted(TEAMS)
        def week_games(week, shift, strength):
            rows = []
            for i, home in enumerate(order):
                away = order[(i + shift) % 32]
                game = f'{week}_{home}_{away}'
                for off, defense in ((home, away), (away, home)):
                    rows.append(play(game_id=game, week=str(week), play_id=off, posteam=off, defteam=defense,
                                     epa=repr(strength(off) - strength(defense))))
                rows.append(end(game, str(week)))
            return rows
        alphabetical, reverse = (lambda t: -order.index(t) / 100), (lambda t: order.index(t) / 100)
        self.assertEqual(aggregate(week_games(1, 16, alphabetical), 2026)['enteringRanks'], {})  # 16 separate pairs
        rows = week_games(1, 1, alphabetical) + week_games(1, 2, alphabetical)
        before = aggregate(rows, 2026)['enteringRanks']
        self.assertEqual(before, {'2': {team: i + 1 for i, team in enumerate(order)}})
        after = aggregate(rows + week_games(2, 1, reverse) + week_games(2, 3, reverse) + week_games(2, 5, reverse), 2026)
        self.assertEqual(after['enteringRanks']['2'], before['2'])  # later results never change an earlier rank
        self.assertNotEqual(after['enteringRanks']['3'], before['2'])

    def test_starting_ratings_rank_every_week_and_fade_out(self):
        order = sorted(TEAMS)
        prior = {'season': 2025, 'mean': 0.02, 'teams': {t: {'offense': -order.index(t) / 100, 'defense': order.index(t) / 100} for t in order}}
        def season(weeks, strength):
            rows = []
            for week in range(1, weeks + 1):
                for i, home in enumerate(order):
                    away = order[(i + week) % 32]
                    for off, defense in ((home, away), (away, home)):
                        rows.append(play(game_id=f'{week}_{home}_{away}', week=str(week), play_id=off, posteam=off, defteam=defense,
                                         epa=repr(strength(off) - strength(defense))))
                    rows.append(end(f'{week}_{home}_{away}', str(week)))
            return rows
        reverse = lambda t: order.index(t) / 100
        rows = season(1, reverse)
        data = aggregate(rows, 2026, prior)
        # Before any game the ranks are last season's; one opposite result per team does not overturn them.
        self.assertEqual(data['enteringRanks']['1'], {team: i + 1 for i, team in enumerate(order)})
        self.assertEqual(set(data['enteringRanks']), {'1', '2'})
        # A team that has not played is rated from the start alone.
        opener = [play(), play(play_id='2', posteam='MIA', defteam='BUF', epa='0'), end()]
        self.assertIsNotNone(next(t for t in aggregate(opener, 2026, prior)['teams'] if t['team'] == 'KC')['adjNet'])
        # Each team plays two games per week here, so after week 5 the start no longer counts.
        rows = season(5, reverse)
        for with_prior, without in zip(aggregate(rows, 2026, prior)['teams'], aggregate(rows, 2026)['teams']):
            self.assertAlmostEqual(with_prior['adjNet'], without['adjNet'], places=9)

    def test_prior_is_relative_to_its_league_mean_and_reused(self):
        offense = {team: i / 100 for i, team in enumerate(sorted(TEAMS))}
        last = aggregate(round_robin(offense, dict.fromkeys(TEAMS, 0.0)), 2026)
        prior = prior_from(last)
        self.assertAlmostEqual(sum(t['offense'] for t in prior['teams'].values()), 0, places=9)
        self.assertAlmostEqual(prior['teams']['WAS']['offense'] - prior['teams']['ARI']['offense'], 0.31, places=9)
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'prior.json'
            path.write_text(json.dumps(prior))
            self.assertEqual(load_prior(2027, path), prior)  # same season: no download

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

    def test_scouting_rates_drives_and_sides(self):
        def snap(play_id, drive, result, **overrides):
            return play(**dict(dict(play_id=play_id, fixed_drive=drive, fixed_drive_result=result, yardline_100='50',
                                    third_down_converted='0', third_down_failed='0', no_huddle='0', rush_attempt='0',
                                    extra_point_result='', two_point_conv_result=''), **overrides))
        run = {'pass': '0', 'rush': '1', 'qb_dropback': '0', 'rush_attempt': '1'}
        rows = [
            # BUF: 25-yard completion, red-zone TD run, extra point: 7 points.
            snap('1', '1', 'Touchdown', pass_attempt='1', yards_gained='25', passing_yards='25', air_yards='12', epa='2'),
            snap('2', '1', 'Touchdown', yards_gained='5', yardline_100='5', epa='1', third_down_converted='1', **run),
            snap('3', '1', 'Touchdown', extra_point_result='good', **{'pass': '0'}),
            # BUF: sack, then an interception returned for a touchdown; the return team's extra point is not BUF's.
            snap('4', '2', 'Opp touchdown', sack='1', pass_attempt='1', yards_gained='-7', epa='-1', no_huddle='1'),
            snap('5', '2', 'Opp touchdown', pass_attempt='1', interception='1', air_yards='8', epa='-4', third_down_failed='1'),
            snap('6', '2', 'Opp touchdown', extra_point_result='good', **{'pass': '0'}),
            # MIA: field goal drive; a kneel-only drive does not count.
            snap('7', '3', 'Field goal', posteam='MIA', defteam='BUF', yards_gained='12', epa='0.5', yardline_100='15', **run),
            snap('8', '4', 'End of half', posteam='MIA', defteam='BUF', qb_kneel='1', **run),
            snap('end', '4', '', desc='END GAME', **{'pass': '0', 'qb_dropback': '0'}),
        ]
        data = aggregate_scouting(rows, aggregate(rows, 2026))
        teams = {t['team']: t for t in data['teams']}
        buf, mia = teams['BUF'], teams['MIA']
        self.assertEqual((buf['offense']['pointsPerDrive'], buf['offense']['turnoverRate'], buf['offense']['redZoneTd']), (3.5, 0.5, 1))
        self.assertEqual((mia['offense']['pointsPerDrive'], mia['offense']['redZoneTd']), (3, 0))
        self.assertEqual((buf['offense']['playsPerGame'], buf['offense']['dropbackRate'], buf['offense']['noHuddle']), (4, 0.75, 0.25))
        self.assertEqual((buf['offense']['explosive'], mia['offense']['explosive']), (0.25, 1))
        self.assertAlmostEqual(buf['offense']['anya'], (25 - 45 - 7) / 3)
        self.assertAlmostEqual(buf['offense']['sackRate'], 1 / 3)
        self.assertEqual((buf['offense']['intRate'], buf['offense']['adot'], buf['offense']['rushYards']), (0.5, 10, 5))
        self.assertEqual((buf['offense']['thirdDown'], buf['offense']['passSuccess'], buf['offense']['rushSuccess']), (0.5, 1 / 3, 1))
        # One team's offense is the other's defense.
        rates = [key for key in buf['offense'] if key not in ('epa', 'passEpa', 'rushEpa', 'opponents')]
        self.assertEqual({k: mia['defense'][k] for k in rates}, {k: buf['offense'][k] for k in rates})
        self.assertIsNone(buf['offense']['passEpa'])  # two teams are not enough to adjust
        self.assertIsNone(teams['KC']['offense']['success'])
        self.assertAlmostEqual(data['average']['pointsPerDrive'], 10 / 3)

    def test_qb_dropbacks_threshold_and_team(self):
        rows = [play(play_id=f'a{i}', qb_epa='0.5' if i % 3 else '-0.4', cpoe='10' if i % 2 else 'NA') for i in range(14)]
        rows += [play(game_id='g2', week='2', play_id=f'b{i}', posteam='KC', defteam='MIA', qb_epa='0.2', cpoe='')
                 for i in range(16)]
        rows += [play(play_id='bench', passer_id='00-2', passer='M.Backup'),
                 play(play_id='run', qb_dropback='0', **{'pass': '0', 'rush': '1'}),
                 play(play_id='spike', qb_spike='1', qb_epa='-9'),
                 end(), end('g2', '2')]
        data = aggregate_qbs(rows, aggregate(rows, 2026))
        self.assertEqual(len(data['qbs']), 1)  # the one-dropback backup is not listed
        qb = data['qbs'][0]
        self.assertTrue(qb['qualified'])  # 30 dropbacks; listed team KC played one game
        self.assertEqual((qb['id'], qb['name'], qb['team'], qb['dropbacks'], qb['games']), ('00-1', 'J.Allen', 'KC', 30, 2))
        self.assertAlmostEqual(qb['epa'], (9 * 0.5 - 5 * 0.4 + 16 * 0.2) / 30)
        self.assertAlmostEqual(qb['success'], 25 / 30)
        self.assertEqual(qb['cpoe'], 10)

    def test_qb_listed_below_the_qualifying_minimum(self):
        rows = [play(play_id=f'a{i}') for i in range(20)]
        rows += [play(game_id='g2', week='2', play_id='other', passer_id='00-2', passer='M.Backup'), end(), end('g2', '2')]
        qb, = aggregate_qbs(rows, aggregate(rows, 2026))['qbs']
        self.assertEqual((qb['id'], qb['dropbacks'], qb['qualified']), ('00-1', 20, False))  # BUF played two games
        self.assertIsNone(qb['recentEpa'])

    def test_qb_passing_rushing_and_form(self):
        rows = []
        for week in range(1, 5):
            game = f'g{week}'
            rows += [play(game_id=game, week=str(week), play_id=f'p{i}', qb_epa='0.1' if week == 1 else '0.4',
                          passing_yards='10', yards_gained='10', air_yards='8') for i in range(6)]
            rows.append(end(game, str(week)))
        rows += [play(play_id='td', passing_yards='30', air_yards='20', pass_touchdown='1'),
                 play(play_id='int', interception='1', air_yards='NA', qb_epa='-3'),
                 play(play_id='sack', sack='1', yards_gained='-7', qb_epa='-1'),
                 play(play_id='scramble', pass_attempt='0', yards_gained='9', qb_epa='0.8', **{'pass': '0', 'rush': '1'}),
                 play(play_id='keeper', qb_dropback='0', rusher_id='00-1', qb_epa='0.5', **{'pass': '0', 'rush': '1'}),
                 play(play_id='rb', qb_dropback='0', rusher_id='00-9', qb_epa='5', **{'pass': '0', 'rush': '1'}),
                 play(play_id='kneel', qb_dropback='0', rusher_id='00-1', qb_kneel='1', qb_epa='-1', **{'pass': '0', 'rush': '1'})]
        qb, = aggregate_qbs(rows, aggregate(rows, 2026))['qbs']
        self.assertEqual((qb['dropbacks'], qb['tds'], qb['ints'], qb['games']), (28, 1, 1, 4))
        self.assertAlmostEqual(qb['adot'], (24 * 8 + 20) / 25)
        self.assertAlmostEqual(qb['anya'], (270 + 20 - 45 - 7) / 27)  # 26 attempts + 1 sack
        self.assertAlmostEqual(qb['sackRate'], 1 / 28)
        self.assertAlmostEqual(qb['intRate'], 1 / 26)
        self.assertAlmostEqual(qb['rushEpa'], 1.3)  # scramble + keeper; no kneel, no running back
        dropback_epa = 6 * 0.1 + 18 * 0.4 + 1 - 3 - 1 + 0.8
        self.assertAlmostEqual(qb['totalEpa'], dropback_epa + 0.5)
        self.assertAlmostEqual(qb['recentEpa'], 0.4)  # weeks 2-4 only
        self.assertAlmostEqual(qb['adjEpa'], qb['epa'])  # one passer, one defense: nothing to adjust

    def test_qb_adjusted_epa_credits_a_tough_defense(self):
        rows = []
        for week, (qb_id, defense, epa) in enumerate([('00-1', 'MIA', '0.1'), ('00-2', 'MIA', '0.1'), ('00-2', 'NYJ', '0.5'), ('00-3', 'NYJ', '0.5')], 1):
            game = f'g{week}'
            rows += [play(game_id=game, week=str(week), play_id=f'p{i}', passer_id=qb_id, passer=qb_id,
                          posteam={'00-1': 'BUF', '00-2': 'KC', '00-3': 'DEN'}[qb_id], defteam=defense, qb_epa=epa) for i in range(20)]
            rows.append(end(game, str(week)))
        qbs = {q['id']: q for q in aggregate_qbs(rows, aggregate(rows, 2026))['qbs']}
        self.assertAlmostEqual(qbs['00-1']['epa'], 0.1)
        # All three passers were equally good; only the defenses differed.
        self.assertAlmostEqual(qbs['00-1']['adjEpa'], qbs['00-3']['adjEpa'], places=6)
        self.assertGreater(qbs['00-1']['adjEpa'], qbs['00-1']['epa'])

    def test_qb_recent_epa_is_adjusted_for_the_defenses_faced(self):
        # MIA allows 0.4 less per dropback than NYJ; 00-1 is equally good all season but faced MIA lately.
        rows = []
        games = [('00-1', 'NYJ', '0.5'), ('00-1', 'MIA', '0.1'), ('00-1', 'MIA', '0.1'), ('00-1', 'MIA', '0.1'), ('00-2', 'NYJ', '0.5'), ('00-2', 'MIA', '0.1')]
        for week, (qb_id, defense, epa) in enumerate(games, 1):
            game = f'g{week}'
            rows += [play(game_id=game, week=str(week), play_id=f'p{i}', passer_id=qb_id, passer=qb_id,
                          posteam='BUF' if qb_id == '00-1' else 'KC', defteam=defense, qb_epa=epa) for i in range(20)]
            rows.append(end(game, str(week)))
        qbs = {q['id']: q for q in aggregate_qbs(rows, aggregate(rows, 2026))['qbs']}
        self.assertAlmostEqual(qbs['00-1']['recentEpa'], qbs['00-1']['adjEpa'], places=6)
        self.assertGreater(qbs['00-1']['recentEpa'], 0.1)
        self.assertIsNone(qbs['00-2']['recentEpa'])

    def test_qb_missing_cpoe_is_none_and_bad_epa_fails(self):
        rows = [play(play_id=str(i)) for i in range(20)] + [end()]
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
