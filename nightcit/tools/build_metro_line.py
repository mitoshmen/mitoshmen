"""Настоящая ось метро Алматы из Overture/OpenStreetMap: python tools/build_metro_line.py папка_с_segment.parquet
Пишет в public/almaty/map.json transit.line — [x, z, …] в метрах с запада на восток и север, станции лежат на линии."""
import json
import math
import sys
from pathlib import Path

import pyarrow.parquet as pq
import shapely
from shapely import wkb
from shapely.ops import linemerge

MAP = Path(__file__).resolve().parent.parent / 'public' / 'almaty' / 'map.json'
data = json.loads(MAP.read_text())
KX, KZ = 111320 * math.cos(math.radians(data['lat'])), 111132
t = pq.read_table(f'{sys.argv[1]}/segment.parquet', columns=['geometry', 'subtype', 'class']).to_pylist()
rails = [wkb.loads(r['geometry']) for r in t if r['subtype'] == 'rail' and r['class'] == 'subway']
rails = [shapely.transform(g, lambda p: (p - (data['lon'], data['lat'])) * (KX, -KZ)) for g in rails]
stops = [(x, z) for _, x, z, *_ in data['transit']['metro']]
merged = linemerge(rails)
lines = sorted(getattr(merged, 'geoms', [merged]), key=lambda g: -g.length)
print(len(rails), [round(g.length) for g in lines][:8])
# два пути рядом: берём точки пути вдоль хорды станций и усредняем соседний путь
net = shapely.union_all(rails)
out = []
for a, b in zip(stops, stops[1:]):
    best = None
    for g in lines:
        pa, pb = (shapely.Point(p) for p in (a, b))
        if g.distance(pa) < 60 and g.distance(pb) < 60:
            s, e = g.project(pa), g.project(pb)
            cut = shapely.ops.substring(g, min(s, e), max(s, e))
            pts = list(cut.coords) if s < e else list(cut.coords)[::-1]
            if best is None or cut.length < best[0]:
                best = (cut.length, pts)
    pts = [a, *best[1][1:-1], b] if best else [a, b]
    print(round(math.dist(a, b)), best and round(best[0]))
    pts = [p for i, p in enumerate(pts) if i in (0, len(pts) - 1) or min(math.dist(p, a), math.dist(p, b)) > 45]  # у станции ось чуть в стороне от её отметки
    out += pts if not out else pts[1:]
line = shapely.LineString(out).simplify(1.5)
keep = {tuple(p) for p in stops}
line = shapely.LineString([p for i, p in enumerate(out) if p in keep or i % 2 == 0 or tuple(p) in set(line.coords)])
data['transit']['line'] = [round(v, 1) for p in line.coords for v in p]
print('точек', len(line.coords), 'длина', round(line.length))
MAP.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
