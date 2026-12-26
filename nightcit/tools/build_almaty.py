"""Карта Алматы из открытых данных Overture Maps (на основе OpenStreetMap, лицензия ODbL).
Запуск: python tools/build_almaty.py <папка с segment, building, land_use, water .parquet> (нужны pyarrow, shapely, numpy).
Координаты в полуметрах от центра: x — на восток, z — на юг; у каждой линии первая точка полная, дальше разности."""
import collections
import json
import math
import sys
from pathlib import Path

import numpy as np
import pyarrow.parquet as pq
import shapely
from shapely import wkb
from shapely.geometry import LineString
from shapely.strtree import STRtree

SRC = Path(sys.argv[1])
OUT = Path(__file__).resolve().parent.parent / 'public' / 'almaty' / 'map.json'
LAT0, LON0 = 43.238, 76.895
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 111132
CLASSES = {'motorway': 0, 'trunk': 0, 'primary': 0, 'secondary': 1, 'tertiary': 2, 'residential': 3, 'unclassified': 3, 'living_street': 3}
WIDTH, ONEWAY = [21, 15.5, 11, 7], [11.5, 10.5, 7.5, 5.5]  # как в public/js/drive/city.js


def flat(geometry):
    return shapely.transform(geometry, lambda p: np.column_stack(((p[:, 0] - LON0) * KX, (LAT0 - p[:, 1]) * KZ)))


def pack(coords):
    out, px, pz = [], 0, 0
    for x, z in coords:
        x, z = round(x * 2), round(z * 2)
        out += [x - px, z - pz]
        px, pz = x, z
    return out


def oneway(row):
    for rule in row['access_restrictions'] or []:
        when = rule.get('when') or {}
        if rule['access_type'] == 'denied' and when.get('heading') and not when.get('mode') and not when.get('using') and not rule.get('between'):
            return 1 if when['heading'] == 'backward' else -1
    return 0


rows = []
ends = collections.Counter()
for row in pq.read_table(SRC / 'segment.parquet').to_pylist():
    if row['subtype'] != 'road' or row['class'] not in CLASSES:
        continue
    line = [tuple(p[:2]) for p in wkb.loads(row['geometry']).coords]
    way = oneway(row)
    if way < 0:
        line.reverse()
    rows.append((CLASSES[row['class']], (1 if way else 0) | (2 if row['subclass'] == 'link' else 0), row['names'] or {}, line))
    ends[line[0]] += 1
    ends[line[-1]] += 1

names, index, roads, major, major_half = [], {}, [], [], []
for level, flags, title, line in rows:
    kk = title.get('primary') or ''
    ru = dict(title.get('common') or []).get('ru', '')
    if kk not in index:
        index[kk] = len(names)
        names.append([kk, '' if ru == kk else ru])
    # режем там, где к дороге подходят другие: по этим узлам потом ездят боты
    part = [line[0]]
    for i, p in enumerate(line[1:], 1):
        part.append(p)
        if i < len(line) - 1 and p not in ends:
            continue
        shape = flat(LineString(part)).simplify(0.7)
        part = [p]
        if shape.length < 1.5:
            continue
        roads.append([level, index[kk], flags, pack(shape.coords)])
        if level < 3:
            major.append(shape)
            major_half.append((ONEWAY if flags & 1 else WIDTH)[level] / 2)

tree = STRtree(major)
houses = [flat(g) for g in shapely.from_wkb(pq.read_table(SRC / 'building.parquet', columns=['geometry'])['geometry'].to_pylist())]
info = pq.read_table(SRC / 'building.parquet', columns=['height', 'num_floors']).to_pylist()
buildings = []
for shape, row in zip(houses, info):
    if shape.geom_type == 'MultiPolygon':
        shape = max(shape.geoms, key=lambda g: g.area)
    if shape.area < 70:
        continue
    near = tree.query(shape, predicate='dwithin', distance=60)
    if not len(near) or (shape.area < 160 and min(shape.distance(major[i]) for i in near) > 32):
        continue
    if any(shape.distance(major[i]) < major_half[i] + 1.5 for i in near):  # не на проезжей части
        continue
    outline = shape.simplify(0.9).exterior
    coords = list(outline.coords)[:-1]
    if len(coords) < 3 or len(coords) > 60:
        continue
    if outline.is_ccw:
        coords.reverse()
    height = row['height'] or (row['num_floors'] or 0) * 3.1
    if not height:  # этажность неизвестна: крупные дома обычно выше
        pick = (2, 2, 3) if shape.area < 260 else (4, 5, 5, 5, 9) if shape.area < 1500 else (3, 4, 5)
        height = pick[round(abs(coords[0][0])) % len(pick)] * 3.1
    buildings.append([round(height), pack(coords)])


def areas(name, keep):
    out = []
    for row in pq.read_table(SRC / f'{name}.parquet').to_pylist():
        if not keep(row):
            continue
        shape = flat(wkb.loads(row['geometry'])).simplify(6)
        for poly in getattr(shape, 'geoms', [shape]):
            if poly.geom_type == 'Polygon' and poly.area > 2500:
                out.append(pack(poly.exterior.coords))
    return out


data = {'lat': LAT0, 'lon': LON0, 'names': names, 'roads': roads, 'buildings': buildings,
        'parks': areas('land_use', lambda r: r['subtype'] in ('park', 'cemetery', 'golf') or r['class'] in ('park', 'garden')),
        'water': areas('water', lambda r: True)}
OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
print('roads', len(roads), 'buildings', len(buildings), 'names', len(names), 'ru', sum(1 for n in names if n[1]), 'parks', len(data['parks']), 'water', len(data['water']), 'bytes', OUT.stat().st_size)
