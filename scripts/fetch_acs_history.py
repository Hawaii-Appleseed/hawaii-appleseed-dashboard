#!/usr/bin/env python3
"""Fetch the Census tables behind "change over time".

Two five-year periods that share no years, so they can be compared:
2015-2019 and 2020-2024 (the one the dashboard shows). State and counties come
straight from the Census. House and Senate lines were redrawn in 2022, so the
earlier districts have to be rebuilt from block groups; the later block groups
are fetched too, to test that method against the published 2024 districts.

Needs CENSUS_API_KEY in the environment. The key is sent only to
api.census.gov and is never printed or saved. Finished tables are kept, so a
second run only fetches what is missing.

    python3 scripts/fetch_acs_history.py
"""
import gzip
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / 'data/raw/acs_history'
YEARS = (2019, 2024)
COUNTIES = ('001', '003', '005', '007', '009')
# Counts, which can be added up across small areas.
COUNTS = ('B01003', 'B02001', 'B02008', 'B02009', 'B02011', 'B02012', 'B03002', 'B08201', 'B08301', 'B08303', 'B15003',
          'B17001', 'B17021', 'C17002', 'B19001', 'B23025', 'B25002', 'B25003', 'B25044', 'B25063', 'B25070', 'B25075')
# Medians and aggregates, published only for whole areas.
SINGLE = ('B19013', 'B25064', 'B25077', 'B08013', 'B25046')


class NoTable(Exception):
    pass


class Stay(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_):
        return None  # a missing or wrong key is answered by sending us to a web page


open_url = urllib.request.build_opener(Stay).open
BAD_KEY = 'The Census did not accept the key. Nothing more was fetched.'


def ask(year, table, where, key):
    query = [('get', f'group({table})'), *where, ('key', key)]
    url = f'https://api.census.gov/data/{year}/acs/acs5?' + urllib.parse.urlencode(query, safe='():*')
    why = ''
    for attempt in range(4):
        try:
            with open_url(url, timeout=60) as r:
                body = r.read()
            if not body:
                raise NoTable('no data')  # not published for areas this small
            try:
                return json.loads(body)
            except ValueError:
                sys.exit(BAD_KEY)  # never show the address: it holds the key
        except urllib.error.HTTPError as e:
            if e.code in (301, 302, 303, 307, 308):
                sys.exit(BAD_KEY)
            if e.code in (400, 404):
                raise NoTable(f'HTTP {e.code}')
            why = f'HTTP {e.code}'
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            why = type(e).__name__
        time.sleep(2 ** attempt)
    raise RuntimeError(why)


def slim(rows):
    """Keep area codes, estimates and margins; drop names and notes."""
    head = rows[0]
    keep = [i for i, h in enumerate(head) if h in ('GEO_ID',) or (h[-1] in 'EM' and h[-2].isdigit())]
    return [[r[i] for i in keep] for r in rows]


def job(args):
    year, table, level, where, key = args
    path = OUT / f'{year}_{table}_{level}.json.gz'
    if path.exists():
        return 'kept', path.name, ''
    try:
        rows = slim(ask(year, table, where, key))
    except NoTable as e:
        return 'none', path.name, str(e)
    except RuntimeError as e:
        return 'FAILED', path.name, str(e)
    tmp = path.with_suffix('.tmp')
    with gzip.open(tmp, 'wt') as f:
        json.dump(rows, f, separators=(',', ':'))
    tmp.rename(path)
    return 'got', path.name, f'{len(rows) - 1} areas'


def main():
    key = os.environ.get('CENSUS_API_KEY', '').strip()
    if not key:
        sys.exit('Set CENSUS_API_KEY first.')
    OUT.mkdir(parents=True, exist_ok=True)
    state = ('in', 'state:15')
    jobs = []
    for y in YEARS:
        for t in COUNTS + SINGLE:
            jobs.append((y, t, 'state', [('for', 'state:15')], key))
            jobs.append((y, t, 'county', [('for', 'county:*'), state], key))
            if y == 2024:
                jobs.append((y, t, 'house', [('for', 'state legislative district (lower chamber):*'), state], key))
                jobs.append((y, t, 'senate', [('for', 'state legislative district (upper chamber):*'), state], key))
        for t in COUNTS:
            jobs.append((y, t, 'tract', [('for', 'tract:*'), state, ('in', 'county:*')], key))
            for c in COUNTIES:
                jobs.append((y, t, f'bg{c}', [('for', 'block group:*'), state, ('in', f'county:{c}'), ('in', 'tract:*')], key))
    first = job(jobs[0])  # a bad key stops here, before the rest start
    done = {first[0]: 1}
    with ThreadPoolExecutor(6) as pool:
        for n, (how, name, note) in enumerate(pool.map(job, jobs[1:]), 2):
            done[how] = done.get(how, 0) + 1
            if how == 'FAILED':
                print(how, name, note)
            if n % 50 == 0 or n == len(jobs):
                print(f'{n} of {len(jobs)}', flush=True)
    print('Done:', ', '.join(f'{v} {k}' for k, v in done.items()))
    if done.get('FAILED'):
        sys.exit('Some tables failed. Run this again to fetch just those.')


if __name__ == '__main__':
    main()
