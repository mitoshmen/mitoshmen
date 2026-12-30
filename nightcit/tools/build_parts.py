"""Части известных зданий с открытой карты: python tools/build_parts.py <папка с данными> <город> → tools/parts_<город>.json
Здание: [[низ, верх, крыша, цвет стен, цвет крыши, контур]…] — метры, контур относительно отметки здания (x на восток, z на юг). Верха нет — null."""
import json
import math
import sys
from pathlib import Path

import pyarrow.parquet as pq
from shapely import wkb
from shapely.geometry import Polygon

from towns import TOWNS

source, town = Path(sys.argv[1]), sys.argv[2]
here = Path(__file__).resolve().parent
lat0, lon0 = TOWNS[town]['center']
kx, kz = 111320 * math.cos(math.radians(lat0)), 111132
marks = {name: (x, z) for name, x, z in json.loads((here.parent / 'public' / town / 'map.json').read_text())['marks']}
shapes = {name: Polygon([(x + marks[name][0], z + marks[name][1]) for x, z in ring]).buffer(3) for name, ring in json.loads((here / f'landmarks_{town}.json').read_text()).items()}
FLOOR = 3.6
out = {}
rows = pq.read_table(source / 'building_part.parquet').to_pylist()
for row in rows:
    for g in getattr(wkb.loads(row['geometry']), 'geoms', [wkb.loads(row['geometry'])]):
        shape = Polygon([((lon - lon0) * kx, (lat0 - lat) * kz) for lon, lat in g.exterior.coords])
        spot = shape.representative_point()
        for name, whole in shapes.items():
            if whole.contains(spot):
                top = row['height'] or (row['num_floors'] and row['num_floors'] * FLOOR)
                low = row['min_height'] or (row['min_floor'] or 0) * FLOOR
                x, z = marks[name]
                ring = [[round(a - x, 1), round(b - z, 1)] for a, b in list(shape.simplify(0.25).exterior.coords)[:-1]]
                out.setdefault(name, []).append([round(low, 1), top and round(top, 1), row['roof_shape'], row['facade_color'], row['roof_color'], ring])
(here / f'parts_{town}.json').write_text(json.dumps(out, separators=(',', ':')))
print({k: len(v) for k, v in out.items()})
