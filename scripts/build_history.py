#!/usr/bin/env python3
"""Write web/public/data/change.json: each measure five years earlier, and the
margin on the change.

Census: 2015-2019 against 2020-2024. State and counties are published figures.
Districts were redrawn in 2022, so their earlier figures are rebuilt from block
groups. The same method is run on 2020-2024 and compared with the published
districts; that error is added to the margin. Dollars are in 2024 dollars.
ALICE: 2019 against 2024, state and counties only.
Left out: race and ethnicity (the Census changed the question and its coding in
2020), and sources with no comparable earlier year.
"""
import gzip
import json
import math
import statistics

import openpyxl

from acs_history import MEANS, MEDIANS, RATES, RAW, ROOT, published, rebuilt

# U.S. CPI-U annual averages, all items (BLS series CUUR0000SA0).
CPI = {2019: 255.657, 2024: 313.689}
PRICES = CPI[2024] / CPI[2019]
SKIP = {'white_pct', 'black_pct', 'asian_pct', 'nhpi_pct', 'hispanic_pct'}
MEASURES = [k for k in (*RATES, *MEDIANS, *MEANS) if k not in SKIP]
LEVELS = {'state': lambda p: 'state', 'county': lambda p: p['GEOID'][-3:], 'house': lambda p: p['house_id'], 'senate': lambda p: p['senate_id']}


def site(level):
    feats = json.loads((ROOT / f'web/public/data/{level}.geojson').read_text())['features']
    return {str(LEVELS[level](f['properties'])): f['properties'] for f in feats}


def shares(level, year):
    with gzip.open(RAW / f'shares_{level}_{year}.json.gz') as f:
        return json.load(f)


def places(level, rows):
    """Census area codes to the site's."""
    short = {'state': lambda g: 'state', 'county': lambda g: g[-3:]}.get(level, lambda g: str(int(g[-3:])) if g[-3:].isdigit() else '')
    return {short(g): v for g, v in rows.items()}


def rms(x):
    return math.sqrt(statistics.mean(d * d for d in x))


def census():
    out = {k: {} for k in MEASURES}
    for level in LEVELS:
        on_site, now = site(level), places(level, published(2024, level))
        for a, p in on_site.items():  # the page and these tables must be the same release
            for k in MEASURES:
                if k in now[a] and p.get(k) is not None and abs(now[a][k][0] - float(p[k])) > 0.006 * max(1, now[a][k][0] / 100):
                    raise SystemExit(f'{level} {a} {k}: page has {p[k]}, Census has {now[a][k][0]}')
        district = level in ('house', 'senate')
        if district:
            then = {str(d): v for d, v in rebuilt(2019, shares(level, 2010)).items()}
            test = {str(d): v for d, v in rebuilt(2024, shares(level, 2020)).items()}
        else:
            then = places(level, published(2019, level))
        for k in MEASURES:
            if district and k in MEANS:
                continue  # needs tables not published for block groups
            median = k in MEDIANS
            slip, swell = 0, 1
            if district:
                both = [a for a in now if k in now[a] and k in test.get(a, {})]
                slip = rms([test[a][k][0] / now[a][k][0] - 1 if median else test[a][k][0] - now[a][k][0] for a in both])
                if not median:
                    swell = max(1, statistics.median(test[a][k][1] / now[a][k][1] for a in both if now[a][k][1]))
                print(f'{level:7}{k:30} error {slip * (100 if median else 1):5.2f}  margin swell {swell:.2f}')
            rows = {}
            for a in on_site:
                v, n = then.get(a, {}).get(k), now[a].get(k)
                if not v or not n or n[1] is None:
                    continue
                if median and district:
                    m = v[0] * n[1] / n[0]  # rebuilt medians carry no margin: borrow today's, as a share
                elif v[1] is None:
                    continue
                else:
                    m = v[1] / swell
                worth = PRICES if median else 1
                error = 1.645 * slip * (v[0] * worth if median else 1)
                rows[a] = [round(v[0] * worth) if median else round(v[0], 2), round(math.sqrt(n[1] ** 2 + (m * worth) ** 2 + error ** 2), 0 if median else 2)]
            out[k][level] = rows
    return out


def alice():
    book = openpyxl.load_workbook(RAW.parent / 'alice/2026 ALICE - Hawaii Data Sheet.xlsx', read_only=True, data_only=True)
    homes = {}
    for r in book['County'].iter_rows(min_row=2, values_only=True):
        for a in (str(r[2])[-3:], 'state'):
            t = homes.setdefault((int(r[1]), a), [0, 0])
            t[0] += r[8]
            t[1] += r[6]
    share = lambda y, a: homes[y, a][0] / homes[y, a][1] * 100
    out = {}
    for level in ('state', 'county'):
        for a, p in site(level).items():
            if abs(share(2024, a) - float(p['alice_rate'])) > 0.06:
                raise SystemExit(f'ALICE {a}: page has {p["alice_rate"]}, data sheet has {share(2024, a)}')
            out.setdefault(level, {})[a] = [round(share(2019, a), 2), None]
    return out


def main():
    data = {'census': ['2015–2019', '2020–2024'], 'alice': ['2019', '2024'], 'prices': round(PRICES, 4), 'measures': {'alice_rate': alice(), **census()}}
    path = ROOT / 'web/public/data/change.json'
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(path.name, path.stat().st_size, 'bytes')
    for level in LEVELS:
        here = site(level)
        for k, v in data['measures'].items():
            rows = v.get(level, {})
            d = {a: float(here[a][k]) - r[0] for a, r in rows.items()}
            up = sum(d[a] > r[1] for a, r in rows.items() if r[1] is not None)
            down = sum(-d[a] > r[1] for a, r in rows.items() if r[1] is not None)
            print(f'{level:7}{k:30}{len(rows):3} areas, clearly up {up}, down {down}', [round(x, 1) for x in d.values()] if len(d) < 6 else '')


if __name__ == '__main__':
    main()
