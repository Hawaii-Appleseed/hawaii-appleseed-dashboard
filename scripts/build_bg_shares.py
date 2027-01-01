#!/usr/bin/env python3
"""How each Census block group splits among today's House and Senate districts.

Every Census block is placed in a district by its center point; a block group's
people and homes are then shared out by its blocks. 2010 blocks are for the
2015-2019 tables, 2020 blocks for 2020-2024. Needs shapely. Public data, no key.
"""
import gzip
import json
import time
import urllib.parse
import urllib.request

from shapely.geometry import Point, shape
from shapely.strtree import STRtree

from acs_history import RAW, ROOT, shares_from

LAYERS = {2010: ('tigerWMS_Census2010', 18), 2020: ('tigerWMS_Census2020', 10)}


def get(url):
    for attempt in range(6):
        try:
            return json.load(urllib.request.urlopen(url, timeout=90))
        except Exception as e:  # the map service drops a request now and then
            err = e
            time.sleep(2 + 2 * attempt)
    raise err


def blocks(year):
    service, layer = LAYERS[year]
    base = f'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/{service}/MapServer/{layer}/query?'
    where = {'where': "STATE='15'", 'f': 'json'}
    total = get(base + urllib.parse.urlencode({**where, 'returnCountOnly': 'true'}))['count']
    rows = []
    while len(rows) < total:
        q = {**where, 'outFields': 'GEOID,POP100,HU100,INTPTLAT,INTPTLON', 'returnGeometry': 'false', 'orderByFields': 'GEOID', 'resultOffset': len(rows), 'resultRecordCount': 2000}
        rows += [f['attributes'] for f in get(base + urllib.parse.urlencode(q))['features']]
    return rows


def main():
    found = {y: blocks(y) for y in LAYERS}
    for level in ('house', 'senate'):
        with gzip.open(ROOT / f'data/Processed GeoJsons/Hawaii_State_{level.title()}_Districts_2022.geojson.gz') as f:
            feats = json.load(f)['features']
        shapes = [shape(f['geometry']).buffer(0) for f in feats]
        ids = [f['properties'][f'{level}_id'] for f in feats]
        tree = STRtree(shapes)
        for year, rows in found.items():
            where = {}
            for b in rows:
                p = Point(float(b['INTPTLON']), float(b['INTPTLAT']))
                # A point just off the simplified shore takes the nearest district.
                i = next((i for i in tree.query(p) if shapes[i].contains(p)), None)
                where[b['GEOID']] = ids[tree.nearest(p) if i is None else i]
            with gzip.GzipFile(RAW / f'shares_{level}_{year}.json.gz', 'wb', mtime=0) as f:
                f.write(json.dumps(shares_from(rows, where), sort_keys=True, separators=(',', ':')).encode())
            print(level, year, len(rows), 'blocks', sum(int(b['POP100'] or 0) for b in rows), 'people')


if __name__ == '__main__':
    main()
