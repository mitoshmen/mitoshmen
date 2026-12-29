"""Объёмы известных зданий из открытой карты (OpenStreetMap / Overture, building_part): у каждой части свой контур,
высота, крыша и цвет. По ним сверяем модели. Запуск: python landmark_parts.py папка_с_parquet"""
import json
import math
import re
import sys
from pathlib import Path

import pyarrow.parquet as pq
import shapely

HERE = Path(__file__).resolve().parent
LAT0, LON0 = 43.238, 76.895
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 111132
spots = {k: ((float(b) - LON0) * KX, (LAT0 - float(a)) * KZ) for k, a, b in re.findall(r"'(\w+)': \((43\.\d+), (7\d\.\d+)\)", (HERE / 'build_almaty.py').read_text())}
rings = {k: shapely.Polygon([(x + spots[k][0], z + spots[k][1]) for x, z in ring]).buffer(1) for k, ring in json.loads((HERE / 'landmarks.json').read_text()).items() if k in spots}
tree, names, out = shapely.STRtree(list(rings.values())), list(rings), {}
for r in pq.read_table(Path(sys.argv[1]) / 'building_part.parquet').to_pylist():
    shape = shapely.transform(shapely.from_wkb(r['geometry']), lambda p: [[(x - LON0) * KX, (LAT0 - y) * KZ] for x, y in p])
    shape = max(shape.geoms, key=lambda g: g.area) if shape.geom_type == 'MultiPolygon' else shape
    for i in tree.query(shape.representative_point(), predicate='within'):
        x, z = spots[names[i]]
        high = r['height'] or (r['num_floors'] or 0) * 3.3
        out.setdefault(names[i], []).append({k: v for k, v in dict(high=round(high, 1), low=r['min_height'], roof=r['roof_shape'], rise=r['roof_height'], wall=r['facade_color'], stuff=r['facade_material'], top=r['roof_color'],
                                             ring=[[round(px - x, 1), round(pz - z, 1)] for px, pz in list(shape.simplify(0.3).exterior.coords)[:-1]]).items() if v})
(HERE / 'landmark_parts.json').write_text(json.dumps(out))
print(len(out), 'зданий,', sum(map(len, out.values())), 'частей')
