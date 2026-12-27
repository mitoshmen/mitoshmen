"""Карта Алматы из открытых данных Overture Maps (на основе OpenStreetMap, лицензия ODbL).
Запуск: python tools/build_almaty.py <папка с segment, building, land, land_use, water, infrastructure .parquet> (нужны pyarrow, shapely, numpy).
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
from shapely.geometry import LineString, Point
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
table = pq.read_table(SRC / 'building.parquet', columns=['geometry', 'height', 'num_floors', 'class', 'subtype'])
houses = list(flat(shapely.from_wkb(table['geometry'].to_pylist())))
info = table.drop(['geometry']).to_pylist()
# что за дом: 1 многоквартирный, 2 частный, 3 торговый или конторский, 4 школа, больница, вуз, 5 склад или гараж, 0 неизвестно
KINDS = {'apartments': 1, 'residential': 1, 'dormitory': 1, 'house': 2, 'detached': 2, 'allotment_house': 2, 'retail': 3, 'commercial': 3, 'office': 3, 'hotel': 3, 'supermarket': 3,
         'school': 4, 'kindergarten': 4, 'university': 4, 'hospital': 4, 'college': 4, 'public': 4, 'government': 4, 'clinic': 4,
         'industrial': 5, 'warehouse': 5, 'garages': 5, 'garage': 5, 'shed': 5, 'hangar': 5, 'carport': 5, 'service': 5}
KIND_OF = {'residential': 2, 'commercial': 3, 'education': 4, 'medical': 4, 'civic': 4, 'industrial': 5, 'outbuilding': 5}


def slab(shape):
    """Толщина и длина дома."""
    box = list(shape.minimum_rotated_rectangle.exterior.coords)
    a, b = math.dist(box[0], box[1]), math.dist(box[1], box[2])
    return min(a, b), max(a, b)


# дома на территории вузов, школ и больниц — учебные и больничные корпуса, а не жильё (кроме высоких общежитий)
campus = [flat(wkb.loads(r['geometry'])) for r in pq.read_table(SRC / 'land_use.parquet').to_pylist() if r['subtype'] in ('education', 'medical') and 'Polygon' in wkb.loads(r['geometry']).geom_type]
campus_tree = STRtree(campus)


def kind_of(shape, row):
    kind = KINDS.get(row['class']) or KIND_OF.get(row['subtype'], 0)
    if not kind and shape.area > 330 and (row['num_floors'] or 0) < 8 and len(campus_tree.query(shape.representative_point(), predicate='within')):
        return 4
    if kind in (0, 2) and shape.area > 420:
        thin, long = slab(shape)
        if 9 < thin < 19 and long > 28 and shape.area / (thin * long) > 0.72 or (row['num_floors'] or 0) > 4:
            return 1  # длинная узкая коробка — это жилой дом
        return 0 if kind == 2 else kind
    return kind or (2 if shape.area < 330 else 0)


# этажность известна не у всех: у остальных она как у соседних домов той же величины
sure = [(g, r['num_floors'] or r['height'] / 3.1) for g, r in zip(houses, info) if (r['num_floors'] or r['height']) and g.area > 330]
sure_tree = STRtree([g for g, _ in sure])


def floors_near(shape, kind):
    near = sorted((abs(math.log(sure[i][0].area / shape.area)) + sure[i][0].distance(shape) / 400, sure[i][1]) for i in sure_tree.query(shape, predicate='dwithin', distance=420) if 0.4 < sure[i][0].area / shape.area < 2.5)
    x, z = shape.centroid.coords[0]
    if near:
        return sorted(f for _, f in near[:3])[len(near[:3]) // 2]
    turn = abs(math.floor(x / 300) * 7 + math.floor(z / 300) * 13)
    return (5, 5, 9, 5, 4)[turn % 5] if kind == 1 else (2, 3, 3, 4)[turn % 4]


# здания, которые сделаны в Blender отдельно (tools/build_landmarks.py): точка внутри контура
LANDMARKS = {
    'hotel': (43.24473, 76.95774), 'palace': (43.24323, 76.95940), 'cathedral': (43.25878, 76.95316), 'mosque': (43.26831, 76.95310),
    'opera': (43.24866, 76.94579), 'esentai': (43.21925, 76.92936), 'towers': (43.23721, 76.91533), 'kbtu': (43.25568, 76.94314),
    'academy': (43.24583, 76.95315), 'akimat': (43.23632, 76.94572), 'station': (43.27377, 76.93918), 'arasan': (43.25902, 76.94879),
    'auezov': (43.24167, 76.91789), 'museum': (43.23588, 76.95074),
    'nurly_a': (43.22970, 76.94541), 'nurly_b': (43.22980, 76.94682),
    'tsum': (43.26229, 76.94140), 'bazaar': (43.26371, 76.95486), 'almaty_hotel': (43.25038, 76.94451), 'arman': (43.24205, 76.95767),
    'natlib': (43.24143, 76.94313), 'lermontov': (43.24318, 76.94408), 'kasteev': (43.23567, 76.91946), 'residence': (43.23333, 76.94563),
    'pupils': (43.23771, 76.95916), 'philharmonic': (43.25641, 76.95786), 'rixos': (43.24948, 76.93464), 'tvstudio': (43.23456, 76.94218),
    'sholak': (43.23996, 76.92651), 'stadium': (43.2384, 76.925), 'pool': (43.23991, 76.92218), 'nbank': (43.23528, 76.91789),
    'dostyk_plaza': (43.23344, 76.95674), 'esentai_mall': (43.21856, 76.92791), 'mega': (43.20173, 76.89212), 'kaznu': (43.22208, 76.92392),
    'students': (43.22527, 76.92387), 'arena': (43.26377, 76.81755), 'nikolsky': (43.24840, 76.92809), 'wedding': (43.24125, 76.92004),
    'otyrar': (43.26092, 76.95068), 'dostyk_hotel': (43.24434, 76.95116), 'officers': (43.25915, 76.95720), 'sayran': (43.24481, 76.85832),
    'sats': (43.22163, 76.86784), 'arts': (43.22718, 76.94911), 'theatre': (43.22694, 76.94679), 'conservatory': (43.25230, 76.94222),
    'cablecar': (43.24234, 76.95899), 'puppets': (43.26129, 76.95240), 'forum': (43.23377, 76.93535),
    # университеты и другие известные здания (tools/build_places2.py)
    'mitu': (43.20170, 76.90672), 'mitu_glass': (43.20223, 76.90645), 'satbayev': (43.23666, 76.93086), 'aues': (43.23558, 76.93200),
    'arts_academy': (43.25186, 76.94439), 'narxoz': (43.21497, 76.87082), 'turan': (43.23726, 76.94037), 'uib': (43.24211, 76.94951),
    'kaznau': (43.24188, 76.95190), 'kaznpu': (43.25640, 76.95422), 'kaznmu': (43.25360, 76.93383), 'kimep': (43.24234, 76.95398),
    'atu': (43.25250, 76.92659), 'alt': (43.24570, 76.92927), 'kazgasa': (43.20489, 76.87452), 'sport_academy': (43.24178, 76.92629),
    'ablaikhan': (43.24375, 76.92039), 'dku': (43.24911, 76.95414), 'caspian': (43.24405, 76.95589), 'almau': (43.20638, 76.89308),
    'nurmubarak': (43.21230, 76.91780), 'uyghur': (43.25116, 76.93617), 'german_theatre': (43.30277, 76.95616), 'samal_towers': (43.22998, 76.95545),
    'atakent': (43.22497, 76.90887), 'aerovokzal': (43.26203, 76.93780), 'tienshan': (43.25383, 76.94955), 'ritz': (43.22785, 76.95908),
    'novotel': (43.24220, 76.95833), 'sofia': (43.26962, 76.95870), 'telecom': (43.25107, 76.94473), 'asia_park': (43.24439, 76.83583),
    'sputnik': (43.21232, 76.84220), 'almaty_mall': (43.20775, 76.85857)}
# этих зданий в данных нет: место известно, контур — круг (радиус в метрах)
ROUND = {'circus': (43.23998, 76.91728, 33), 'monument': (43.23856, 76.94556, 7)}
marks, outlines = [], {}
# пристройки, которые в данных лежат отдельно внутри контура известного здания, второй раз не рисуем
spots = {k: shapely.Point((lon - LON0) * KX, (LAT0 - lat) * KZ) for k, (lat, lon) in LANDMARKS.items()}
spot_names, spot_tree = list(spots), STRtree(list(spots.values()))
house_tree = STRtree(houses)
special = [next((houses[i] for i in sorted(house_tree.query(p, predicate='dwithin', distance=1))), None) for p in spots.values()]
special_tree = STRtree([g for g in special if g is not None])
buildings = []
for shape, row in zip(houses, info):
    if shape.geom_type == 'MultiPolygon':
        shape = max(shape.geoms, key=lambda g: g.area)
    if shape.area < 70:
        continue
    known = next((k for k in (spot_names[i] for i in sorted(spot_tree.query(shape, predicate='dwithin', distance=45))) if shape.distance(spots[k]) < (45 if k.startswith('nurly') and shape.area > 5000 else 1) and k not in outlines), None)
    if known:
        lat, lon = LANDMARKS[known]
        x, z = round((lon - LON0) * KX, 1), round((LAT0 - lat) * KZ, 1)
        if known == 'stadium':  # точка поиска стоит на трибуне, а сама отметка нужна посреди поля
            x, z = round(shape.centroid.x, 1), round(shape.centroid.y, 1)
        marks.append([known, x, z])
        ring = shape.simplify(0.6).exterior
        outlines[known] = [[round(px - x, 1), round(pz - z, 1)] for px, pz in list(ring.coords)[:-1]]
        rough = shape.simplify(2).exterior
        coords = list(rough.coords)[:-1]
        buildings.append([0, pack(coords[::-1] if rough.is_ccw else coords), 0])  # высота 0: стены не рисуем, но проехать нельзя
        continue
    if len(special_tree.query(shape.representative_point(), predicate='within')):
        continue
    near = tree.query(shape, predicate='dwithin', distance=60)
    kind = kind_of(shape, row)
    if not len(near):
        # второй ряд: из-за первых домов видны только большие
        # корпуса студгородков стоят далеко от улиц, но пустого поля вокруг быть не должно
        if shape.area < 420 or kind == 5 or not len(tree.query(shape, predicate='dwithin', distance=440 if shape.area > 900 else 190)):
            continue
    elif shape.area < 160 and min(shape.distance(major[i]) for i in near) > 32:
        continue
    if any(shape.distance(major[i]) < major_half[i] + 1.5 for i in near):  # не на проезжей части
        continue
    outline = shape.simplify(0.9 if len(near) else 1.6).exterior
    coords = list(outline.coords)[:-1]
    if len(coords) < 3 or len(coords) > 60:
        continue
    if outline.is_ccw:
        coords.reverse()
    height = row['height'] or (row['num_floors'] or 0) * 3.1
    if not height:
        height = (3.6 if kind == 5 else (3.4, 3.4, 6.2, 6.2, 8.6)[round(abs(coords[0][0])) % 5] if shape.area < 330 else floors_near(shape, kind) * 3.1)
    buildings.append([max(3, round(height)), pack(coords), kind])


def areas(name, keep, tolerance=6, least=2500, reach=0):
    out = []
    for row in pq.read_table(SRC / f'{name}.parquet').to_pylist():
        if not keep(row):
            continue
        shape = flat(wkb.loads(row['geometry']))
        if reach and not len(tree.query(shape, predicate='dwithin', distance=reach)):
            continue
        shape = shape.simplify(tolerance)
        for poly in getattr(shape, 'geoms', [shape]):
            if poly.geom_type == 'Polygon' and poly.area > least:
                out.append(pack(poly.exterior.coords))
    return out


def of(*names):
    return lambda r: r['class'] in names


def green():
    """Ряды деревьев по точкам через 7 м и деревья поодиночке: всё в одном списке разностей, по порядку кусков карты."""
    spots = {}
    for row in pq.read_table(SRC / 'land.parquet').to_pylist():
        if row['class'] not in ('tree_row', 'tree', 'wood', 'forest'):
            continue
        shape = flat(wkb.loads(row['geometry']))
        if not len(tree.query(shape, predicate='dwithin', distance=120)):
            continue
        if shape.geom_type == 'Point':
            points = [shape]
        elif shape.geom_type == 'LineString':
            points = [shape.interpolate(d) for d in np.arange(3, shape.length, 7)]
        else:  # роща: сетка со сдвигом, в глубине реже
            x0, z0, x1, z1 = shape.bounds
            step = 11 if shape.area < 9000 else 16
            points = [q for i, x in enumerate(np.arange(x0 + 2, x1, step)) for z in np.arange(z0 + 2 + (i % 2) * step / 2, z1, step)
                      for q in [Point(x + math.sin(x * 3 + z) * 3, z + math.cos(z * 5 + x) * 3)] if shape.contains(q)]
        for p in points:
            near = tree.query(p, predicate='dwithin', distance=120)
            if len(near) and all(p.distance(major[i]) > major_half[i] + 1.2 for i in near):
                spots.setdefault((math.floor(p.x / 3), math.floor(p.y / 3)), (p.x, p.y))
    return pack(sorted(spots.values(), key=lambda p: (math.floor(p[0] / 200), math.floor(p[1] / 200), p[0])))


def lines(name, keep, reach):
    out = []
    for row in pq.read_table(SRC / f'{name}.parquet').to_pylist():
        shape = flat(wkb.loads(row['geometry']))
        if keep(row) and shape.geom_type in ('LineString', 'Polygon') and len(tree.query(shape, predicate='dwithin', distance=reach)):
            shape = shape.exterior if shape.geom_type == 'Polygon' else shape
            if shape.length > 6:
                out.append(pack(shape.simplify(1).coords))
    return out


for known, (lat, lon, r) in ROUND.items():
    x, z = round((lon - LON0) * KX, 1), round((LAT0 - lat) * KZ, 1)
    marks.append([known, x, z])
    buildings.append([0, pack([(x + r * math.cos(a), z + r * math.sin(a)) for a in (i * math.pi / 8 for i in range(16))]), 0])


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
        'water': areas('water', lambda r: True),
        'trees': green(), 'fences': lines('infrastructure', of('fence', 'wall'), 70),
        'parking': areas('infrastructure', of('parking'), 1.5, 180, 90), 'play': areas('land_use', of('playground'), 1.5, 90, 110), 'pitch': areas('land_use', of('pitch'), 1.5, 150, 110)}
(Path(__file__).with_name('landmarks.json')).write_text(json.dumps(outlines))
OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
print({k: len(data[k]) for k in ('trees', 'fences', 'parking', 'play', 'pitch')}, 'этажи', collections.Counter(b[0] for b in buildings).most_common(8), 'виды', collections.Counter(b[2] for b in buildings))
print('marks', len(marks), 'signals', len(signals), 'stops', len(stops) // 2)
print('roads', len(roads), 'buildings', len(buildings), 'names', len(names), 'ru', sum(1 for n in names if n[1]), 'parks', len(data['parks']), 'water', len(data['water']), 'bytes', OUT.stat().st_size)
