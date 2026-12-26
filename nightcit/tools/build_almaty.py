"""Карта Алматы из открытых данных Overture Maps (на основе OpenStreetMap, лицензия ODbL).
Запуск: python tools/build_almaty.py <папка с segment, building, land_use, water, infrastructure .parquet> (нужны pyarrow, shapely, numpy).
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

# в исходных данных часть улиц подписана по-английски: приводим к тем же казахским названиям
LOCAL = {'Al-Farabi Avenue': 'Әл-Фараби даңғылы', 'әл-Фараби даңғылы': 'Әл-Фараби даңғылы', 'Abay Avenue': 'Абай даңғылы', 'Sain Street': 'Саин көшесі', 'Saina Street': 'Саин көшесі',
         'Rozybakiev Street': 'Розыбакиев көшесі', 'Birzhan Street': 'Біржан көшесі', 'Mustafin Street': 'Мұстафин көшесі', 'Nurgis Tlendiev Street': 'Тілендиев көшесі',
         'Aytiyev Street': 'Айтиев көшесі', 'Ashimbaev Street': 'Әшімбаев көшесі', 'Utepov Street': 'Өтепов көшесі', 'Luganskiy Street': 'Луганский көшесі',
         'Eastern Bypass Highway': 'Шығыс айналма жолы'}
names, index, roads, major, major_half = [], {}, [], [], []
for level, flags, title, line in rows:
    kk = title.get('primary') or ''
    kk = LOCAL.get(kk, kk)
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
# здания, которые сделаны в Blender отдельно (tools/build_landmarks.py): точка внутри контура
LANDMARKS = {
    'hotel': (43.24473, 76.95774), 'palace': (43.24323, 76.95940), 'cathedral': (43.25878, 76.95316), 'mosque': (43.26831, 76.95310),
    'opera': (43.24866, 76.94579), 'esentai': (43.21925, 76.92936), 'towers': (43.23721, 76.91533), 'kbtu': (43.25568, 76.94314),
    'academy': (43.24583, 76.95315), 'akimat': (43.23632, 76.94572), 'station': (43.27377, 76.93918), 'arasan': (43.25902, 76.94879),
    'auezov': (43.24167, 76.91789), 'museum': (43.23588, 76.95074),
    'nurly_a': (43.22970, 76.94541), 'nurly_b': (43.22980, 76.94682)}
# этих зданий в данных нет: место известно, контур — круг (радиус в метрах)
ROUND = {'circus': (43.23998, 76.91728, 33), 'monument': (43.23856, 76.94556, 7)}
marks, outlines = [], {}
buildings = []
for shape, row in zip(houses, info):
    if shape.geom_type == 'MultiPolygon':
        shape = max(shape.geoms, key=lambda g: g.area)
    if shape.area < 70:
        continue
    known = next((k for k, (lat, lon) in LANDMARKS.items() if shape.distance(shapely.Point((lon - LON0) * KX, (LAT0 - lat) * KZ)) < (45 if k.startswith('nurly') and shape.area > 5000 else 1) and k not in outlines), None)
    if known:
        lat, lon = LANDMARKS[known]
        x, z = round((lon - LON0) * KX, 1), round((LAT0 - lat) * KZ, 1)
        marks.append([known, x, z])
        ring = shape.simplify(0.6).exterior
        outlines[known] = [[round(px - x, 1), round(pz - z, 1)] for px, pz in list(ring.coords)[:-1]]
        rough = shape.simplify(2).exterior
        coords = list(rough.coords)[:-1]
        buildings.append([0, pack(coords[::-1] if rough.is_ccw else coords)])  # высота 0: стены не рисуем, но проехать нельзя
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


for known, (lat, lon, r) in ROUND.items():
    x, z = round((lon - LON0) * KX, 1), round((LAT0 - lat) * KZ, 1)
    marks.append([known, x, z])
    buildings.append([0, pack([(x + r * math.cos(a), z + r * math.sin(a)) for a in (i * math.pi / 8 for i in range(16))])])


def points(kind):
    return [flat(wkb.loads(r['geometry'])).coords[0] for r in pq.read_table(SRC / 'infrastructure.parquet').to_pylist() if r['class'] == kind and wkb.loads(r['geometry']).geom_type == 'Point']


# светофоры одного перекрёстка в данных стоят у каждого подъезда: собираем их в один узел
junctions = []
for p in points('traffic_signals'):
    best = min(junctions, key=lambda j: math.dist(j[0], p), default=None)
    if best and math.dist(best[0], p) < 34:
        best[1].append(p)
        best[0] = tuple(sum(v[k] for v in best[1]) / len(best[1]) for k in (0, 1))
    else:
        junctions.append([p, [p]])
signals = [[round(c[0]), round(c[1]), min(40, max(13, round(max(math.dist(c, p) for p in group) + 3)))] for c, group in junctions]
stops = [v for p in points('bus_stop') for v in (round(p[0]), round(p[1]))]

data = {'marks': marks, 'signals': signals, 'stops': stops, 'lat': LAT0, 'lon': LON0, 'names': names, 'roads': roads, 'buildings': buildings,
        'parks': areas('land_use', lambda r: r['subtype'] in ('park', 'cemetery', 'golf') or r['class'] in ('park', 'garden')),
        'water': areas('water', lambda r: True)}
(Path(__file__).with_name('landmarks.json')).write_text(json.dumps(outlines))
OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
print('marks', len(marks), 'signals', len(signals), 'stops', len(stops) // 2)
print('roads', len(roads), 'buildings', len(buildings), 'names', len(names), 'ru', sum(1 for n in names if n[1]), 'parks', len(data['parks']), 'water', len(data['water']), 'bytes', OUT.stat().st_size)
