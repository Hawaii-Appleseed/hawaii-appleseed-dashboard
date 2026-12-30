#!/usr/bin/env python3
"""ZIP code -> districts and county, for the dashboard's search.

Reads the 2022 Geocorr tables (2020 Census residents, ZIP census tabulation
areas) and writes web/public/data/zips.json:
  {"96734": {"house": [[50, 61], [51, 39]], "senate": [...], "county": ["Honolulu"]}}
Each pair is a district and its percent of the ZIP's residents, largest first.
Slivers under 1% are left out."""
import csv
import json
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data/raw/crosswalks"
OUT = ROOT / "web/public/data/zips.json"


def rows(name):
    with open(RAW / f"geocorr2022_zcta_to_{name}.csv", newline="", encoding="latin-1") as f:
        lines = csv.reader(f)
        head = next(lines)
        next(lines)  # the second row describes the columns
        for line in lines:
            row = dict(zip(head, line))
            if row["zcta"].strip():
                yield row


zips = defaultdict(lambda: {"house": [], "senate": [], "county": []})
for level, name in (("house", "sldl22"), ("senate", "sldu22")):
    for row in rows(name):
        share = float(row["afact"])
        if share >= 0.01:
            zips[row["zcta"]][level].append([int(row[name]), round(share * 100)])
for row in rows("county"):
    if float(row["afact"]) >= 0.01:
        zips[row["zcta"]]["county"].append(row["CountyName"].replace(" HI", ""))
for z in zips.values():
    for level in ("house", "senate"):
        z[level].sort(key=lambda p: -p[1])

OUT.write_text(json.dumps(dict(sorted(zips.items())), separators=(",", ":")) + "\n")
print(f"{len(zips)} ZIP codes -> {OUT.relative_to(ROOT)}")
