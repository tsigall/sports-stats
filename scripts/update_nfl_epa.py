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

TEAMS = set('ARI ATL BAL BUF CAR CHI CIN CLE DAL DEN DET GB HOU IND JAX KC LA LAC LV MIA MIN NE NO NYG NYJ PHI PIT SEA SF TB TEN WAS'.split())
REQUIRED = set('season season_type game_id play_id game_date week posteam defteam epa pass rush qb_kneel qb_spike two_point_attempt play_deleted desc'.split())
QB_REQUIRED = set('qb_dropback qb_epa cpoe passer_id passer'.split())
# A QB qualifies with this many dropbacks per game played by the busiest team.
QB_DROPBACKS_PER_TEAM_GAME = 15
ADJUST_TOLERANCE = 1e-12
ADJUST_MAX_ITERATIONS = 10000


def skipped(row):
    """Plays excluded from every EPA aggregate."""
    return row['play_deleted'] == '1' or row['qb_kneel'] == '1' or row['qb_spike'] == '1' or row['two_point_attempt'] == '1'


def opponent_adjust(matchups, league_mean):
    """Opponent-adjusted offensive and defensive EPA/play.

    matchups: list of (offense, defense, plays, mean EPA/play) for one offense
    against one defense in one game. The model is
        game EPA/play = adjusted offense + adjusted defense allowed - league mean,
    fitted by play-weighted least squares. Alternating updates: each offense is
    re-estimated from its games after removing each opponent defense's
    above/below-average effect, then each defense from its games after removing
    each opponent offense's effect. The loop starts from raw values and stops
    when no value moves more than ADJUST_TOLERANCE. Finally both sides are
    shifted (equal and opposite, so every game's fit is unchanged) so the
    play-weighted average adjusted offense equals the league mean.
    """
    offense_games, defense_games = {}, {}
    for off, defense, plays, mean in matchups:
        offense_games.setdefault(off, []).append((defense, plays, mean))
        defense_games.setdefault(defense, []).append((off, plays, mean))

    def weighted(games, opponent):
        total = math.fsum(plays for _, plays, _ in games)
        return math.fsum(plays * (mean - (opponent[other] - league_mean)) for other, plays, mean in games) / total

    zero = {team: league_mean for team in set(offense_games) | set(defense_games)}
    adj_off = {team: weighted(games, zero) for team, games in offense_games.items()}
    adj_def = {team: weighted(games, zero) for team, games in defense_games.items()}
    for _ in range(ADJUST_MAX_ITERATIONS):
        new_off = {team: weighted(games, adj_def) for team, games in offense_games.items()}
        new_def = {team: weighted(games, new_off) for team, games in defense_games.items()}
        change = max(abs(new_off[t] - adj_off[t]) for t in adj_off)
        change = max(change, max(abs(new_def[t] - adj_def[t]) for t in adj_def))
        adj_off, adj_def = new_off, new_def
        if change < ADJUST_TOLERANCE:
            break
    else:
        raise ValueError('Opponent adjustment did not converge')
    plays_off = {team: math.fsum(p for _, p, _ in games) for team, games in offense_games.items()}
    shift = league_mean - math.fsum(adj_off[t] * plays_off[t] for t in adj_off) / math.fsum(plays_off.values())
    return ({t: v + shift for t, v in adj_off.items()}, {t: v - shift for t, v in adj_def.items()})


def aggregate(rows, season):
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
    league_mean = math.fsum(e for values in matchups.values() for e in values) / sum(len(v) for v in matchups.values())
    adj_off, adj_def = opponent_adjust(
        [(off, defense, len(values), math.fsum(values) / len(values)) for (_, off, defense), values in sorted(matchups.items())],
        league_mean)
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
            'gameIds': sorted(completed), 'teams': result}


def aggregate_qbs(rows, team_snapshot):
    """Per-passer dropback stats for the completed games in team_snapshot.

    Dropbacks are nflverse qb_dropback plays (passes, sacks, scrambles) with the
    same kneel/spike/conversion/deleted-play exclusions as team EPA. EPA uses
    qb_epa; success is the share of dropbacks with qb_epa above zero; CPOE is
    the mean of nflverse cpoe over the attempts where it is defined.
    """
    completed = set(team_snapshot['gameIds'])
    passers = {}
    for row in rows:
        if row['season_type'] != 'REG' or int(row['season']) != team_snapshot['season'] or row['game_id'] not in completed:
            continue
        if row['qb_dropback'] != '1' or skipped(row):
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
        if row['posteam'] not in TEAMS:
            raise ValueError(f'Unrecognized team: {row["posteam"]}')
        qb = passers.setdefault(passer_id, {'name': row['passer'], 'epa': [], 'cpoe': [], 'games': {}})
        qb['epa'].append(epa)
        # Latest game decides the listed team (game ids sort by season and week).
        qb['games'][row['game_id']] = row['posteam']
        if row['cpoe'] not in ('', 'NA'):
            cpoe = float(row['cpoe'])
            if math.isfinite(cpoe):
                qb['cpoe'].append(cpoe)
    max_team_games = max((t['games'] for t in team_snapshot['teams']), default=0)
    minimum = QB_DROPBACKS_PER_TEAM_GAME * max_team_games
    qbs = []
    for passer_id, qb in passers.items():
        dropbacks = len(qb['epa'])
        if dropbacks < minimum:
            continue
        latest = max(qb['games'])
        qbs.append({'id': passer_id, 'name': qb['name'], 'team': qb['games'][latest],
                    'epa': math.fsum(qb['epa']) / dropbacks,
                    'success': sum(1 for e in qb['epa'] if e > 0) / dropbacks,
                    'cpoe': math.fsum(qb['cpoe']) / len(qb['cpoe']) if qb['cpoe'] else None,
                    'dropbacks': dropbacks, 'games': len(qb['games'])})
    qbs.sort(key=lambda q: (-q['epa'], q['name'], q['id']))
    return {'version': 1, 'season': team_snapshot['season'], 'throughWeek': team_snapshot['throughWeek'],
            'lastGameDate': team_snapshot['lastGameDate'], 'gameIds': team_snapshot['gameIds'],
            'minDropbacks': minimum, 'dropbacksPerTeamGame': QB_DROPBACKS_PER_TEAM_GAME, 'qbs': qbs}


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
    args = parser.parse_args()
    source = f'https://github.com/nflverse/nflverse-data/releases/download/pbp/play_by_play_{args.season}.csv.gz'
    if args.input:
        payload = args.input.read_bytes()
    else:
        with urlopen(source, timeout=120) as response:
            payload = response.read()
    with io.TextIOWrapper(gzip.GzipFile(fileobj=io.BytesIO(payload)), encoding='utf-8-sig') as stream:
        reader = csv.DictReader(stream)
        fields = REQUIRED | QB_REQUIRED
        missing = fields - set(reader.fieldnames or [])
        if missing:
            raise ValueError(f'Missing required fields: {sorted(missing)}')
        # Keep only the columns we use; the full file has hundreds per play.
        rows = [{key: row[key] for key in fields} for row in reader]
    snapshot = aggregate(rows, args.season)
    qb_snapshot = aggregate_qbs(rows, snapshot)
    snapshot['source'] = qb_snapshot['source'] = source
    changed = save_snapshot(snapshot, args.output)
    print(f'{"Updated" if changed else "Unchanged"}: {len(snapshot["gameIds"])} completed games, latest week {snapshot["throughWeek"]}')
    changed = save_snapshot(qb_snapshot, args.qb_output)
    print(f'{"Updated" if changed else "Unchanged"} QBs: {len(qb_snapshot["qbs"])} with {qb_snapshot["minDropbacks"]}+ dropbacks')


if __name__ == '__main__':
    main()
