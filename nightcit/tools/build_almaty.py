"""Карта Алматы из открытых данных Overture Maps (на основе OpenStreetMap, лицензия ODbL).
Запуск: python tools/build_almaty.py <папка с segment.parquet и building.parquet> (нужны pyarrow, shapely).
Метры от центра: x — на восток, z — на юг."""
import json
import math
import random
import sys
from pathlib import Path

import pyarrow.parquet as pq
from shapely import wkb
from shapely.geometry import LineString
from shapely.ops import transform
from shapely.strtree import STRtree

SRC = Path(sys.argv[1])
OUT = Path(__file__).resolve().parent.parent / 'public' / 'almaty' / 'map.json'
LAT0, LON0 = 43.238, 76.895
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 111132
CLASSES = {'motorway': 0, 'trunk': 0, 'primary': 0, 'secondary': 1, 'tertiary': 2, 'residential': 3, 'unclassified': 3, 'living_street': 3}
random.seed(3)


def flat(geometry):
    return transform(lambda x, y, z=None: ((x - LON0) * KX, (LAT0 - y) * KZ), geometry)


names, index, roads, major = [], {}, [], []
for row in pq.read_table(SRC / 'segment.parquet').to_pylist():
    if row['subtype'] != 'road' or row['class'] not in CLASSES:
        continue
    level = CLASSES[row['class']]
    line = flat(wkb.loads(row['geometry'])).simplify(2.5)
    if line.length < 8:
        continue
    name = (row['names'] or {}).get('primary') or ''
    if name not in index:
        index[name] = len(names)
        names.append(name)
    roads.append([level, index[name], [round(v) for point in line.coords for v in point]])
    if level < 3:
        major.append(line)

tree = STRtree(major)
buildings = []
for row in pq.read_table(SRC / 'building.parquet').to_pylist():
    shape = flat(wkb.loads(row['geometry']))
    if shape.area < 110:
        continue
    near = tree.query_nearest(shape.centroid, max_distance=75, return_distance=True, all_matches=False)
    if not len(near[0]):
        continue
    box = shape.minimum_rotated_rectangle
    corners = list(box.exterior.coords)[:3]
    if len(corners) < 3:
        continue
    (ax, az), (bx, bz), (cx, cz) = corners
    w, d = math.hypot(bx - ax, bz - az), math.hypot(cx - bx, cz - bz)
    height = row['height'] or (row['num_floors'] or 0) * 3.1
    if not height:  # этажность неизвестна: крупные дома обычно выше
        height = random.choice((2, 3, 5) if shape.area < 400 else (4, 5, 9, 9, 12)) * 3.1
    centre = box.centroid
    # дом не должен стоять на проезжей части
    if near[1][0] < min(w, d) / 2 + 4:
        continue
    buildings.append([round(centre.x), round(centre.y), round(w), round(d), round(math.degrees(math.atan2(bz - az, bx - ax))), round(height)])

OUT.write_text(json.dumps({'lat': LAT0, 'lon': LON0, 'names': names, 'roads': roads, 'buildings': buildings}, ensure_ascii=False, separators=(',', ':')))
print('roads', len(roads), 'buildings', len(buildings), 'names', len(names), 'bytes', OUT.stat().st_size)
