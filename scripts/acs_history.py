"""Shared arithmetic for "change over time": one definition per measure, used for
both periods and for every kind of area, matching src/data/acs_data.py.

Reads the tables saved by fetch_acs_history.py.
"""
import gzip
import json
import math
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / 'data/raw/acs_history'
COUNTIES = ('001', '003', '005', '007', '009')


def cells(table, *nums):
    return [f'{table}_{n:03d}' for n in nums]


# measure: (numerator cells, denominator cell, unit the block split uses)
RATES = {
    'poverty_rate': (cells('C17002', 2, 3), 'C17002_001', 'people'),
    'unemployment_rate': (cells('B23025', 5), 'B23025_003', 'people'),
    'renter_rate': (cells('B25003', 3), 'B25003_001', 'homes'),
    'rent_burden_rate': (cells('B25070', 7, 8, 9, 10), 'B25070_001', 'homes'),
    'severe_rent_burden_rate': (cells('B25070', 10), 'B25070_001', 'homes'),
    'vacancy_rate': (cells('B25002', 3), 'B25002_001', 'homes'),
    'public_transportation_pct': (cells('B08301', 10), 'B08301_001', 'people'),
    'active_transportation_pct': (cells('B08301', 18, 19), 'B08301_001', 'people'),
    'work_from_home_pct': (cells('B08301', 21), 'B08301_001', 'people'),
    'zero_vehicle_household_pct': (cells('B25044', 3, 10), 'B25044_001', 'homes'),
    'college_educated_pct': (cells('B15003', 22, 23, 24, 25), 'B15003_001', 'people'),
    'high_school_or_higher_pct': (cells('B15003', *range(17, 26)), 'B15003_001', 'people'),
    'white_pct': (cells('B02008', 1), 'B02001_001', 'people'),
    'black_pct': (cells('B02009', 1), 'B02001_001', 'people'),
    'asian_pct': (cells('B02011', 1), 'B02001_001', 'people'),
    'nhpi_pct': (cells('B02012', 1), 'B02001_001', 'people'),
    'hispanic_pct': (cells('B03002', 12), 'B03002_001', 'people'),
}
# measure: (published median, table of ranges, lower edges of the ranges, first cell, unit)
MEDIANS = {
    'median_income': ('B19013_001', 'B19001', [0, 10, 15, 20, 25, 30, 35, 40, 45, 50, 60, 75, 100, 125, 150, 200], 2, 'homes'),
    'median_rent': ('B25064_001', 'B25063', [0, .1, .15, .2, .25, .3, .35, .4, .45, .5, .55, .6, .65, .7, .75, .8, .9, 1, 1.25, 1.5, 2, 2.5, 3, 3.5], 3, 'homes'),
    'median_home_value': ('B25077_001', 'B25075', [0, 10, 15, 20, 25, 30, 35, 40, 50, 60, 70, 80, 90, 100, 125, 150, 175, 200, 250, 300, 400, 500, 750, 1000, 1500, 2000], 2, 'homes'),
}
# measure: (total, divided by), published for whole areas only
MEANS = {
    'travel_time_to_work_minutes': ('B08013_001', 'B08303_001'),
    'avg_vehicles_per_household': ('B25046_001', 'B25044_001'),
}


def num(v, margin=False):
    if v is None:
        return None
    v = float(v)
    if v >= 0:
        return v
    return 0.0 if margin and v == -555555555 else None


@lru_cache(None)
def table(year, name, level):
    """{area: {cell: (estimate, margin)}}"""
    with gzip.open(RAW / f'{year}_{name}_{level}.json.gz', 'rt') as f:
        head, *rows = json.load(f)
    geo = head.index('GEO_ID')
    at = {h: i for i, h in enumerate(head)}
    ests = [h[:-1] for h in head if h.endswith('E')]
    return {r[geo].split('US')[1]: {c: (num(r[at[c + 'E']]), num(r[at[c + 'M']], True) if c + 'M' in at else None) for c in ests} for r in rows}


def groups(year, name):
    out = {}
    for c in COUNTIES:
        out.update(table(year, name, f'bg{c}'))
    return out


def rss(ms):
    return None if any(m is None for m in ms) else math.sqrt(sum(m * m for m in ms))


def rate(parts, whole):
    """A percentage and its 90% margin (Census handbook formula)."""
    n = [p[0] for p in parts]
    if None in n or not whole[0]:
        return None
    p = sum(n) / whole[0]
    m, w = rss([x[1] for x in parts]), whole[1]
    if m is None or w is None:
        return p * 100, None
    rad = m * m - p * p * w * w
    if rad < 0:
        rad = m * m + p * p * w * w
    return p * 100, math.sqrt(rad) / whole[0] * 100


def published(year, level):
    """{area: {measure: (value, margin)}} straight from Census tables."""
    out = {}
    for k, (parts, whole, _) in RATES.items():
        a, b = table(year, parts[0][:6], level), table(year, whole[:6], level)
        for g in a:
            r = rate([a[g][c] for c in parts], b[g][whole])
            if r:
                out.setdefault(g, {})[k] = r
    for k, (cell, *_) in MEDIANS.items():
        for g, row in table(year, cell[:6], level).items():
            if row[cell][0] is not None:
                out.setdefault(g, {})[k] = (row[cell][0], row[cell][1] or None)
    for k, (total, by) in MEANS.items():
        a, b = table(year, total[:6], level), table(year, by[:6], level)
        for g in a:
            (t, tm), (n, nm) = a[g][total], b[g][by]
            if t and n:
                v = t / n
                out.setdefault(g, {})[k] = (v, None if tm is None or nm is None else math.sqrt(tm * tm + v * v * nm * nm) / n)
    return out


def middle(counts, edges, scale=1000):
    """The median of counts in ranges, by straight-line interpolation."""
    half = sum(counts) / 2
    if not half:
        return None
    run = 0
    for i, c in enumerate(counts):
        if run + c >= half and c:
            if i + 1 == len(edges):
                return None  # above the top range
            return (edges[i] + (edges[i + 1] - edges[i]) * (half - run) / c) * scale
        run += c
    return None


def rebuilt(year, shares):
    """{district: {measure: (value, margin)}} from block groups.

    shares: {unit: {block group: {district: share}}}. Margins add the block
    groups' own margins as the Census handbook does; medians carry none.
    """
    out = {}

    def add(name, want, unit):
        tot = {}
        for g, row in groups(year, name).items():
            for d, w in shares[unit].get(g, {}).items():
                t = tot.setdefault(d, {c: [0.0, 0.0] for c in want})
                for c in want:
                    e, m = row[c]
                    t[c][0] += w * (e or 0)
                    t[c][1] += (w * (m or 0)) ** 2 if e else 0
        return {d: {c: (v[0], math.sqrt(v[1])) for c, v in t.items()} for d, t in tot.items()}
    for k, (parts, whole, unit) in RATES.items():
        a, b = add(parts[0][:6], parts, unit), add(whole[:6], [whole], unit)
        for d in a:
            r = rate([a[d][c] for c in parts], b[d][whole])
            if r:
                out.setdefault(d, {})[k] = r
    for k, (_, name, edges, first, unit) in MEDIANS.items():
        want = cells(name, *range(first, first + len(edges)))
        for d, t in add(name, want, unit).items():
            v = middle([t[c][0] for c in want], edges)
            if v:
                out.setdefault(d, {})[k] = (v, None)
    return out


def shares_from(blocks, where):
    """How each block group's people and homes split among districts."""
    out = {'people': {}, 'homes': {}}
    for b in blocks:
        g, d = b['GEOID'][:12], where[b['GEOID']]
        for unit, n in (('people', b['POP100']), ('homes', b['HU100'])):
            s = out[unit].setdefault(g, {})
            s[d] = s.get(d, 0) + int(n or 0)
    for unit in out.values():
        for g, s in unit.items():
            t = sum(s.values())
            unit[g] = {d: n / t for d, n in s.items() if n} if t else {}
    return out
