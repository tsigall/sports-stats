"""Aggregate nflverse precomputed EPA; Python 3.9+, no external dependencies."""
import argparse
import csv
import gzip
import io
import json
import math
import os
from pathlib import Path
from datetime import datetime, timezone
from urllib.request import urlopen
from zoneinfo import ZoneInfo

SOURCE = 'https://github.com/nflverse/nflverse-data/releases/download/pbp/play_by_play_{}.csv.gz'
TEAMS = set('ARI ATL BAL BUF CAR CHI CIN CLE DAL DEN DET GB HOU IND JAX KC LA LAC LV MIA MIN NE NO NYG NYJ PHI PIT SEA SF TB TEN WAS'.split())
REQUIRED = set('season season_type game_id play_id game_date week posteam defteam epa pass rush qb_kneel qb_spike two_point_attempt play_deleted desc home_score away_score '
               'home_team away_team location'.split())
QB_REQUIRED = set('qb_dropback qb_epa cpoe passer_id passer rusher_id air_yards yards_gained passing_yards '
                  'pass_attempt sack interception pass_touchdown'.split())
SCOUTING_REQUIRED = set('yardline_100 fixed_drive fixed_drive_result third_down_converted third_down_failed no_huddle '
                        'extra_point_result two_point_conv_result rush_attempt'.split())
# A QB qualifies with this many dropbacks per game played by his listed team.
QB_DROPBACKS_PER_TEAM_GAME = 15
# Passers below this many dropbacks are left out entirely (trick plays, mop-up snaps).
QB_MIN_LISTED_DROPBACKS = 20
# Recent form: EPA per dropback over a QB's latest games; needs more games than this.
QB_FORM_GAMES = 3
# Team ratings start from this share of last season's, weighted like this many plays and
# fading to zero over this many games. Chosen on 2011-2018, tested on 2019-2025 (docs/nfl-epa.md).
PRIOR_OFFENSE_SHARE, PRIOR_DEFENSE_SHARE = 0.45, 0.30
PRIOR_PLAYS = 1000
PRIOR_GAMES = 10
ADJUST_TOLERANCE = 1e-12
ADJUST_MAX_ITERATIONS = 10000


def skipped(row):
    """Plays excluded from every EPA aggregate."""
    return row['play_deleted'] == '1' or row['qb_kneel'] == '1' or row['qb_spike'] == '1' or row['two_point_attempt'] == '1'


def opponent_adjust(matchups, league_mean, prior=None):
    """Opponent-adjusted offensive and defensive EPA/play.

    matchups: list of (offense, defense, plays, mean EPA/play) for one offense
    against one defense in one game. The model is
        game EPA/play = adjusted offense + adjusted defense allowed - league mean,
    fitted by play-weighted least squares. Alternating updates: each offense is
    re-estimated from its games after removing each opponent defense's
    above/below-average effect, then each defense from its games after removing
    each opponent offense's effect. The loop starts from raw values and stops
    when no value moves more than ADJUST_TOLERANCE. Finally each side is shifted
    so its play-weighted average equals the league mean.

    prior: optional {team: (offense, defense, plays)}, starting ratings that
    count as that many plays. Teams with a prior are rated before they play.
    """
    offense_games, defense_games = {}, {}
    for off, defense, plays, mean in matchups:
        offense_games.setdefault(off, []).append((defense, plays, mean))
        defense_games.setdefault(defense, []).append((off, plays, mean))

    prior = {team: start for team, start in (prior or {}).items() if start[2] > 0}
    for team in prior:
        offense_games.setdefault(team, [])
        defense_games.setdefault(team, [])

    def weighted(team, side, games, opponent):
        start = prior.get(team)
        weight = start[2] if start else 0
        total = math.fsum(plays for _, plays, _ in games) + weight
        return math.fsum([plays * (mean - (opponent[other] - league_mean)) for other, plays, mean in games]
                         + ([weight * start[side]] if start else [])) / total

    zero = {team: league_mean for team in set(offense_games) | set(defense_games)}
    adj_off = {team: weighted(team, 0, games, zero) for team, games in offense_games.items()}
    adj_def = {team: weighted(team, 1, games, zero) for team, games in defense_games.items()}
    for _ in range(ADJUST_MAX_ITERATIONS):
        new_off = {team: weighted(team, 0, games, adj_def) for team, games in offense_games.items()}
        new_def = {team: weighted(team, 1, games, new_off) for team, games in defense_games.items()}
        change = max(abs(new_off[t] - adj_off[t]) for t in adj_off)
        change = max(change, max(abs(new_def[t] - adj_def[t]) for t in adj_def))
        adj_off, adj_def = new_off, new_def
        if change < ADJUST_TOLERANCE:
            break
    else:
        raise ValueError('Opponent adjustment did not converge')

    def centered(values, games):
        plays = {team: math.fsum(p for _, p, _ in rows) for team, rows in games.items()}
        total = math.fsum(plays.values())
        shift = league_mean - math.fsum(values[t] * plays[t] for t in values) / total if total else 0.0
        return {t: v + shift for t, v in values.items()}

    return centered(adj_off, offense_games), centered(adj_def, defense_games)


def fit_adjusted(matchups, prior=None):
    """opponent_adjust for {(game, offense, defense): [EPA, ...]}, with last season's ratings as the start."""
    plays = sum(len(v) for v in matchups.values())
    league_mean = math.fsum(e for values in matchups.values() for e in values) / plays if plays else prior['mean']
    start = None
    if prior:
        played = {}
        for _, off, _ in matchups:
            played[off] = played.get(off, 0) + 1
        start = {team: (league_mean + PRIOR_OFFENSE_SHARE * last['offense'], league_mean + PRIOR_DEFENSE_SHARE * last['defense'],
                        PRIOR_PLAYS * max(0.0, 1 - played.get(team, 0) / PRIOR_GAMES)) for team, last in prior['teams'].items()}
    return opponent_adjust(
        [(off, defense, len(values), math.fsum(values) / len(values)) for (_, off, defense), values in sorted(matchups.items())],
        league_mean, start)


def connected(matchups):
    """True when all 32 teams' offenses and defenses are linked through common opponents.

    Until then (about three weeks) the fit cannot compare teams in separate groups.
    """
    links = {}
    for _, off, defense in matchups:
        links.setdefault(('off', off), set()).add(('def', defense))
        links.setdefault(('def', defense), set()).add(('off', off))
    seen, todo = set(), [next(iter(links))] if links else []
    while todo:
        node = todo.pop()
        if node not in seen:
            seen.add(node)
            todo.extend(links[node])
    return len(seen) == 2 * len(TEAMS)


def entering_ranks(matchups, game_weeks, prior=None):
    """{week: {team: adjNet rank from games in earlier weeks}}.

    Without a prior, weeks start once the fit links every team.

    Runs through the week after the latest completed game. Equal values share a rank.
    """
    result = {}
    for week in range(1, max(game_weeks.values()) + 2):
        earlier = {key: values for key, values in matchups.items() if game_weeks[key[0]] < week}
        if not prior and not connected(earlier):
            continue
        adj_off, adj_def = fit_adjusted(earlier, prior)
        net = {team: adj_off[team] - adj_def[team] for team in TEAMS}
        result[str(week)] = {team: 1 + sum(other > net[team] for other in net.values()) for team in sorted(TEAMS)}
    return result


def game_summaries(games, completed, matchups):
    """{game id: final score and each side's offensive EPA/play, success rate and plays} for completed games.

    Uses the same eligible plays as the team ratings. Postgame win expectancy
    (scripts/nfl_postgame.py) is computed from these. A game is left out when
    either team has no eligible offensive play.
    """
    sides = {}
    for (game, off, _), values in matchups.items():
        sides.setdefault(game, {})[off] = values
    result = {}
    for game in sorted(completed):
        first = games[game][0]
        home, away = first['home_team'], first['away_team']
        plays = sides.get(game, {})
        if home not in plays or away not in plays:
            continue
        summary = {'week': int(first['week']), 'home': home, 'away': away, 'neutral': first['location'] == 'Neutral',
                   'homeScore': int(first['home_score']), 'awayScore': int(first['away_score'])}
        for side, team in (('home', home), ('away', away)):
            values = plays[team]
            summary[f'{side}Epa'] = math.fsum(values) / len(values)
            summary[f'{side}Success'] = sum(1 for e in values if e > 0) / len(values)
            summary[f'{side}Plays'] = len(values)
        result[game] = summary
    return result


def aggregate(rows, season, prior=None):
    games, completed, seen = {}, set(), set()
    for row in rows:
        if row['season_type'] != 'REG' or int(row['season']) != season:
            continue
        key = (row['game_id'], row['play_id'])
        if key in seen:
            raise ValueError(f'Duplicate play: {key}')
        seen.add(key)
        games.setdefault(row['game_id'], []).append(row)
        if row['desc'].strip() == 'END GAME':
            completed.add(row['game_id'])
    if not completed:
        raise ValueError('No completed regular-season games available')
    buckets = {team: {'off': [], 'def': [], 'games': set()} for team in TEAMS}
    matchups = {}
    for game in completed:
        for row in games[game]:
            if skipped(row):
                continue
            # Includes classified pass/run penalty plays, sacks and scrambles;
            # excludes unclassified dead-ball penalties and special teams.
            if row['pass'] != '1' and row['rush'] != '1':
                continue
            try:
                epa = float(row['epa'])
            except (ValueError, TypeError):
                raise ValueError(f'Missing EPA on eligible play {game}/{row["play_id"]}')
            if not math.isfinite(epa):
                raise ValueError('Nonfinite EPA on eligible play')
            off, defense = row['posteam'], row['defteam']
            if off not in TEAMS or defense not in TEAMS or off == defense:
                raise ValueError(f'Unrecognized teams: {off}/{defense}')
            buckets[off]['off'].append(epa)
            buckets[defense]['def'].append(epa)
            matchups.setdefault((game, off, defense), []).append(epa)
            for team in (off, defense):
                buckets[team]['games'].add(game)
    if not matchups:
        raise ValueError('No eligible plays')
    adj_off, adj_def = fit_adjusted(matchups, prior)
    result = []
    for team, bucket in sorted(buckets.items()):
        off, defense = bucket['off'], bucket['def']
        mean = lambda values: math.fsum(values) / len(values) if values else None
        offense, allowed = mean(off), mean(defense)
        adj_offense, adj_defense = adj_off.get(team), adj_def.get(team)
        result.append({'team': team, 'offense': offense, 'defense': allowed,
                       'net': offense - allowed if offense is not None and allowed is not None else None,
                       'offSuccess': mean([float(x > 0) for x in off]),
                       'defSuccess': mean([float(x > 0) for x in defense]),
                       'offPlays': len(off), 'defPlays': len(defense), 'games': len(bucket['games']),
                       'adjOffense': adj_offense, 'adjDefense': adj_defense,
                       'adjNet': adj_offense - adj_defense if adj_offense is not None and adj_defense is not None else None})
    return {'version': 1, 'season': season, 'throughWeek': max(int(games[g][0]['week']) for g in completed),
            'lastGameDate': max(games[g][0]['game_date'] for g in completed),
            'gameIds': sorted(completed), 'teams': result, 'games': game_summaries(games, completed, matchups),
            'enteringRanks': entering_ranks(matchups, {g: int(games[g][0]['week']) for g in completed}, prior)}


def prior_from(snapshot):
    """Last season's final adjusted ratings as differences from that season's league mean."""
    plays = sum(team['offPlays'] for team in snapshot['teams'])
    mean = math.fsum(team['offense'] * team['offPlays'] for team in snapshot['teams']) / plays
    return {'version': 1, 'season': snapshot['season'], 'mean': mean,
            'teams': {team['team']: {'offense': team['adjOffense'] - mean, 'defense': team['adjDefense'] - mean}
                      for team in snapshot['teams']}}


def load_prior(season, path):
    """The saved starting ratings for this season; rebuilt from last season's play-by-play when a new season starts."""
    if path.exists():
        prior = json.loads(path.read_text())
        if prior['season'] == season - 1:
            return prior
    with urlopen(SOURCE.format(season - 1), timeout=120) as response:
        rows = read_rows(response.read(), REQUIRED)
    prior = prior_from(aggregate(rows, season - 1))
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(prior, indent=2, allow_nan=False) + '\n')
    return prior


def read_rows(payload, fields):
    with io.TextIOWrapper(gzip.GzipFile(fileobj=io.BytesIO(payload)), encoding='utf-8-sig') as stream:
        reader = csv.DictReader(stream)
        missing = fields - set(reader.fieldnames or [])
        if missing:
            raise ValueError(f'Missing required fields: {sorted(missing)}')
        # Keep only the columns we use; the full file has hundreds per play.
        return [{key: row[key] for key in fields} for row in reader]


def number(value):
    """A finite float from an nflverse CSV cell, or None when it is blank or NA."""
    if value in ('', 'NA'):
        return None
    result = float(value)
    return result if math.isfinite(result) else None


def aggregate_qbs(rows, team_snapshot):
    """Per-passer stats for the completed games in team_snapshot.

    Dropbacks are nflverse qb_dropback plays (passes, sacks, scrambles) with the
    same kneel/spike/conversion/deleted-play exclusions as team EPA. EPA uses
    qb_epa; success is the share of dropbacks with qb_epa above zero; CPOE is
    the mean of nflverse cpoe over the attempts where it is defined.

    adjEpa is EPA/dropback adjusted for the pass defenses faced: the same
    play-weighted fit as team EPA, with each passer as an offense and each
    defense rated on every dropback it faced. Attempts exclude sacks and
    scrambles. recentEpa is the latest three games with each game's dropbacks
    adjusted by the same fit's rating of that defense. Rushing covers scrambles and designed runs (rusher_id plays);
    totalEpa is dropback EPA plus designed-run EPA.
    """
    completed = set(team_snapshot['gameIds'])
    passers, runs, matchups = {}, {}, {}
    for row in rows:
        if row['season_type'] != 'REG' or int(row['season']) != team_snapshot['season'] or row['game_id'] not in completed:
            continue
        if skipped(row):
            continue
        if row['qb_dropback'] != '1':
            # Designed runs; matched to passers after the loop.
            rusher_id = row['rusher_id'].strip()
            if row['rush'] == '1' and rusher_id not in ('', 'NA'):
                epa = number(row['qb_epa'])
                if epa is not None:
                    runs.setdefault(rusher_id, []).append(epa)
            continue
        passer_id = row['passer_id'].strip()
        if passer_id in ('', 'NA'):
            continue
        try:
            epa = float(row['qb_epa'])
        except (ValueError, TypeError):
            raise ValueError(f'Missing QB EPA on dropback {row["game_id"]}/{row["play_id"]}')
        if not math.isfinite(epa):
            raise ValueError('Nonfinite QB EPA on dropback')
        if row['posteam'] not in TEAMS or row['defteam'] not in TEAMS:
            raise ValueError(f'Unrecognized teams: {row["posteam"]}/{row["defteam"]}')
        qb = passers.setdefault(passer_id, {'name': row['passer'], 'epa': [], 'cpoe': [], 'air': [], 'games': {},
                                            'byGame': {}, 'opponents': {}, 'scrambleEpa': [], 'attempts': 0, 'sacks': 0, 'sackYards': 0.0,
                                            'yards': 0.0, 'tds': 0, 'ints': 0})
        qb['epa'].append(epa)
        qb['byGame'].setdefault(row['game_id'], []).append(epa)
        matchups.setdefault((row['game_id'], passer_id, row['defteam']), []).append(epa)
        # Latest game decides the listed team (game ids sort by season and week).
        qb['games'][row['game_id']] = row['posteam']
        qb['opponents'][row['game_id']] = row['defteam']
        cpoe = number(row['cpoe'])
        if cpoe is not None:
            qb['cpoe'].append(cpoe)
        if row['sack'] == '1':
            qb['sacks'] += 1
            qb['sackYards'] -= number(row['yards_gained']) or 0.0
        elif row['pass_attempt'] == '1':
            qb['attempts'] += 1
            qb['yards'] += number(row['passing_yards']) or 0.0
            qb['tds'] += row['pass_touchdown'] == '1'
            qb['ints'] += row['interception'] == '1'
            air = number(row['air_yards'])
            if air is not None:
                qb['air'].append(air)
        else:
            qb['scrambleEpa'].append(epa)
    adjusted, defenses, league_mean = {}, {}, 0.0
    if matchups:
        league_mean = math.fsum(e for values in matchups.values() for e in values) / sum(len(v) for v in matchups.values())
        adjusted, defenses = opponent_adjust(
            [(passer, defense, len(values), math.fsum(values) / len(values)) for (_, passer, defense), values in sorted(matchups.items())],
            league_mean)
    team_games = {t['team']: t['games'] for t in team_snapshot['teams']}
    qbs = []
    for passer_id, qb in passers.items():
        dropbacks = len(qb['epa'])
        if dropbacks < QB_MIN_LISTED_DROPBACKS:
            continue
        team = qb['games'][max(qb['games'])]
        recent = [e - (defenses[qb['opponents'][game]] - league_mean)
                  for game in sorted(qb['byGame'])[-QB_FORM_GAMES:] for e in qb['byGame'][game]]
        pass_plays = qb['attempts'] + qb['sacks']
        rush_epa = qb['scrambleEpa'] + runs.get(passer_id, [])
        qbs.append({'id': passer_id, 'name': qb['name'], 'team': team,
                    'qualified': dropbacks >= QB_DROPBACKS_PER_TEAM_GAME * team_games.get(team, 0),
                    'epa': math.fsum(qb['epa']) / dropbacks,
                    'adjEpa': adjusted.get(passer_id),
                    'success': sum(1 for e in qb['epa'] if e > 0) / dropbacks,
                    'cpoe': math.fsum(qb['cpoe']) / len(qb['cpoe']) if qb['cpoe'] else None,
                    'recentEpa': math.fsum(recent) / len(recent) if len(qb['byGame']) > QB_FORM_GAMES else None,
                    'adot': math.fsum(qb['air']) / len(qb['air']) if qb['air'] else None,
                    'anya': (qb['yards'] + 20 * qb['tds'] - 45 * qb['ints'] - qb['sackYards']) / pass_plays if pass_plays else None,
                    'sackRate': qb['sacks'] / dropbacks,
                    'intRate': qb['ints'] / qb['attempts'] if qb['attempts'] else None,
                    'tds': qb['tds'], 'ints': qb['ints'],
                    'rushEpa': math.fsum(rush_epa),
                    'totalEpa': math.fsum(qb['epa']) + math.fsum(runs.get(passer_id, [])),
                    'dropbacks': dropbacks, 'games': len(qb['games'])})
    qbs.sort(key=lambda q: (-q['epa'], q['name'], q['id']))
    return {'version': 2, 'season': team_snapshot['season'], 'throughWeek': team_snapshot['throughWeek'],
            'lastGameDate': team_snapshot['lastGameDate'], 'gameIds': team_snapshot['gameIds'],
            'dropbacksPerTeamGame': QB_DROPBACKS_PER_TEAM_GAME, 'minListedDropbacks': QB_MIN_LISTED_DROPBACKS, 'qbs': qbs}


# Scouting rates as (numerator, denominator) of the tallies in aggregate_scouting.
SCOUTING_RATES = {
    'success': ('success', 'plays'), 'explosive': ('explosive', 'plays'),
    'passSuccess': ('passSuccess', 'passes'), 'rushSuccess': ('rushSuccess', 'rushes'),
    'anya': ('anyYards', 'passPlays'), 'sackRate': ('sacks', 'dropbacks'), 'intRate': ('ints', 'attempts'),
    'rushYards': ('rushYards', 'rushAttempts'), 'thirdDown': ('thirdConverted', 'thirdDowns'),
    'pointsPerDrive': ('points', 'drives'), 'redZoneTd': ('redZoneTds', 'redZoneDrives'),
    'turnoverRate': ('turnovers', 'drives'), 'playsPerGame': ('plays', 'games'),
    'dropbackRate': ('passes', 'plays'), 'adot': ('airYards', 'airAttempts'), 'noHuddle': ('noHuddle', 'plays'),
}


def aggregate_scouting(rows, team_snapshot):
    """Offense and defense profile per team for the completed games in team_snapshot.

    Plays use the same eligibility as team EPA. passEpa and rushEpa are adjusted
    for opponents with the same fit (null until it links every team); all other
    rates are unadjusted. A drive counts when it has an eligible play; its points
    are the touchdown or field goal plus any conversion. A red-zone drive has an
    eligible snap at or inside the 20. A turnover drive ends with an interception
    or lost fumble, including one returned for a touchdown.
    """
    completed = set(team_snapshot['gameIds'])
    keys = {key for pair in SCOUTING_RATES.values() for key in pair}
    tally = {side: {team: dict.fromkeys(keys, 0.0) for team in TEAMS} for side in ('offense', 'defense')}
    matchups = {'pass': {}, 'rush': {}}
    drives, extra, opponents = {}, {}, {team: [] for team in TEAMS}

    def add(off, defense, key, value=1.0):
        tally['offense'][off][key] += value
        tally['defense'][defense][key] += value

    for row in rows:
        if row['season_type'] != 'REG' or int(row['season']) != team_snapshot['season'] or row['game_id'] not in completed:
            continue
        drive = (row['game_id'], row['fixed_drive'])
        if row['play_deleted'] != '1':
            if row['extra_point_result'] == 'good':
                extra[drive] = 1
            elif row['two_point_conv_result'] == 'success':
                extra[drive] = 2
        if skipped(row) or (row['pass'] != '1' and row['rush'] != '1'):
            continue
        off, defense, epa = row['posteam'], row['defteam'], float(row['epa'])
        yards = number(row['yards_gained']) or 0.0
        kind = 'pass' if row['pass'] == '1' else 'rush'
        matchups[kind].setdefault((row['game_id'], off, defense), []).append(epa)
        add(off, defense, 'plays')
        add(off, defense, 'success', epa > 0)
        add(off, defense, 'explosive', yards >= (20 if kind == 'pass' else 10))
        add(off, defense, 'noHuddle', row['no_huddle'] == '1')
        add(off, defense, 'passes' if kind == 'pass' else 'rushes')
        add(off, defense, 'passSuccess' if kind == 'pass' else 'rushSuccess', epa > 0)
        if row['third_down_converted'] == '1' or row['third_down_failed'] == '1':
            add(off, defense, 'thirdDowns')
            add(off, defense, 'thirdConverted', row['third_down_converted'] == '1')
        if row['qb_dropback'] == '1':
            add(off, defense, 'dropbacks')
            if row['sack'] == '1':
                add(off, defense, 'sacks')
                add(off, defense, 'passPlays')
                add(off, defense, 'anyYards', yards)
            elif row['pass_attempt'] == '1':
                interception = row['interception'] == '1'
                add(off, defense, 'attempts')
                add(off, defense, 'passPlays')
                add(off, defense, 'ints', interception)
                add(off, defense, 'anyYards', (number(row['passing_yards']) or 0.0)
                    + 20 * (row['pass_touchdown'] == '1') - 45 * interception)
                air = number(row['air_yards'])
                if air is not None:
                    add(off, defense, 'airAttempts')
                    add(off, defense, 'airYards', air)
        elif kind == 'rush' and row['rush_attempt'] == '1':
            add(off, defense, 'rushAttempts')
            add(off, defense, 'rushYards', yards)
        spot = number(row['yardline_100'])
        info = drives.setdefault(drive, {'off': off, 'def': defense, 'result': row['fixed_drive_result'], 'redZone': False})
        # A drive belongs to the team that started it.
        if spot is not None and spot <= 20 and off == info['off']:
            info['redZone'] = True
    for drive, info in drives.items():
        off, defense, result = info['off'], info['def'], info['result']
        touchdown = result == 'Touchdown'
        add(off, defense, 'drives')
        add(off, defense, 'points', 6 + extra.get(drive, 0) if touchdown else 3 if result == 'Field goal' else 0)
        add(off, defense, 'turnovers', result in ('Turnover', 'Opp touchdown'))
        if info['redZone']:
            add(off, defense, 'redZoneDrives')
            add(off, defense, 'redZoneTds', touchdown)
    for _, off, defense in {key for group in matchups.values() for key in group}:
        opponents[off].append(defense)
        add(off, defense, 'games')

    def rates(counts):
        return {key: counts[top] / counts[bottom] if counts[bottom] else None for key, (top, bottom) in SCOUTING_RATES.items()}

    adjusted = {kind: fit_adjusted(group) if connected(group) else ({}, {}) for kind, group in matchups.items()}
    team_epa = {team['team']: team for team in team_snapshot['teams']}

    def schedule(team, key):
        values = [team_epa[other][key] for other in opponents[team] if team_epa[other][key] is not None]
        return math.fsum(values) / len(values) if values else None

    teams = [{'team': team,
              'offense': {'epa': team_epa[team]['adjOffense'], 'passEpa': adjusted['pass'][0].get(team),
                          'rushEpa': adjusted['rush'][0].get(team), **rates(tally['offense'][team]),
                          'opponents': schedule(team, 'adjOffense')},
              'defense': {'epa': team_epa[team]['adjDefense'], 'passEpa': adjusted['pass'][1].get(team),
                          'rushEpa': adjusted['rush'][1].get(team), **rates(tally['defense'][team]),
                          'opponents': schedule(team, 'adjDefense')},
              'sos': schedule(team, 'adjNet')} for team in sorted(TEAMS)]
    league = {key: math.fsum(tally['offense'][team][key] for team in TEAMS) for key in keys}
    mean = lambda values: math.fsum(values) / len(values) if values else None
    flat = {kind: [epa for values in group.values() for epa in values] for kind, group in matchups.items()}
    return {'version': 1, 'season': team_snapshot['season'], 'throughWeek': team_snapshot['throughWeek'],
            'lastGameDate': team_snapshot['lastGameDate'], 'gameIds': team_snapshot['gameIds'],
            'average': {'epa': mean(flat['pass'] + flat['rush']), 'passEpa': mean(flat['pass']),
                        'rushEpa': mean(flat['rush']), **rates(league)},
            'teams': teams}


def save_snapshot(snapshot, output):
    if output.exists():
        previous = json.loads(output.read_text())
        if previous['season'] == snapshot['season'] and not set(previous['gameIds']).issubset(snapshot['gameIds']):
            raise ValueError('Source lost previously included games; preserving last good snapshot')
        if {k: v for k, v in previous.items() if k != 'generatedAt'} == snapshot:
            return False
    snapshot['generatedAt'] = datetime.now(timezone.utc).isoformat()
    output.parent.mkdir(parents=True, exist_ok=True)
    temp = output.with_suffix('.tmp')
    temp.write_text(json.dumps(snapshot, indent=2, allow_nan=False) + '\n')
    os.replace(temp, output)
    return True


def main():
    now = datetime.now(ZoneInfo('America/New_York'))
    parser = argparse.ArgumentParser()
    parser.add_argument('--season', type=int, default=now.year if now.month >= 8 else now.year - 1)
    parser.add_argument('--input', type=Path, help='Local nflverse CSV.gz for reproducible runs')
    parser.add_argument('--output', type=Path, default=Path('data/nfl-epa.json'))
    parser.add_argument('--qb-output', type=Path, default=Path('data/nfl-qb.json'))
    parser.add_argument('--prior', type=Path, default=Path('data/nfl-epa-prior.json'))
    parser.add_argument('--scouting-output', type=Path, default=Path('data/nfl-scouting.json'))
    args = parser.parse_args()
    source = SOURCE.format(args.season)
    if args.input:
        payload = args.input.read_bytes()
    else:
        with urlopen(source, timeout=120) as response:
            payload = response.read()
    rows = read_rows(payload, REQUIRED | QB_REQUIRED | SCOUTING_REQUIRED)
    snapshot = aggregate(rows, args.season, load_prior(args.season, args.prior))
    qb_snapshot = aggregate_qbs(rows, snapshot)
    scouting = aggregate_scouting(rows, snapshot)
    snapshot['source'] = qb_snapshot['source'] = scouting['source'] = source
    changed = save_snapshot(snapshot, args.output)
    print(f'{"Updated" if changed else "Unchanged"}: {len(snapshot["gameIds"])} completed games, latest week {snapshot["throughWeek"]}')
    changed = save_snapshot(scouting, args.scouting_output)
    print(f'{"Updated" if changed else "Unchanged"} scouting report')
    changed = save_snapshot(qb_snapshot, args.qb_output)
    print(f'{"Updated" if changed else "Unchanged"} QBs: {sum(q["qualified"] for q in qb_snapshot["qbs"])} qualified of {len(qb_snapshot["qbs"])} listed')


if __name__ == '__main__':
    main()
