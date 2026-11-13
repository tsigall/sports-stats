"""Collect completed NBA regular-season box scores from ESPN; Python 3.9+, no external dependencies.

Incremental: games already in the output file are kept, and a game summary is
requested only for completed games that are not in the file yet.
"""
import argparse
import gzip
import json
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

BASE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba'
USER_AGENT = 'sports-stats-nba-refresh'
EASTERN = ZoneInfo('America/New_York')
SOURCE = 'ESPN public scoreboard and game summary feeds'
TEAM_IDS = set(str(i) for i in range(1, 31))
STAT_KEYS = ('pts', 'fgm', 'fga', 'fg3m', 'fg3a', 'ftm', 'fta', 'oreb', 'dreb', 'tov')
REQUEST_PAUSE = 0.1
RETRIES = 3


def season_for(now):
    """ESPN season year (the end year) for a US Eastern datetime."""
    return now.year + 1 if now.month >= 10 else now.year


def season_months(now):
    """Month strings YYYYMM from October of the start year to the current month (capped at April).

    Returns an empty list from May to September: nothing new to collect.
    """
    if 5 <= now.month <= 9:
        return []
    season = season_for(now)
    months = [(season - 1, m) for m in (10, 11, 12)] + [(season, m) for m in (1, 2, 3, 4)]
    current = (now.year, now.month)
    return [f'{y}{m:02d}' for y, m in months if (y, m) <= current]


def candidates_from_scoreboard(scoreboard, team_ids=TEAM_IDS):
    """Completed regular-season games with two real teams, excluding the NBA Cup final.

    Returns {game id: {'id', 'date', 'neutral', 'periods', 'home', 'away'}}.
    """
    found = {}
    for event in scoreboard.get('events', []):
        try:
            comp = event['competitions'][0]
            if event['season']['type'] != 2 or not comp['status']['type']['completed']:
                continue
            if comp.get('type', {}).get('abbreviation') == 'CC':
                continue
            sides = {c['homeAway']: str(c['team']['id']) for c in comp['competitors']}
            if set(sides) != {'home', 'away'} or any(t not in team_ids for t in sides.values()):
                continue
            periods = int(comp['status']['period'])
            found[str(event['id'])] = {'id': str(event['id']), 'date': event['date'],
                                       'neutral': bool(comp.get('neutralSite', False)),
                                       'periods': periods, 'home': sides['home'], 'away': sides['away']}
        except (KeyError, IndexError, TypeError, ValueError):
            continue
    return found


def _pair(text):
    made, attempted = text.split('-')
    return int(made), int(attempted)


def parse_summary(summary):
    """Per-team box numbers keyed by ESPN team id. Raises ValueError/KeyError on bad shapes."""
    points = {str(c['team']['id']): int(c['score'])
              for c in summary['header']['competitions'][0]['competitors']}
    boxes = {}
    for team in summary['boxscore']['teams']:
        stats = {s['name']: s['displayValue'] for s in team['statistics']}
        fgm, fga = _pair(stats['fieldGoalsMade-fieldGoalsAttempted'])
        fg3m, fg3a = _pair(stats['threePointFieldGoalsMade-threePointFieldGoalsAttempted'])
        ftm, fta = _pair(stats['freeThrowsMade-freeThrowsAttempted'])
        team_id = str(team['team']['id'])
        boxes[team_id] = {'id': team_id, 'pts': points[team_id], 'fgm': fgm, 'fga': fga,
                          'fg3m': fg3m, 'fg3a': fg3a, 'ftm': ftm, 'fta': fta,
                          'oreb': int(stats['offensiveRebounds']), 'dreb': int(stats['defensiveRebounds']),
                          'tov': int(stats['totalTurnovers'])}
    return boxes


def validate_box(box):
    """Return a problem description, or None when the team box is consistent."""
    for key in STAT_KEYS:
        value = box.get(key)
        if not isinstance(value, int) or isinstance(value, bool) or value < 0:
            return f'{key} missing or not a non-negative integer'
    if box['fgm'] > box['fga']:
        return 'fgm greater than fga'
    if box['fg3m'] > box['fgm']:
        return 'fg3m greater than fgm'
    if box['ftm'] > box['fta']:
        return 'ftm greater than fta'
    if box['pts'] != 2 * (box['fgm'] - box['fg3m']) + 3 * box['fg3m'] + box['ftm']:
        return 'points do not match made shots'
    return None


def build_game(candidate, summary):
    """Complete game row from a scoreboard candidate and its summary. Raises ValueError if invalid."""
    try:
        boxes = parse_summary(summary)
        home, away = boxes[candidate['home']], boxes[candidate['away']]
    except (KeyError, IndexError, TypeError, ValueError, AttributeError) as error:
        raise ValueError(f'unreadable summary ({error!r})')
    for side, box in (('home', home), ('away', away)):
        problem = validate_box(box)
        if problem:
            raise ValueError(f'{side}: {problem}')
    return {'id': candidate['id'], 'date': candidate['date'], 'neutral': candidate['neutral'],
            'periods': candidate['periods'], 'home': home, 'away': away}


def merge_games(existing, new):
    by_id = {g['id']: g for g in existing}
    by_id.update({g['id']: g for g in new})
    return sorted(by_id.values(), key=lambda g: (g['date'], g['id']))


def last_game_date(games):
    if not games:
        return None
    latest = max(games, key=lambda g: (g['date'], g['id']))['date']
    return datetime.strptime(latest, '%Y-%m-%dT%H:%MZ').replace(tzinfo=timezone.utc).astimezone(EASTERN).date().isoformat()


def check_not_shrinking(stored, games):
    if stored and len(games) < len(stored['games']):
        raise ValueError(f'Result has {len(games)} games but the stored file has {len(stored["games"])}; preserving stored file')


def build_snapshot(season, games, skipped_ids, generated_at):
    return {'version': 1, 'season': season, 'seasonLabel': f'{season - 1}-{str(season)[2:]}',
            'generatedAt': generated_at, 'lastGameDate': last_game_date(games), 'source': SOURCE,
            'skipped': sorted(set(skipped_ids)), 'games': games}


def render(snapshot):
    """One game per line so git diffs stay small."""
    head = [f'  {json.dumps(k)}: {json.dumps(snapshot[k])}' for k in
            ('version', 'season', 'seasonLabel', 'generatedAt', 'lastGameDate', 'source', 'skipped')]
    games = ',\n'.join('    ' + json.dumps(g, allow_nan=False) for g in snapshot['games'])
    body = ',\n'.join(head) + ',\n  "games": [' + ('\n' + games + '\n  ' if games else '') + ']'
    return '{\n' + body + '\n}\n'


def save_snapshot(snapshot, output):
    """Write the snapshot unless the game ids and skipped ids match the stored file. True if written."""
    if output.exists():
        previous = json.loads(output.read_text())
        same_ids = {g['id'] for g in previous['games']} == {g['id'] for g in snapshot['games']}
        if previous.get('season') == snapshot['season'] and same_ids and previous.get('skipped') == snapshot['skipped']:
            return False
    output.parent.mkdir(parents=True, exist_ok=True)
    temp = output.with_suffix('.tmp')
    temp.write_text(render(snapshot))
    os.replace(temp, output)
    return True


def fetch_json(url, retries=RETRIES, sleep=time.sleep):
    last = None
    for attempt in range(retries):
        try:
            request = Request(url, headers={'User-Agent': USER_AGENT, 'Accept-Encoding': 'gzip'})
            with urlopen(request, timeout=60) as response:
                data = response.read()
            if data[:2] == b'\x1f\x8b':
                data = gzip.decompress(data)
            return json.loads(data)
        except Exception as error:  # network, HTTP, or JSON errors all get the same retry
            last = error
            if attempt < retries - 1:
                sleep(1 + attempt)
    raise RuntimeError(f'Request failed after {retries} tries: {url} ({last!r})')


def collect(now, stored, get=fetch_json, pause=time.sleep):
    """Run one refresh. Returns (snapshot or None, number of summary requests).

    None means there is nothing to do (outside the season). Raises on a scoreboard failure.
    """
    months = season_months(now)
    if not months:
        return None, 0
    season = season_for(now)
    existing = stored['games'] if stored and stored.get('season') == season else []
    known = {g['id'] for g in existing}
    candidates = {}
    for month in months:
        candidates.update(candidates_from_scoreboard(get(f'{BASE}/scoreboard?dates={month}&limit=1000')))
    new_games, skipped, requests = [], [], 0
    for game_id in sorted(candidates):
        if game_id in known:
            continue
        pause(REQUEST_PAUSE)
        requests += 1
        try:
            new_games.append(build_game(candidates[game_id], get(f'{BASE}/summary?event={game_id}')))
        except (ValueError, RuntimeError) as error:
            print(f'Warning: skipping game {game_id}: {error}', file=sys.stderr)
            skipped.append(game_id)
    games = merge_games(existing, new_games)
    check_not_shrinking(stored if stored and stored.get('season') == season else None, games)
    generated = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    return build_snapshot(season, games, skipped, generated), requests


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path, default=Path('data/nba-games.json'))
    args = parser.parse_args()
    now = datetime.now(EASTERN)
    stored = json.loads(args.output.read_text()) if args.output.exists() else None
    try:
        snapshot, requests = collect(now, stored)
    except (ValueError, RuntimeError) as error:
        sys.exit(f'Error: {error}')
    if snapshot is None:
        print('Off-season: nothing to do')
        return
    changed = save_snapshot(snapshot, args.output)
    print(f'{"Updated" if changed else "Unchanged"}: {len(snapshot["games"])} games, '
          f'{len(snapshot["skipped"])} skipped, {requests} summary requests')


if __name__ == '__main__':
    main()
