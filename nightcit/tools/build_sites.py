"""Стройки: участки, которые в открытой карте отмечены как строящиеся (land_use, construction), там раньше был голый снег.
На каждом ставит квартал: часть домов уже сдана, часть — бетонные каркасы с кранами, вокруг забор. Что именно строят, карта не знает:
сетка домов, этажность и краны придуманы. Дописывает public/<город>/map.json (можно запускать повторно), нужны numpy, pyarrow, shapely.
Запуск: python tools/build_sites.py <папка с land_use.parquet> [город]"""
import json
import math
import sys
from pathlib import Path

import numpy as np
import pyarrow.parquet as pq
import shapely
from shapely import wkb
from shapely.affinity import rotate, translate
from shapely.geometry import LineString, Polygon, box
from shapely.strtree import STRtree

SRC, OUT = Path(sys.argv[1]), Path(__file__).resolve().parent.parent / 'public' / (sys.argv[2] if len(sys.argv) > 2 else 'almaty') / 'map.json'
data = json.loads(OUT.read_text())
LAT0, LON0 = data['lat'], data['lon']
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 111132
if 'sites' in data:  # прошлый запуск убираем
    del data['buildings'][data['sites']['from']:]
PLOTS = [tuple(map(float, p.split(','))) for p in sys.argv[3:]]
WIDE = (24, 20, 16, 10, 8, 6)  # полная ширина дороги по видам, с запасом
FRAME = (24.6, 15.6)  # каркас из tools/build_yard.py


def flat(geometry):
    return shapely.transform(geometry, lambda p: np.column_stack(((p[:, 0] - LON0) * KX, (LAT0 - p[:, 1]) * KZ)))


def unpack(packed):
    return np.cumsum(np.array(packed).reshape(-1, 2), axis=0) / 2


def pack(coords):
    out, px, pz = [], 0, 0
    for x, z in coords:
        x, z = round(x * 2), round(z * 2)
        out += [x - px, z - pz]
        px, pz = x, z
    return out


dice = lambda x, z, k=0: (lambda v: v - math.floor(v))(math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453)

busy = [Polygon(unpack(b[1])) for b in data['buildings'] if len(b[1]) > 5]
raw = OUT.with_name('houses.bin').read_bytes()
n = int(np.frombuffer(raw, '<u4', 1)[0])
xs, zs = (np.frombuffer(raw, '<i2', n, 4 + 2 * n * i) / 2 for i in range(2))
ws, ds = (np.frombuffer(raw, 'u1', n, 4 + 4 * n + n * i) / 4 for i in range(2))
r = np.hypot(ws, ds) / 2
busy += list(shapely.box(xs - r, zs - r, xs + r, zs + r))
for name in ('water', 'pitch', 'play', 'parking', 'parks'):
    busy += [Polygon(unpack(p)).buffer(0) for p in data[name] if len(p) > 5]
busy += [LineString(unpack(p[3])).buffer(WIDE[min(p[0], 5)] / 2 + 5) for p in data['roads'] if len(p[3]) > 3]
busy += [shapely.Point(m[1], m[2]).buffer(70) for m in data['marks']]
if 'transit' in data:
    busy.append(LineString(np.array(data['transit']['lrt']['pts']).reshape(-1, 2)).buffer(16))
for x, z in PLOTS:  # участки заведений и заправок (venues.js)
    busy.append(shapely.Point(x, z).buffer(75))
tree = STRtree(busy)

plots = sorted((g for r in pq.read_table(SRC / 'land_use.parquet').to_pylist() if r['class'] == 'construction' for g in [flat(wkb.loads(r['geometry'])).buffer(0)] if g.geom_type == 'Polygon' and g.area > 900), key=lambda g: -g.area)
frames, hoard, done, first, taken = [], [], 0, len(data['buildings']), []
for plot in plots:
    if any(plot.intersection(t).area > 0.3 * plot.area for t in taken):
        continue
    near = [busy[i] for i in tree.query(plot, predicate='intersects').tolist()]
    free = plot.buffer(-6).difference(shapely.unary_union(near).buffer(5)) if near else plot.buffer(-6)
    if free.area < 700:
        continue
    taken.append(plot)
    ring = list(plot.minimum_rotated_rectangle.exterior.coords)
    k = 0 if math.dist(ring[0], ring[1]) >= math.dist(ring[1], ring[2]) else 1
    turn, c = math.atan2(ring[k + 1][1] - ring[k][1], ring[k + 1][0] - ring[k][0]), plot.centroid
    even, best = rotate(free, -turn, origin=c, use_radians=True), []
    x0, z0, x1, z1 = even.bounds
    dx, dz = (44, 36) if plot.area < 60000 else (56, 46)
    for ox in range(0, dx, 11):  # сетку двигаем, чтобы домов встало больше
        for oz in range(0, dz, 9):
            got = [(x, z) for x in np.arange(x0 + ox, x1, dx) for z in np.arange(z0 + oz, z1, dz) if even.contains(box(x - 13, z - 8.5, x + 13, z + 8.5))]
            if len(got) > len(best):
                best = got
    seed = dice(round(c.x), round(c.y))
    look, tall = 6 + int(seed * 3), (28, 31, 37)[int(seed * 31) % 3]
    ready = 0.55 if len(best) > 3 else 0  # стройка идёт с одного края: там дома уже сданы
    cranes = []
    for i, (x, z) in enumerate(sorted(best)):
        p = rotate(shapely.Point(x, z), turn, origin=c, use_radians=True)
        own = dice(round(p.x), round(p.y), 3)
        if i < ready * len(best):
            w, d = 30 if own < 0.5 and even.contains(box(x - 16, z - 8.5, x + 16, z + 8.5)) else 25, 15
            house = translate(rotate(box(-w / 2, -d / 2, w / 2, d / 2), turn, origin=(0, 0), use_radians=True), p.x, p.y)
            data['buildings'].append([tall - (9 if own < 0.3 else 0), pack(list(shapely.geometry.polygon.orient(house, -1).exterior.coords)[:-1]), look])
            continue
        late = (i - ready * len(best)) / max(1, len(best) * (1 - ready))
        floors = max(1, round((tall / 3.1) * (1 - late * 0.75) - own * 3))
        crane = all(math.dist(q, (p.x, p.y)) > 66 for q in cranes)
        if crane:
            cranes.append((p.x, p.y))
        frames.append([round(p.x * 2), round(p.y * 2), round(turn / math.pi * 512), floors, int(crane)])
        body = translate(rotate(box(-FRAME[0] / 2, -FRAME[1] / 2, FRAME[0] / 2, FRAME[1] / 2), turn, origin=(0, 0), use_radians=True), p.x, p.y)
        data['buildings'].append([0, pack(list(shapely.geometry.polygon.orient(body, -1).exterior.coords)[:-1]), 0])  # высота 0: рисует streets.js
    if best:
        done += 1
        hoard.append(pack(list(plot.simplify(2).exterior.coords)))
data['sites'] = {'from': first, 'frames': frames, 'hoard': hoard}
OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
added = len(data['buildings']) - first
print('участков', len(plots), 'застроено', done, 'каркасов', len(frames), 'сданных домов', added - len(frames), 'кранов', sum(f[4] for f in frames), 'байт', OUT.stat().st_size)
