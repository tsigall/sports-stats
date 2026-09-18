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
    for game in completed:
        for row in games[game]:
            if row['play_deleted'] == '1' or row['qb_kneel'] == '1' or row['qb_spike'] == '1' or row['two_point_attempt'] == '1':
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
            for team in (off, defense):
                buckets[team]['games'].add(game)
    result = []
    for team, bucket in sorted(buckets.items()):
        off, defense = bucket['off'], bucket['def']
        mean = lambda values: math.fsum(values) / len(values) if values else None
        offense, allowed = mean(off), mean(defense)
        result.append({'team': team, 'offense': offense, 'defense': allowed,
                       'net': offense - allowed if offense is not None and allowed is not None else None,
                       'offSuccess': mean([float(x > 0) for x in off]),
                       'defSuccess': mean([float(x > 0) for x in defense]),
                       'offPlays': len(off), 'defPlays': len(defense), 'games': len(bucket['games'])})
    if not any(t['offPlays'] for t in result):
        raise ValueError('No eligible plays')
    return {'version': 1, 'season': season, 'throughWeek': max(int(games[g][0]['week']) for g in completed),
            'lastGameDate': max(games[g][0]['game_date'] for g in completed),
            'gameIds': sorted(completed), 'teams': result}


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
    args = parser.parse_args()
    source = f'https://github.com/nflverse/nflverse-data/releases/download/pbp/play_by_play_{args.season}.csv.gz'
    if args.input:
        payload = args.input.read_bytes()
    else:
        with urlopen(source, timeout=120) as response:
            payload = response.read()
    with io.TextIOWrapper(gzip.GzipFile(fileobj=io.BytesIO(payload)), encoding='utf-8-sig') as stream:
        reader = csv.DictReader(stream)
        missing = REQUIRED - set(reader.fieldnames or [])
        if missing:
            raise ValueError(f'Missing required fields: {sorted(missing)}')
        snapshot = aggregate(reader, args.season)
    snapshot['source'] = source
    changed = save_snapshot(snapshot, args.output)
    print(f'{"Updated" if changed else "Unchanged"}: {len(snapshot["gameIds"])} completed games, latest week {snapshot["throughWeek"]}')


if __name__ == '__main__':
    main()
